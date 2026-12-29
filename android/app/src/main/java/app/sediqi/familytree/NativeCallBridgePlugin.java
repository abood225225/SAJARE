package app.sediqi.familytree;

import android.Manifest;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.ArrayList;
import java.util.List;

/**
 * Capacitor JS bridge controlling native Android full-screen incoming call support.
 */
@CapacitorPlugin(name = "NativeCallBridge")
public class NativeCallBridgePlugin extends Plugin {
    private static final int REQ_CALL_PERMS = 5201;

    @PluginMethod
    public void configure(PluginCall call) {
        Context ctx = getContext();
        String baseUrl = call.getString("baseUrl", "");
        String authToken = call.getString("authToken", "");
        String profileId = call.getString("profileId", "");
        boolean enabled = Boolean.TRUE.equals(call.getBoolean("enabled", true));
        boolean notifEnabled = !Boolean.FALSE.equals(call.getBoolean("notificationsEnabled", true));
        boolean showPreview = !Boolean.FALSE.equals(call.getBoolean("showPreview", true));

        CallPrefs.saveConfig(ctx, baseUrl, authToken, profileId, enabled);
        CallPrefs.setChatNotifPrefs(ctx, notifEnabled, showPreview);
        IncomingCallNotificationHelper.ensureChannels(ctx);

        if (CallPrefs.isEnabled(ctx)) {
            CallPollService.ensureStarted(ctx);
        } else {
            CallPollService.stopServiceNow(ctx);
        }

        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("enabled", CallPrefs.isEnabled(ctx));
        call.resolve(ret);
    }

