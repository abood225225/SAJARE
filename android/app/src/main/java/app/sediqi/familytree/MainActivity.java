package app.sediqi.familytree;

import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(NativeCallBridgePlugin.class);
        super.onCreate(savedInstanceState);
        IncomingCallNotificationHelper.ensureChannels(this);
        handleCallIntent(getIntent(), false);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleCallIntent(intent, true);
    }

    @Override
    public void onResume() {
        super.onResume();
        CallPrefs.setInForeground(this, true);
        if (CallPrefs.isEnabled(this)) {
            CallPollService.ensureStarted(this);
        }
    }

    @Override
    public void onPause() {
        CallPrefs.setInForeground(this, false);
        if (CallPrefs.isEnabled(this)) {
            CallPollService.ensureStarted(this);
        }
        super.onPause();
    }

    @Override
    public void onStop() {
        CallPrefs.setInForeground(this, false);
        super.onStop();
    }

    @Override
    public void onDestroy() {
        CallPrefs.setInForeground(this, false);
        super.onDestroy();
    }

    private void handleCallIntent(Intent intent, boolean dispatchLive) {
        if (intent == null) return;

        // Handle tapping a native chat message notification
        if (intent.getBooleanExtra(IncomingCallNotificationHelper.EXTRA_OPEN_CHAT, false)) {
            IncomingCallNotificationHelper.cancelChatMessageNotifications(this);
            CallPrefs.setPendingOpenChat(this, true);
            if (dispatchLive && getBridge() != null && getBridge().getWebView() != null) {
                getBridge().getWebView().post(() ->
                        getBridge().getWebView().evaluateJavascript(
                                "window.dispatchEvent(new CustomEvent('open-family-chat'));",
                                null
                        )
                );
            }
            return;
        }

        String callId = intent.getStringExtra(IncomingCallNotificationHelper.EXTRA_CALL_ID);
        String callAction = intent.getStringExtra(IncomingCallNotificationHelper.EXTRA_CALL_ACTION);
        if (callId == null || callId.trim().isEmpty()) return;

        String cleanAction = (callAction == null || callAction.trim().isEmpty()) ? "open" : callAction.trim();
        IncomingCallNotificationHelper.cancelIncomingCall(this, callId);
        CallPrefs.markCallDismissed(this, callId);
        CallPrefs.setPendingCallAction(this, callId, cleanAction);

        // Allow showing directly over lock screen when answering an incoming call
        if ("answer".equals(cleanAction) || "open".equals(cleanAction)) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
                setShowWhenLocked(true);
                setTurnScreenOn(true);
            } else {
                getWindow().addFlags(
                        WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                );
            }
        }

        if (dispatchLive && getBridge() != null && getBridge().getWebView() != null) {
            final String safeId = callId.replaceAll("[^a-zA-Z0-9_-]", "");
            final String safeAction = ("answer".equals(cleanAction) || "decline".equals(cleanAction))
                    ? cleanAction
                    : "open";
            if (!safeId.isEmpty()) {
                getBridge().getWebView().post(() ->
                        getBridge().getWebView().evaluateJavascript(
                                "window.dispatchEvent(new CustomEvent('native-call-action',{detail:{callId:'"
                                        + safeId + "',action:'" + safeAction + "'}}));",
                                null
                        )
                );
            }
        }
    }
}
