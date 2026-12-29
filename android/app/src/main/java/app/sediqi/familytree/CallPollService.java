package app.sediqi.familytree;

import android.app.AlarmManager;
import android.app.KeyguardManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;

import androidx.annotation.Nullable;
import androidx.core.content.ContextCompat;

import java.util.concurrent.Executors;
import java.util.concurrent.ScheduledExecutorService;
import java.util.concurrent.TimeUnit;

/**
 * Lightweight background service polling the user's own Iranian PHP host for incoming calls.
 * When a call arrives while the app is closed or locked, it triggers the native full-screen
 * IncomingCallActivity via NotificationCompat.setFullScreenIntent — zero VPN / zero Google needed.
 */
public class CallPollService extends Service {
    private static final int POLL_INTERVAL_SECONDS = 3;
    private ScheduledExecutorService executor;
    private int pollTickCounter = 0;
    private int missingCallPolls = 0;
    private int consecutiveAuthFails = 0;

    public static void ensureStarted(Context ctx) {
        if (!CallPrefs.isEnabled(ctx)) return;
        try {
            Intent intent = new Intent(ctx, CallPollService.class);
            ContextCompat.startForegroundService(ctx, intent);
        } catch (Exception e) {
            android.util.Log.w("CallPollService", "Could not start foreground service", e);
        }
    }

    public static void stopServiceNow(Context ctx) {
        try {
            Intent intent = new Intent(ctx, CallPollService.class);
            ctx.stopService(intent);
        } catch (Exception ignored) {}
    }

    @Override
    public void onCreate() {
        super.onCreate();
        startForegroundSafely();
        startPolling();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (!CallPrefs.isEnabled(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }
        startForegroundSafely();
        startPolling();
        return START_STICKY;
    }

    private void startForegroundSafely() {
        try {
            if (Build.VERSION.SDK_INT >= 34) {
                startForeground(
                        IncomingCallNotificationHelper.NOTIF_ID_MONITOR,
                        IncomingCallNotificationHelper.buildMonitorNotification(this),
                        ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
                );
            } else {
                startForeground(
                        IncomingCallNotificationHelper.NOTIF_ID_MONITOR,
                        IncomingCallNotificationHelper.buildMonitorNotification(this)
                );
            }
        } catch (Exception e) {
            android.util.Log.w("CallPollService", "startForeground failed", e);
        }
    }

    private synchronized void startPolling() {
        if (executor != null && !executor.isShutdown()) return;
        executor = Executors.newSingleThreadScheduledExecutor();
        executor.scheduleWithFixedDelay(this::runPollTick, 1, POLL_INTERVAL_SECONDS, TimeUnit.SECONDS);
    }

    private void runPollTick() {
        try {
            if (!CallPrefs.isEnabled(this)) {
                stopSelf();
                return;
            }
            // Only skip background polling when the app is visibly foregrounded AND screen is unlocked & awake
            PowerManager pm = (PowerManager) getSystemService(Context.POWER_SERVICE);
            boolean screenInteractive = pm == null || pm.isInteractive();
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            boolean deviceLocked = km != null && km.isKeyguardLocked();
            if (CallPrefs.isInForeground(this) && screenInteractive && !deviceLocked) {
                return;
            }

            CallNetworkHelper.PollResult result = CallNetworkHelper.pollIncomingCall(this);
            if (result.authFailed) {
                consecutiveAuthFails++;
                if (consecutiveAuthFails >= 3) {
                    // Token genuinely expired after 3 consecutive 401s — stop polling until user signs in again
                    consecutiveAuthFails = 0;
                    CallPrefs.clearSession(this);
                    IncomingCallNotificationHelper.cancelIncomingCall(this, null);
                    stopSelf();
                }
                return;
            }
            if (result.ok) {
                consecutiveAuthFails = 0;
            }

            String currentlyNotified = CallPrefs.getActiveNotifCallId(this);
            if (result.ringingCall != null) {
                missingCallPolls = 0;
                String incomingId = result.ringingCall.callId;
                boolean notifMissing = !IncomingCallNotificationHelper.isIncomingNotificationShowing(this);
                if (!incomingId.equals(currentlyNotified) || notifMissing) {
                    IncomingCallNotificationHelper.showIncomingCall(
                            this,
                            incomingId,
                            result.ringingCall.callerName,
                            result.ringingCall.kind
                    );
                } else if (!CallRinger.isRingingFor(incomingId)) {
                    // Keep vibration alive; only start backup MediaPlayer audio if the notification channel cannot ring
                    CallRinger.start(this, incomingId, !IncomingCallNotificationHelper.isChannelRingingActive(this));
                }
            } else if (!currentlyNotified.isEmpty() && result.ok) {
                if (result.activeRingingIds.contains(currentlyNotified)) {
                    missingCallPolls = 0;
                } else {
                    // Require 2 consecutive valid polls confirming the call ended so a transient hiccup never kills it
                    missingCallPolls++;
                    if (missingCallPolls >= 2) {
                        missingCallPolls = 0;
                        IncomingCallNotificationHelper.cancelIncomingCall(this, currentlyNotified);
                    }
                }
            }

            // Poll new chat messages every 2nd tick (~6s) only when no call is actively ringing
            pollTickCounter++;
            if (result.ringingCall == null && CallPrefs.getActiveNotifCallId(this).isEmpty() && pollTickCounter % 2 == 1) {
                boolean msgAuthFailed = CallNetworkHelper.pollChatMessages(this);
                if (msgAuthFailed) {
                    consecutiveAuthFails++;
                    if (consecutiveAuthFails >= 3) {
                        consecutiveAuthFails = 0;
                        CallPrefs.clearSession(this);
                        IncomingCallNotificationHelper.cancelIncomingCall(this, null);
                        stopSelf();
                    }
                }
            }
        } catch (Exception e) {
            android.util.Log.e("CallPollService", "Error in background poll tick", e);
        }
    }

    @Override
    public void onTaskRemoved(Intent rootIntent) {
        if (CallPrefs.isEnabled(this)) {
            CallPrefs.setInForeground(this, false);
            try {
                Intent restart = new Intent(getApplicationContext(), CallPollService.class);
                int flags = PendingIntent.FLAG_ONE_SHOT | (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0);
                PendingIntent pi = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? PendingIntent.getForegroundService(getApplicationContext(), 4199, restart, flags)
                        : PendingIntent.getService(getApplicationContext(), 4199, restart, flags);
                AlarmManager am = (AlarmManager) getSystemService(Context.ALARM_SERVICE);
                if (am != null) {
                    long triggerAt = SystemClock.elapsedRealtime() + 2000L;
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                        am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                    } else {
                        am.set(AlarmManager.ELAPSED_REALTIME_WAKEUP, triggerAt, pi);
                    }
                }
            } catch (Exception e) {
                android.util.Log.w("CallPollService", "onTaskRemoved restart alarm failed", e);
            }
        }
        super.onTaskRemoved(rootIntent);
    }

    @Override
    public void onDestroy() {
        CallRinger.stopAll();
        if (executor != null) {
            executor.shutdownNow();
            executor = null;
        }
        super.onDestroy();
    }

    @Nullable
    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
