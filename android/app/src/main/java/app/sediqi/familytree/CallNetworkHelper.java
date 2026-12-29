package app.sediqi.familytree;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.HashSet;
import java.util.Set;

/**
 * Direct HTTPS signaling helper communicating with the user's own Iranian PHP host.
 * Zero Google/FCM dependency and works without VPN.
 */
public final class CallNetworkHelper {

    public static final class IncomingCallInfo {
        public final String callId;
        public final String callerName;
        public final String kind;
        public final String roomId;

        public IncomingCallInfo(String callId, String callerName, String kind, String roomId) {
            this.callId = callId;
            this.callerName = callerName;
            this.kind = kind;
            this.roomId = roomId;
        }
    }

    public static final class PollResult {
        public final IncomingCallInfo ringingCall;
        public final Set<String> activeRingingIds;
        public final boolean authFailed;
        public final boolean ok;

        public PollResult(IncomingCallInfo ringingCall, Set<String> activeRingingIds, boolean authFailed, boolean ok) {
            this.ringingCall = ringingCall;
            this.activeRingingIds = activeRingingIds;
            this.authFailed = authFailed;
            this.ok = ok;
        }
    }

    private CallNetworkHelper() {}

    public static PollResult pollIncomingCall(Context ctx) {
        String baseUrl = CallPrefs.getBaseUrl(ctx);
        String token = CallPrefs.getAuthToken(ctx);
        String profileId = CallPrefs.getProfileId(ctx);
        Set<String> ringingIds = new HashSet<>();

        if (baseUrl.isEmpty() || token.isEmpty() || profileId.isEmpty()) {
            return new PollResult(null, ringingIds, false, false);
        }

        HttpURLConnection conn = null;
        try {
            String endpoint = baseUrl + "/api/cloud-relay.php?action=chat_call_poll&_t=" + System.currentTimeMillis();
            URL url = new URL(endpoint);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setUseCaches(false);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) ShajarehSediqi/8.14");
            conn.setRequestProperty("Accept-Language", "fa-IR,fa;q=0.9,en;q=0.8");
            conn.setRequestProperty("Authorization", "Bearer " + token);
            conn.setRequestProperty("X-Auth-Token", token);
            conn.setRequestProperty("Accept", "application/json");

            int code = conn.getResponseCode();
            if (code == 401) {
                return new PollResult(null, ringingIds, true, false);
            }
            if (code < 200 || code >= 300) {
                return new PollResult(null, ringingIds, false, false);
            }

            String body = readStream(conn.getInputStream());
            JSONObject root = new JSONObject(body);
            if (!root.optBoolean("ok", false)) {
                return new PollResult(null, ringingIds, false, false);
            }

            JSONArray calls = root.optJSONArray("calls");
            if (calls == null) {
                return new PollResult(null, ringingIds, false, false);
            }

            IncomingCallInfo firstRinging = null;
            for (int i = 0; i < calls.length(); i++) {
                JSONObject c = calls.optJSONObject(i);
                if (c == null) continue;
                String status = c.optString("status", "");
                String calleeId = c.optString("calleeId", "");
                String callId = c.optString("id", "");
                if ("ringing".equals(status) && profileId.equals(calleeId) && !callId.isEmpty()) {
                    ringingIds.add(callId);
                    if (firstRinging == null && !CallPrefs.isCallDismissed(ctx, callId)) {
                        String callerName = c.optString("callerName", "عضو خانواده");
                        if (callerName.trim().isEmpty()) callerName = "عضو خانواده";
                        String kind = "video".equals(c.optString("kind", "audio")) ? "video" : "audio";
                        String roomId = c.optString("roomId", "");
                        firstRinging = new IncomingCallInfo(callId, callerName, kind, roomId);
                    }
                }
            }
            return new PollResult(firstRinging, ringingIds, false, true);
        } catch (Exception ignored) {
            return new PollResult(null, ringingIds, false, false);
        } finally {
            if (conn != null) {
                try {
                    conn.disconnect();
                } catch (Exception ignored) {}
            }
        }
    }

    public static void declineCallAsync(Context ctx, String callId) {
        if (callId == null || callId.trim().isEmpty()) return;
        final String baseUrl = CallPrefs.getBaseUrl(ctx);
        final String token = CallPrefs.getAuthToken(ctx);
        if (baseUrl.isEmpty() || token.isEmpty()) return;
        final String targetId = callId.trim();

        new Thread(() -> {
            HttpURLConnection conn = null;
            try {
                String endpoint = baseUrl + "/api/cloud-relay.php?action=chat_call_end";
                URL url = new URL(endpoint);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setDoOutput(true);
                conn.setConnectTimeout(6000);
                conn.setReadTimeout(6000);
                conn.setInstanceFollowRedirects(true);
                conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) ShajarehSediqi/8.14");
                conn.setRequestProperty("Accept-Language", "fa-IR,fa;q=0.9,en;q=0.8");
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                conn.setRequestProperty("Authorization", "Bearer " + token);
                conn.setRequestProperty("X-Auth-Token", token);

                JSONObject payload = new JSONObject();
                payload.put("callId", targetId);
                payload.put("status", "rejected");
                byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);

                try (OutputStream os = conn.getOutputStream()) {
                    os.write(bytes);
                    os.flush();
                }
                conn.getResponseCode();
            } catch (Exception ignored) {
            } finally {
                if (conn != null) {
                    try {
                        conn.disconnect();
                    } catch (Exception ignored) {}
                }
            }
        }).start();
    }

    /**
     * Polls /api/cloud-relay.php?action=chat_rooms in background on Android APK
     * and posts native sound/banner notifications for genuinely new incoming messages.
     */
    public static boolean pollChatMessages(Context ctx) {
        if (!CallPrefs.isChatNotifEnabled(ctx)) return false;
        String baseUrl = CallPrefs.getBaseUrl(ctx);
        String token = CallPrefs.getAuthToken(ctx);
        String profileId = CallPrefs.getProfileId(ctx);
        if (baseUrl.isEmpty() || token.isEmpty() || profileId.isEmpty()) return false;

        HttpURLConnection conn = null;
        try {
            String endpoint = baseUrl + "/api/cloud-relay.php?action=chat_rooms&_t=" + System.currentTimeMillis();
            URL url = new URL(endpoint);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(6000);
            conn.setReadTimeout(6000);
            conn.setUseCaches(false);
            conn.setInstanceFollowRedirects(true);
            conn.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) ShajarehSediqi/8.14");
            conn.setRequestProperty("Accept-Language", "fa-IR,fa;q=0.9,en;q=0.8");
            conn.setRequestProperty("Authorization", "Bearer " + token);
            conn.setRequestProperty("X-Auth-Token", token);
            conn.setRequestProperty("Accept", "application/json");

            int code = conn.getResponseCode();
            if (code == 401) {
                return true; // authFailed
            }
            if (code < 200 || code >= 300) {
                return false;
            }

            String body = readStream(conn.getInputStream());
            JSONObject root = new JSONObject(body);
            if (!root.optBoolean("ok", false)) return false;

            JSONArray rooms = root.optJSONArray("rooms");
            if (rooms == null) return false;

            boolean seeded = CallPrefs.isMsgPollSeeded(ctx);
            JSONObject prevMap;
            try {
                prevMap = new JSONObject(CallPrefs.getLastSeenRoomsJson(ctx));
            } catch (Exception e) {
                prevMap = new JSONObject();
            }
            JSONObject nextMap = new JSONObject();
            boolean showPreview = CallPrefs.isShowPreviewEnabled(ctx);

            for (int i = 0; i < rooms.length(); i++) {
                JSONObject room = rooms.optJSONObject(i);
                if (room == null) continue;
                String roomId = room.optString("id", "").trim();
                String lastAt = room.optString("lastMessageAt", "").trim();
                String senderId = room.optString("lastMessageSenderId", "").trim();
                if (roomId.isEmpty() || lastAt.isEmpty()) continue;

                nextMap.put(roomId, lastAt);
                if (!seeded) continue;
                if (senderId.equals(profileId)) continue;

                String prevAt = prevMap.optString(roomId, "");
                if (!prevAt.equals(lastAt) && (prevAt.isEmpty() || lastAt.compareTo(prevAt) > 0)) {
                    String senderName = room.optString("lastMessageSenderName", "اعضای خانواده").trim();
                    if (senderName.isEmpty()) senderName = "اعضای خانواده";
                    String roomTitle = room.optString("title", "").trim();
                    String roomType = room.optString("type", "direct");
                    String rawText = room.optString("lastMessageText", "").trim();
                    boolean isEncrypted = rawText.startsWith("\uD83D\uDD12E2EE1:") || rawText.startsWith("\uD83D\uDD12E2EE2:");

                    String notifTitle = ("group".equals(roomType) && !roomTitle.isEmpty())
                            ? (roomTitle + " • " + senderName)
                            : ("پیام جدید از " + senderName);
                    String notifBody;
                    if (!showPreview) {
                        notifBody = "یک پیام جدید در چت خانواده دارید";
                    } else if (isEncrypted) {
                        notifBody = "\uD83D\uDD12 یک پیام رمزگذاری‌شده جدید دریافت کردید";
                    } else if (!rawText.isEmpty()) {
                        notifBody = rawText.length() > 140 ? rawText.substring(0, 140) + "…" : rawText;
                    } else {
                        notifBody = "یک پیام جدید در چت خانواده دارید";
                    }

                    IncomingCallNotificationHelper.showChatMessageNotification(ctx, roomId, notifTitle, notifBody, 1);
                }
            }

            CallPrefs.saveLastSeenRoomsJson(ctx, nextMap.toString());
            return false;
        } catch (Exception ignored) {
            return false;
        } finally {
            if (conn != null) {
                try {
                    conn.disconnect();
                } catch (Exception ignored) {}
            }
        }
    }

    private static String readStream(InputStream is) throws Exception {
        if (is == null) return "";
        StringBuilder sb = new StringBuilder();
        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
            String line;
            while ((line = br.readLine()) != null) {
                sb.append(line);
            }
        }
        return sb.toString();
    }
}
