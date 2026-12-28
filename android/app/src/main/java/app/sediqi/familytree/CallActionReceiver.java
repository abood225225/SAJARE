package app.sediqi.familytree;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Handles notification action buttons (e.g., Decline) without launching the full app UI.
 */
public class CallActionReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (IncomingCallNotificationHelper.ACTION_DECLINE_CALL.equals(action)) {
            String callId = intent.getStringExtra(IncomingCallNotificationHelper.EXTRA_CALL_ID);
            CallPrefs.markCallDismissed(context, callId);
            IncomingCallNotificationHelper.cancelIncomingCall(context, callId);
            CallNetworkHelper.declineCallAsync(context, callId);
        }
    }
}
