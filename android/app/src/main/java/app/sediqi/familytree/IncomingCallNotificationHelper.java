package app.sediqi.familytree;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;

import androidx.core.app.NotificationCompat;

/**
 * Manages Android notification channels and full-screen incoming call intents.
 * On Android 7-16, CATEGORY_CALL + setFullScreenIntent wakes the locked screen
 * and opens IncomingCallActivity directly like a native phone call.
 */
public final class IncomingCallNotificationHelper {
    public static final String CHANNEL_INCOMING_CALL = "incoming_calls_channel_v1";
    public static final String CHANNEL_MONITOR = "call_monitor_channel_v1";

    public static final int NOTIF_ID_INCOMING_CALL = 41001;
    public static final int NOTIF_ID_MONITOR = 41002;

    public static final String ACTION_CALL_ENDED = "app.sediqi.familytree.CALL_ENDED";
    public static final String ACTION_DECLINE_CALL = "app.sediqi.familytree.DECLINE_CALL";

    public static final String EXTRA_CALL_ID = "extra_call_id";
    public static final String EXTRA_CALLER_NAME = "extra_caller_name";
    public static final String EXTRA_CALL_KIND = "extra_call_kind";
    public static final String EXTRA_CALL_ACTION = "extra_call_action";

    private IncomingCallNotificationHelper() {}

    public static void ensureChannels(Context ctx) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (nm.getNotificationChannel(CHANNEL_INCOMING_CALL) == null) {
            NotificationChannel callChannel = new NotificationChannel(
                    CHANNEL_INCOMING_CALL,
                    "تماس‌های صوتی و تصویری ورودی",
                    NotificationManager.IMPORTANCE_HIGH
            );
            callChannel.setDescription("نمایش تمام‌صفحه تماس ورودی شجره‌نامه حتی در حالت قفل گوشی");
            callChannel.enableVibration(true);
            callChannel.setVibrationPattern(new long[]{0, 800, 400, 800, 400, 800});
            callChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            callChannel.setBypassDnd(true);

            Uri ringUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            AudioAttributes attrs = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                    .build();
            callChannel.setSound(ringUri, attrs);
            nm.createNotificationChannel(callChannel);
        }

