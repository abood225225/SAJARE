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
import androidx.core.app.Person;

/**
 * Manages Android notification channels and full-screen incoming call intents.
 * On Android 7-16, CATEGORY_CALL + setFullScreenIntent wakes the locked screen
 * and opens IncomingCallActivity directly like a native phone call.
 */
public final class IncomingCallNotificationHelper {
    public static final String CHANNEL_INCOMING_CALL = "incoming_calls_channel_v3";
    public static final String CHANNEL_CHAT_MESSAGE = "chat_messages_channel_v1";
    public static final String CHANNEL_MONITOR = "call_monitor_channel_v1";

    public static final int NOTIF_ID_INCOMING_CALL = 41001;
    public static final int NOTIF_ID_MONITOR = 41002;
    public static final int NOTIF_ID_CHAT_MSG = 41003;

    public static final String ACTION_CALL_ENDED = "app.sediqi.familytree.CALL_ENDED";
    public static final String ACTION_DECLINE_CALL = "app.sediqi.familytree.DECLINE_CALL";

    public static final String EXTRA_CALL_ID = "extra_call_id";
    public static final String EXTRA_CALLER_NAME = "extra_caller_name";
    public static final String EXTRA_CALL_KIND = "extra_call_kind";
    public static final String EXTRA_CALL_ACTION = "extra_call_action";
    public static final String EXTRA_OPEN_CHAT = "extra_open_chat";
    public static final String EXTRA_CHAT_ROOM_ID = "extra_chat_room_id";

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
            callChannel.enableLights(true);
            callChannel.enableVibration(false);
            callChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            callChannel.setBypassDnd(true);
            // Continuous ringtone & vibration are controlled directly by CallRinger
            // so ROMs never replace the looping phone ring with a single message beep.
            callChannel.setSound(null, null);
            nm.createNotificationChannel(callChannel);
        }

        if (nm.getNotificationChannel(CHANNEL_CHAT_MESSAGE) == null) {
            NotificationChannel msgChannel = new NotificationChannel(
                    CHANNEL_CHAT_MESSAGE,
                    "پیام‌های چت خانواده",
                    NotificationManager.IMPORTANCE_HIGH
            );
            msgChannel.setDescription("اعلان و صدای پیام‌های جدید در چت خانواده حتی در حالت بسته بودن برنامه");
            msgChannel.enableLights(true);
            msgChannel.enableVibration(true);
            msgChannel.setVibrationPattern(new long[]{0, 260, 120, 260});
            msgChannel.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            msgChannel.setShowBadge(true);

            Uri notifUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
            AudioAttributes msgAttrs = new AudioAttributes.Builder()
                    .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                    .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                    .build();
            msgChannel.setSound(notifUri, msgAttrs);
            nm.createNotificationChannel(msgChannel);
        }

        if (nm.getNotificationChannel(CHANNEL_MONITOR) == null) {
            NotificationChannel monitorChannel = new NotificationChannel(
                    CHANNEL_MONITOR,
                    "دریافت تماس‌ها و پیام‌های پس‌زمینه",
                    NotificationManager.IMPORTANCE_MIN
            );
            monitorChannel.setDescription("فعال‌سازی دریافت پیام و تماس تمام‌صفحه هنگام بسته بودن برنامه");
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

        String safeCallerName = (callerName == null || callerName.trim().isEmpty())
                ? "عضو خانواده"
                : callerName.trim();
        boolean isVideo = "video".equals(kind);
        String title = isVideo ? "تماس تصویری ورودی" : "تماس صوتی ورودی";

        Person callerPerson = new Person.Builder()
                .setName(safeCallerName)
                .setImportant(true)
                .build();

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_INCOMING_CALL)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(safeCallerName)
                .setPriority(NotificationCompat.PRIORITY_MAX)
                .setCategory(NotificationCompat.CATEGORY_CALL)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
                .setOngoing(true)
                .setAutoCancel(false)
                .setOnlyAlertOnce(true)
                .setShowWhen(true)
                .setWhen(System.currentTimeMillis())
                .setTimeoutAfter(65000)
                .setSound(null)
                .setContentIntent(fsPi)
                .setFullScreenIntent(fsPi, true)
                .setStyle(
                        NotificationCompat.CallStyle
                                .forIncomingCall(callerPerson, declinePi, answerPi)
                                .setIsVideo(isVideo)
                );

        Notification notification = builder.build();

        CallPrefs.setActiveNotifCallId(ctx, callId);
        nm.notify(NOTIF_ID_INCOMING_CALL, notification);
        CallRinger.start(ctx, callId);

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
        if (callId == null || callId.isEmpty()) {
            CallRinger.stopAll();
        } else {
            CallRinger.stop(callId);
        }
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

    public static void showChatMessageNotification(
            Context ctx,
            String roomId,
            String title,
            String body,
            int unreadCount
    ) {
        ensureChannels(ctx);
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        Intent openIntent = new Intent(ctx, MainActivity.class);
        openIntent.putExtra(EXTRA_OPEN_CHAT, true);
        if (roomId != null && !roomId.isEmpty()) {
            openIntent.putExtra(EXTRA_CHAT_ROOM_ID, roomId);
        }
        openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_CLEAR_TOP | Intent.FLAG_SINGLE_TOP);

        int reqCode = roomId != null && !roomId.isEmpty() ? (4200 + Math.abs(roomId.hashCode() % 500)) : 4190;
        PendingIntent contentPi = PendingIntent.getActivity(
                ctx,
                reqCode,
                openIntent,
                PendingIntent.FLAG_UPDATE_CURRENT | immutableFlag()
        );

        String safeTitle = (title == null || title.trim().isEmpty()) ? "پیام جدید در چت خانواده" : title.trim();
        String safeBody = (body == null || body.trim().isEmpty()) ? "یک پیام جدید دریافت کردید" : body.trim();
        Uri notifUri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);

        NotificationCompat.Builder builder = new NotificationCompat.Builder(ctx, CHANNEL_CHAT_MESSAGE)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(safeTitle)
                .setContentText(safeBody)
                .setStyle(new NotificationCompat.BigTextStyle().bigText(safeBody))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setCategory(NotificationCompat.CATEGORY_MESSAGE)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
                .setAutoCancel(true)
                .setDefaults(NotificationCompat.DEFAULT_LIGHTS)
                .setSound(notifUri)
                .setVibrate(new long[]{0, 260, 120, 260})
                .setContentIntent(contentPi);

        if (unreadCount > 0) {
            builder.setNumber(unreadCount);
        }

        int notifId = (roomId != null && !roomId.isEmpty())
                ? (NOTIF_ID_CHAT_MSG + Math.abs(roomId.hashCode() % 1000))
                : NOTIF_ID_CHAT_MSG;
        nm.notify(notifId, builder.build());
    }

    public static void cancelChatMessageNotifications(Context ctx) {
        NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                for (android.service.notification.StatusBarNotification sbn : nm.getActiveNotifications()) {
                    int id = sbn.getId();
                    if (id >= NOTIF_ID_CHAT_MSG && id < NOTIF_ID_CHAT_MSG + 1000) {
                        nm.cancel(id);
                    }
                }
            } else {
                nm.cancel(NOTIF_ID_CHAT_MSG);
            }
        } catch (Exception ignored) {}
    }

    private static int immutableFlag() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.M ? PendingIntent.FLAG_IMMUTABLE : 0;
    }
}
