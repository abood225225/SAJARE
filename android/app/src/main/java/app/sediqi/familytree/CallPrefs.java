package app.sediqi.familytree;

import android.content.Context;
import android.content.SharedPreferences;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/**
 * Persistent configuration for the native background incoming-call listener.
 * Stores only the user's host base URL, active chat auth token, and profile ID.
 */
public final class CallPrefs {
    private static final String PREFS_NAME = "sediqi_call_prefs";
    private static final String KEY_BASE_URL = "base_url";
    private static final String KEY_AUTH_TOKEN = "auth_token";
    private static final String KEY_PROFILE_ID = "profile_id";
    private static final String KEY_ENABLED = "enabled";
    private static final String KEY_IN_FOREGROUND = "in_foreground";
    private static final String KEY_ACTIVE_NOTIF_CALL_ID = "active_notif_call_id";
    private static final String KEY_DISMISSED_IDS = "dismissed_call_ids";
    private static final String KEY_PENDING_CALL_ID = "pending_call_id";
    private static final String KEY_PENDING_CALL_ACTION = "pending_call_action";
    private static final String KEY_LAST_SEEN_ROOMS_JSON = "last_seen_rooms_json";
    private static final String KEY_MSG_SEEDED = "msg_poll_seeded";
    private static final String KEY_PENDING_OPEN_CHAT = "pending_open_chat";
    private static final String KEY_NOTIF_ENABLED = "chat_notif_enabled";
    private static final String KEY_SHOW_PREVIEW = "chat_notif_show_preview";

    private CallPrefs() {}

    private static SharedPreferences prefs(Context ctx) {
        return ctx.getApplicationContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
    }

    public static void saveConfig(Context ctx, String baseUrl, String authToken, String profileId, boolean enabled) {
        String cleanUrl = sanitizeBaseUrl(baseUrl);
        prefs(ctx).edit()
                .putString(KEY_BASE_URL, cleanUrl)
                .putString(KEY_AUTH_TOKEN, authToken != null ? authToken.trim() : "")
                .putString(KEY_PROFILE_ID, profileId != null ? profileId.trim() : "")
                .putBoolean(KEY_ENABLED, enabled)
                .apply();
    }

    public static void clearSession(Context ctx) {
        prefs(ctx).edit()
                .remove(KEY_AUTH_TOKEN)
                .remove(KEY_PROFILE_ID)
                .putBoolean(KEY_ENABLED, false)
                .remove(KEY_ACTIVE_NOTIF_CALL_ID)
                .remove(KEY_PENDING_CALL_ID)
                .remove(KEY_PENDING_CALL_ACTION)
                .remove(KEY_LAST_SEEN_ROOMS_JSON)
                .putBoolean(KEY_MSG_SEEDED, false)
                .putBoolean(KEY_PENDING_OPEN_CHAT, false)
                .apply();
    }

    public static String sanitizeBaseUrl(String raw) {
        if (raw == null) return "";
        String url = raw.trim();
        while (url.endsWith("/")) {
            url = url.substring(0, url.length() - 1);
        }
        if (url.startsWith("https://") || url.startsWith("http://")) {
            return url;
        }
        return "";
    }

    public static String getBaseUrl(Context ctx) {
        return prefs(ctx).getString(KEY_BASE_URL, "");
    }

    public static String getAuthToken(Context ctx) {
        return prefs(ctx).getString(KEY_AUTH_TOKEN, "");
    }

    public static String getProfileId(Context ctx) {
        return prefs(ctx).getString(KEY_PROFILE_ID, "");
    }