        if (nm.getNotificationChannel(CHANNEL_MONITOR) == null) {
            NotificationChannel monitorChannel = new NotificationChannel(
                    CHANNEL_MONITOR,
                    "دریافت تماس‌های پس‌زمینه",
                    NotificationManager.IMPORTANCE_MIN
            );
            monitorChannel.setDescription("فعال‌سازی دریافت تماس تمام‌صفحه هنگام بسته بودن برنامه");
            monitorChannel.setShowBadge(false);
            monitorChannel.setSound(null, null);
            monitorChannel.enableVibration(false);
            nm.createNotificationChannel(monitorChannel);
        }
    }

    public static Notification buildMonitorNotification(Context ctx) {
        ensureChannels(ctx);
        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent contentPi = PendingIntent.getActivity(
                ctx,
                400,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag()
        );

        return new NotificationCompat.Builder(ctx, CHANNEL_MONITOR)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("شجره صدیقی")
                .setContentText("آماده دریافت تماس‌های صوتی و تصویری")
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .setOngoing(true)
                .setSilent(true)
                .setContentIntent(contentPi)
                .build();
    }

    public static void showIncomingCall(Context ctx, String callId, String callerName, String kind) {
        ensureChannels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        // Full-screen incoming call activity intent
        Intent fsIntent = new Intent(ctx, IncomingCallActivity.class);
        fsIntent.putExtra(EXTRA_CALL_ID, callId);
        fsIntent.putExtra(EXTRA_CALLER_NAME, callerName);
        fsIntent.putExtra(EXTRA_CALL_KIND, kind);
        fsIntent.addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK
                        | Intent.FLAG_ACTIVITY_CLEAR_TOP
                        | Intent.FLAG_ACTIVITY_SINGLE_TOP
                        | Intent.FLAG_ACTIVITY_NO_USER_ACTION
        );
        PendingIntent fsPi = PendingIntent.getActivity(
                ctx,
                401,
                fsIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag()
        );

        // Answer action directly opens MainActivity and joins the call
        Intent answerIntent = new Intent(ctx, MainActivity.class);
        answerIntent.putExtra(EXTRA_CALL_ID, callId);
        answerIntent.putExtra(EXTRA_CALL_ACTION, "answer");
        answerIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent answerPi = PendingIntent.getActivity(
                ctx,
                402,
                answerIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag()
        );

        // Decline action handled silently in CallActionReceiver
        Intent declineIntent = new Intent(ctx, CallActionReceiver.class);
        declineIntent.setAction(ACTION_DECLINE_CALL);
        declineIntent.putExtra(EXTRA_CALL_ID, callId);
        PendingIntent declinePi = PendingIntent.getBroadcast(
                ctx,
                403,
                declineIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag()
        );

        String title = "video".equals(kind) ? "تماس تصویری ورودی" : "تماس صوتی ورودی";
        Uri ringUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_INCOMING_CALL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(callerName)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setOngoing(true)
                .setAutoCancel(false)
                .setTimeoutAfter(45000)
                .setSound(ringUri)
                .setVibrate(new long[]{0, 800, 400, 800, 400, 800})
                .setContentIntent(fsPi)
                .setFullScreenIntent(fsPi, true)
                .addAction(android.R.drawable.ic_menu_call, "پاسخ", answerPi)
                .addAction(android.R.drawable.ic_menu_close_clear_cancel, "رد تماس", declinePi);

        Notification notification = builder.build();
        notification.flags |= Notification.FLAG_INSISTENT;

        CallPrefs.setActiveNotifCallId(ctx, callId);
        nm.notify(NOTIF_ID_INCOMING_CALL, notification);

        // Wake the screen if it is currently off and force-launch on MIUI/Android 13 when allowed
        try {
            PowerManager pm = (PowerManager) ctx.getSystemService(Context.POWER_SERVICE);
            boolean screenOff = pm != null && !pm.isInteractive();
            android.app.KeyguardManager km = (android.app.KeyguardManager) ctx.getSystemService(Context.KEYGUARD_SERVICE);
            boolean locked = km != null && km.isKeyguardLocked();
            if (screenOff) {
                @SuppressWarnings("deprecation")
                PowerManager.WakeLock wl = pm.newWakeLock(
                        PowerManager.SCREEN_BRIGHT_WAKE_LOCK
                                | PowerManager.ACQUIRE_CAUSES_WAKEUP
                                | PowerManager.ON_AFTER_RELEASE,
                        "sediqi:incoming_call_wake"
                );
                wl.acquire(10000L);
            }
            // Xiaomi MIUI/HyperOS sometimes demotes setFullScreenIntent to a heads-up notification;
            // calling startActivity directly works immediately once "Display pop-up windows in background" is enabled.
            if (screenOff || locked || Build.VERSION.SDK_INT <= Build.VERSION_CODES.TIRAMISU) {
                ctx.startActivity(fsIntent);
            }
        } catch (Exception ignored) {}
    }

    public static void cancelIncomingCall(Context ctx, String callId) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) {
            nm.cancel(NOTIF_ID_INCOMING_CALL);
        }
        String activeId = CallPrefs.getActiveNotifCallId(ctx);
        if (callId == null || callId.isEmpty() || callId.equals(activeId)) {
            CallPrefs.setActiveNotifCallId(ctx, "");
        }
        Intent endBroadcast = new Intent(ACTION_CALL_ENDED);
        endBroadcast.setPackage(ctx.getPackageName());
        if (callId != null && !callId.isEmpty()) {
            endBroadcast.putExtra(EXTRA_CALL_ID, callId);
        }
        ctx.sendBroadcast(endBroadcast);
    }

    private static int immutableFlag() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
    }
}