    @PluginMethod
    public void clearSession(PluginCall call) {
        Context ctx = getContext();
        CallPrefs.clearSession(ctx);
        IncomingCallNotificationHelper.cancelIncomingCall(ctx, null);
        CallPollService.stopServiceNow(ctx);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void setAppInForeground(PluginCall call) {
        boolean inFg = Boolean.TRUE.equals(call.getBoolean("inForeground", false));
        CallPrefs.setInForeground(getContext(), inFg);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void dismissCallNotification(PluginCall call) {
        String callId = call.getString("callId", "");
        IncomingCallNotificationHelper.cancelIncomingCall(getContext(), callId);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void getPendingCallAction(PluginCall call) {
        String[] pending = CallPrefs.consumePendingCallAction(getContext());
        JSObject ret = new JSObject();
        if (pending != null && pending.length >= 2) {
            ret.put("callId", pending[0]);
            ret.put("action", pending[1]);
        } else {
            ret.put("callId", "");
            ret.put("action", "");
        }
        call.resolve(ret);
    }

    @PluginMethod
    public void showMessageNotification(PluginCall call) {
        Context ctx = getContext();
        String roomId = call.getString("roomId", "");
        String title = call.getString("title", "پیام جدید در چت خانواده");
        String body = call.getString("body", "یک پیام جدید دریافت کردید");
        Integer countObj = call.getInt("unreadCount", 1);
        int unreadCount = countObj != null ? countObj : 1;
        IncomingCallNotificationHelper.showChatMessageNotification(ctx, roomId, title, body, unreadCount);
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void clearMessageNotifications(PluginCall call) {
        IncomingCallNotificationHelper.cancelChatMessageNotifications(getContext());
        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }

    @PluginMethod
    public void consumePendingOpenChat(PluginCall call) {
        boolean open = CallPrefs.consumePendingOpenChat(getContext());
        JSObject ret = new JSObject();
        ret.put("open", open);
        call.resolve(ret);
    }

    private boolean isXiaomiFamily() {
        String mfg = Build.MANUFACTURER != null ? Build.MANUFACTURER.toLowerCase() : "";
        String brand = Build.BRAND != null ? Build.BRAND.toLowerCase() : "";
        return mfg.contains("xiaomi") || mfg.contains("redmi") || mfg.contains("poco")
                || brand.contains("xiaomi") || brand.contains("redmi") || brand.contains("poco");
    }

    @PluginMethod
    public void getPermissionStatus(PluginCall call) {
        Context ctx = getContext();
        boolean fullScreenAllowed = true;
        if (Build.VERSION.SDK_INT >= 34) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            fullScreenAllowed = nm == null || nm.canUseFullScreenIntent();
        }
        boolean notifAllowed = true;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notifAllowed = ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                    == PackageManager.PERMISSION_GRANTED;
        }
        JSObject ret = new JSObject();
        ret.put("notificationsGranted", notifAllowed);
        ret.put("fullScreenIntentGranted", fullScreenAllowed);
        ret.put("isXiaomi", isXiaomiFamily());
        ret.put("sdkInt", Build.VERSION.SDK_INT);
        call.resolve(ret);
    }

    @PluginMethod
    public void openBackgroundPermissions(PluginCall call) {
        Context ctx = getContext();
        boolean opened = false;
        if (getActivity() != null && isXiaomiFamily()) {
            try {
                Intent miui = new Intent("miui.intent.action.APP_PERM_EDITOR");
                miui.setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.PermissionsEditorActivity");
                miui.putExtra("extra_pkgname", ctx.getPackageName());
                getActivity().startActivity(miui);
                opened = true;
            } catch (Exception ignored) {
                try {
                    Intent miuiAlt = new Intent("miui.intent.action.APP_PERM_EDITOR");
                    miuiAlt.setClassName("com.miui.securitycenter", "com.miui.permcenter.permissions.AppPermissionsEditorActivity");
                    miuiAlt.putExtra("extra_pkgname", ctx.getPackageName());
                    getActivity().startActivity(miuiAlt);
                    opened = true;
                } catch (Exception ignored2) {}
            }
        }
        if (!opened && getActivity() != null) {
            try {
                Intent appSettings = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
                appSettings.setData(Uri.parse("package:" + ctx.getPackageName()));
                getActivity().startActivity(appSettings);
                opened = true;
            } catch (Exception ignored) {}
        }
        JSObject ret = new JSObject();
        ret.put("ok", opened);
        ret.put("isXiaomi", isXiaomiFamily());
        call.resolve(ret);
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        Context ctx = getContext();
        IncomingCallNotificationHelper.ensureChannels(ctx);

        List<String> needed = new ArrayList<>();
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU
                && ContextCompat.checkSelfPermission(ctx, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.POST_NOTIFICATIONS);
        }
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.RECORD_AUDIO);
        }
        if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA)
                != PackageManager.PERMISSION_GRANTED) {
            needed.add(Manifest.permission.CAMERA);
        }

        if (!needed.isEmpty() && getActivity() != null) {
            ActivityCompat.requestPermissions(getActivity(), needed.toArray(new String[0]), REQ_CALL_PERMS);
        }

        // On Android 14+ (API 34+), open the system Full-Screen Intent toggle if requested & not yet granted
        boolean shouldOpenFsSettings = !Boolean.FALSE.equals(call.getBoolean("openFullScreenSettings", true));
        boolean openedFullScreenSettings = false;
        if (shouldOpenFsSettings && Build.VERSION.SDK_INT >= 34 && getActivity() != null) {
            NotificationManager nm = (NotificationManager) ctx.getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && !nm.canUseFullScreenIntent()) {
                try {
                    Intent i = new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT);
                    i.setData(Uri.parse("package:" + ctx.getPackageName()));
                    getActivity().startActivity(i);
                    openedFullScreenSettings = true;
                } catch (Exception ignored) {}
            }
        }

        if (CallPrefs.isEnabled(ctx)) {
            CallPollService.ensureStarted(ctx);
        }

        JSObject ret = new JSObject();
        ret.put("ok", true);
        ret.put("isXiaomi", isXiaomiFamily());
        ret.put("openedFullScreenSettings", openedFullScreenSettings);
        call.resolve(ret);
    }
}
