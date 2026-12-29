package app.sediqi.familytree;

import android.animation.ObjectAnimator;
import android.animation.PropertyValuesHolder;
import android.animation.ValueAnimator;
import android.app.KeyguardManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatActivity;

/**
 * Native full-screen incoming call screen shown over the Android lock screen.
 * Plays ringtone + vibration and lets the user Answer (launching MainActivity)
 * or Decline (notifying the Iranian host API directly).
 */
public class IncomingCallActivity extends AppCompatActivity {

    private String callId = "";
    private Ringtone ringtone;
    private MediaPlayer mediaPlayer;
    private Vibrator vibrator;
    private ObjectAnimator outerPulse;
    private ObjectAnimator innerPulse;
    private final Handler timeoutHandler = new Handler(Looper.getMainLooper());
    private final Runnable timeoutRunnable = this::finishQuietly;

    private final BroadcastReceiver callEndedReceiver = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            String endedId = intent.getStringExtra(IncomingCallNotificationHelper.EXTRA_CALL_ID);
            if (endedId == null || endedId.isEmpty() || endedId.equals(callId)) {
                finishQuietly();
            }
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        enableLockScreenFlags();
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_incoming_call);

        bindIntent(getIntent());
        setupUi();
        startRinging();
        startPulseAnimations();

        IntentFilter filter = new IntentFilter(IncomingCallNotificationHelper.ACTION_CALL_ENDED);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(callEndedReceiver, filter, Context.RECEIVER_NOT_EXPORTED);
        } else {
            registerReceiver(callEndedReceiver, filter);
        }

        // Auto-close after 65 seconds if unanswered (matches notification timeout)
        timeoutHandler.postDelayed(timeoutRunnable, 65000L);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        bindIntent(intent);
        setupUi();
    }

    private void enableLockScreenFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                    WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                            | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
                            | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            );
        }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    }

    private void bindIntent(Intent intent) {
        if (intent == null) return;
        String id = intent.getStringExtra(IncomingCallNotificationHelper.EXTRA_CALL_ID);
        if (id != null && !id.isEmpty()) {
            this.callId = id;
        }
    }

    private void setupUi() {
        Intent intent = getIntent();
        String callerName = intent != null ? intent.getStringExtra(IncomingCallNotificationHelper.EXTRA_CALLER_NAME) : null;
        String kind = intent != null ? intent.getStringExtra(IncomingCallNotificationHelper.EXTRA_CALL_KIND) : "audio";
        if (callerName == null || callerName.trim().isEmpty()) {
            callerName = "عضو خانواده";
        }

        TextView txtKind = findViewById(R.id.txt_call_kind);
        TextView txtName = findViewById(R.id.txt_caller_name);
        TextView txtInitial = findViewById(R.id.txt_caller_initial);
        Button btnAccept = findViewById(R.id.btn_call_accept);
        Button btnDecline = findViewById(R.id.btn_call_decline);

        txtKind.setText("video".equals(kind) ? "تماس تصویری ورودی..." : "تماس صوتی ورودی...");
        txtName.setText(callerName);
        String trimmedName = callerName.trim();
        txtInitial.setText(trimmedName.isEmpty() ? "؟" : new String(Character.toChars(trimmedName.codePointAt(0))));

        btnAccept.setOnClickListener(v -> handleAccept());
        btnDecline.setOnClickListener(v -> handleDecline());
    }

    private void startRinging() {
        stopRinging();
        Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (uri == null) {
            uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }
        boolean started = false;
        try {
            if (uri != null) {
                ringtone = RingtoneManager.getRingtone(getApplicationContext(), uri);
                if (ringtone != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        ringtone.setLooping(true);
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        ringtone.setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build());
                    }
                    ringtone.play();
                    started = ringtone.isPlaying();
                }
            }
        } catch (Exception ignored) {}

        // Fallback via MediaPlayer on STREAM_RING for devices (e.g. MIUI/HyperOS) where Ringtone may be muted
        if (!started && uri != null) {
            try {
                mediaPlayer = new MediaPlayer();
                mediaPlayer.setDataSource(getApplicationContext(), uri);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    mediaPlayer.setAudioAttributes(new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build());
                } else {
                    mediaPlayer.setAudioStreamType(AudioManager.STREAM_RING);
                }
                mediaPlayer.setLooping(true);
                mediaPlayer.prepare();
                mediaPlayer.start();
            } catch (Exception ignored) {
                mediaPlayer = null;
            }
        }

        try {
            vibrator = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
            if (vibrator != null && vibrator.hasVibrator()) {
                long[] pattern = new long[]{0, 800, 450, 800, 450};
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(pattern, 0));
                } else {
                    vibrator.vibrate(pattern, 0);
                }
            }
        } catch (Exception ignored) {}
    }

    private void stopRinging() {
        try {
            if (ringtone != null && ringtone.isPlaying()) {
                ringtone.stop();
            }
        } catch (Exception ignored) {}
        ringtone = null;

        try {
            if (mediaPlayer != null) {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
                mediaPlayer.release();
            }
        } catch (Exception ignored) {}
        mediaPlayer = null;

        try {
            if (vibrator != null) {
                vibrator.cancel();
            }
        } catch (Exception ignored) {}
    }

    private void startPulseAnimations() {
        View outer = findViewById(R.id.pulse_ring_outer);
        View inner = findViewById(R.id.pulse_ring_inner);
        if (outer != null) {
            outerPulse = ObjectAnimator.ofPropertyValuesHolder(
                    outer,
                    PropertyValuesHolder.ofFloat("scaleX", 0.85f, 1.15f),
                    PropertyValuesHolder.ofFloat("scaleY", 0.85f, 1.15f),
                    PropertyValuesHolder.ofFloat("alpha", 0.7f, 0.12f)
            );
            outerPulse.setDuration(1400);
            outerPulse.setRepeatCount(ValueAnimator.INFINITE);
            outerPulse.start();
        }
        if (inner != null) {
            innerPulse = ObjectAnimator.ofPropertyValuesHolder(
                    inner,
                    PropertyValuesHolder.ofFloat("scaleX", 0.9f, 1.1f),
                    PropertyValuesHolder.ofFloat("scaleY", 0.9f, 1.1f),
                    PropertyValuesHolder.ofFloat("alpha", 0.85f, 0.25f)
            );
            innerPulse.setDuration(1100);
            innerPulse.setRepeatCount(ValueAnimator.INFINITE);
            innerPulse.start();
        }
    }

    private void handleAccept() {
        stopRinging();
        timeoutHandler.removeCallbacks(timeoutRunnable);
        IncomingCallNotificationHelper.cancelIncomingCall(this, callId);
        CallPrefs.markCallDismissed(this, callId);
        CallPrefs.setPendingCallAction(this, callId, "answer");

        Intent main = new Intent(this, MainActivity.class);
        main.putExtra(IncomingCallNotificationHelper.EXTRA_CALL_ID, callId);
        main.putExtra(IncomingCallNotificationHelper.EXTRA_CALL_ACTION, "answer");
        main.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            KeyguardManager km = (KeyguardManager) getSystemService(Context.KEYGUARD_SERVICE);
            if (km != null && km.isKeyguardLocked()) {
                km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                    @Override
                    public void onDismissSucceeded() {
                        startActivity(main);
                        finish();
                    }

                    @Override
                    public void onDismissCancelled() {
                        startActivity(main);
                        finish();
                    }

                    @Override
                    public void onDismissError() {
                        startActivity(main);
                        finish();
                    }
                });
                return;
            }
        }
        startActivity(main);
        finish();
    }

    private void handleDecline() {
        stopRinging();
        timeoutHandler.removeCallbacks(timeoutRunnable);
        CallPrefs.markCallDismissed(this, callId);
        IncomingCallNotificationHelper.cancelIncomingCall(this, callId);
        CallNetworkHelper.declineCallAsync(this, callId);
        finish();
    }

    private void finishQuietly() {
        stopRinging();
        timeoutHandler.removeCallbacks(timeoutRunnable);
        finish();
    }

    @Override
    protected void onDestroy() {
        stopRinging();
        timeoutHandler.removeCallbacks(timeoutRunnable);
        if (outerPulse != null) outerPulse.cancel();
        if (innerPulse != null) innerPulse.cancel();
        try {
            unregisterReceiver(callEndedReceiver);
        } catch (Exception ignored) {}
        super.onDestroy();
    }
}
