package app.sediqi.familytree;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Restarts the incoming-call background monitor after phone reboot or app update.
 */
public class CallBootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_MY_PACKAGE_REPLACED.equals(action)) {
            if (CallPrefs.isEnabled(context)) {
                CallPollService.ensureStarted(context);
            }
        }
    }
}