    public static boolean isEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_ENABLED, false)
                && !getBaseUrl(ctx).isEmpty()
                && !getAuthToken(ctx).isEmpty()
                && !getProfileId(ctx).isEmpty();
    }

    public static void setInForeground(Context ctx, boolean inForeground) {
        prefs(ctx).edit().putBoolean(KEY_IN_FOREGROUND, inForeground).apply();
    }

    public static boolean isInForeground(Context ctx) {
        return prefs(ctx).getBoolean(KEY_IN_FOREGROUND, false);
    }

    public static void setActiveNotifCallId(Context ctx, String callId) {
        prefs(ctx).edit().putString(KEY_ACTIVE_NOTIF_CALL_ID, callId != null ? callId : "").apply();
    }

    public static String getActiveNotifCallId(Context ctx) {
        return prefs(ctx).getString(KEY_ACTIVE_NOTIF_CALL_ID, "");
    }

    public static void markCallDismissed(Context ctx, String callId) {
        if (callId == null || callId.trim().isEmpty()) return;
        String clean = callId.trim();
        String existing = prefs(ctx).getString(KEY_DISMISSED_IDS, "");
        List<String> list = new ArrayList<>();
        if (existing != null && !existing.isEmpty()) {
            list.addAll(Arrays.asList(existing.split(",")));
        }
        if (!list.contains(clean)) {
            list.add(clean);
            while (list.size() > 16) {
                list.remove(0);
            }
        }
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < list.size(); i++) {
            if (i > 0) sb.append(',');
            sb.append(list.get(i));
        }
        prefs(ctx).edit().putString(KEY_DISMISSED_IDS, sb.toString()).apply();
    }

    public static boolean isCallDismissed(Context ctx, String callId) {
        if (callId == null || callId.trim().isEmpty()) return false;
        String existing = prefs(ctx).getString(KEY_DISMISSED_IDS, "");
        if (existing == null || existing.isEmpty()) return false;
        for (String id : existing.split(",")) {
            if (callId.trim().equals(id)) return true;
        }
        return false;
    }

    public static void setPendingCallAction(Context ctx, String callId, String action) {
        prefs(ctx).edit()
                .putString(KEY_PENDING_CALL_ID, callId != null ? callId : "")
                .putString(KEY_PENDING_CALL_ACTION, action != null ? action : "open")
                .apply();
    }

    public static String[] consumePendingCallAction(Context ctx) {
        SharedPreferences p = prefs(ctx);
        String callId = p.getString(KEY_PENDING_CALL_ID, "");
        String action = p.getString(KEY_PENDING_CALL_ACTION, "open");
        if (callId == null || callId.isEmpty()) return null;
        p.edit().remove(KEY_PENDING_CALL_ID).remove(KEY_PENDING_CALL_ACTION).apply();
        return new String[]{callId, action != null ? action : "open"};
    }

    public static void setChatNotifPrefs(Context ctx, boolean enabled, boolean showPreview) {
        prefs(ctx).edit()
                .putBoolean(KEY_NOTIF_ENABLED, enabled)
                .putBoolean(KEY_SHOW_PREVIEW, showPreview)
                .apply();
    }

    public static boolean isChatNotifEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_NOTIF_ENABLED, true);
    }

    public static boolean isShowPreviewEnabled(Context ctx) {
        return prefs(ctx).getBoolean(KEY_SHOW_PREVIEW, true);
    }

    public static boolean isMsgPollSeeded(Context ctx) {
        return prefs(ctx).getBoolean(KEY_MSG_SEEDED, false);
    }

    public static String getLastSeenRoomsJson(Context ctx) {
        return prefs(ctx).getString(KEY_LAST_SEEN_ROOMS_JSON, "{}");
    }

    public static void saveLastSeenRoomsJson(Context ctx, String json) {
        prefs(ctx).edit()
                .putString(KEY_LAST_SEEN_ROOMS_JSON, json != null ? json : "{}")
                .putBoolean(KEY_MSG_SEEDED, true)
                .apply();
    }

    public static void setPendingOpenChat(Context ctx, boolean pending) {
        prefs(ctx).edit().putBoolean(KEY_PENDING_OPEN_CHAT, pending).apply();
    }

    public static boolean consumePendingOpenChat(Context ctx) {
        SharedPreferences p = prefs(ctx);
        boolean val = p.getBoolean(KEY_PENDING_OPEN_CHAT, false);
        if (val) {
            p.edit().putBoolean(KEY_PENDING_OPEN_CHAT, false).apply();
        }
        return val;
    }
}
