package app.sediqi.familytree;

import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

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
    private static final int POLL_INTERVAL_SECONDS = 5;
    private ScheduledExecutorService executor;

    public static void ensureStarted(Context ctx) {
        if (!CallPrefs.isEnabled(ctx)) return;
        try {
            Intent intent = new Intent(ctx, CallPollService.class);
            ContextCompat.startForegroundService(ctx, intent);
        } catch (Exception ignored) {
            // Device battery manager blocked start; will retry when app opens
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
        } catch (Exception ignored) {}
    }

    private synchronized void startPolling() {
        if (executor != null && !executor.isShutdown()) return;
        executor = Executors.newSingleThreadScheduledExecutor();
        executor.scheduleWithFixedDelay(this::runPollTick, 2, POLL_INTERVAL_SECONDS, TimeUnit.SECONDS);
    }

    private void runPollTick() {
        try {
            if (!CallPrefs.isEnabled(this)) {
                stopSelf();
                return;
            }
            // While app is visibly open, the in-app full-screen call overlay handles signaling directly
            if (CallPrefs.isInForeground(this)) {
                return;
            }

            CallNetworkHelper.PollResult result = CallNetworkHelper.pollIncomingCall(this);
            if (result.authFailed) {
                // Token expired/invalid — stop polling until user signs in again
                CallPrefs.clearSession(this);
                IncomingCallNotificationHelper.cancelIncomingCall(this, null);
                stopSelf();
                return;
            }

            String currentlyNotified = CallPrefs.getActiveNotifCallId(this);
            if (result.ringingCall != null) {
                if (!result.ringingCall.callId.equals(currentlyNotified)) {
                    IncomingCallNotificationHelper.showIncomingCall(
                            this,
                            result.ringingCall.callId,
                            result.ringingCall.callerName,
                            result.ringingCall.kind
                    );
                }
            } else if (!currentlyNotified.isEmpty() && !result.activeRingingIds.contains(currentlyNotified)) {
                // Caller cancelled or call expired — dismiss lock-screen UI immediately
                IncomingCallNotificationHelper.cancelIncomingCall(this, currentlyNotified);
            }
        } catch (Exception ignored) {}
    }

    @Override
    public void onDestroy() {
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
