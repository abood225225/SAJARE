package app.sediqi.familytree;

import android.content.Context;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.Ringtone;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;

/**
 * Dedicated looping ringtone & vibration manager for incoming calls.
 * Ensures continuous phone-like ringing even when Android 12-16 or MIUI/HyperOS
 * demotes a full-screen intent to a heads-up notification or ignores FLAG_INSISTENT.
 */
public final class CallRinger {
    private static final long MAX_RING_MS = 65000L;
    private static final long[] VIBRATE_PATTERN = new long[]{0, 900, 450, 900, 450};

    private static final Handler MAIN_HANDLER = new Handler(Looper.getMainLooper());
    private static final Runnable AUTO_STOP_RUNNABLE = CallRinger::stopAll;

    private static MediaPlayer mediaPlayer;
    private static Ringtone ringtone;
    private static Vibrator vibrator;
    private static String activeCallId = "";
    private static boolean isRinging = false;
    private static boolean audioActive = false;

    private CallRinger() {}

    public static synchronized void start(Context ctx, String callId) {
        start(ctx, callId, true);
    }

    public static synchronized void start(Context ctx, String callId, boolean playAudio) {
        if (ctx == null) return;
        Context appCtx = ctx.getApplicationContext();
        String safeId = callId == null ? "" : callId.trim();

        // Idempotent: avoid cutting off or doubling audio/vibration for the same ringing call
        if (isRinging && !safeId.isEmpty() && safeId.equals(activeCallId)) {
            if (playAudio && !audioActive) {
                int ringerMode = AudioManager.RINGER_MODE_NORMAL;
                try {
                    AudioManager am = (AudioManager) appCtx.getSystemService(Context.AUDIO_SERVICE);
                    if (am != null) ringerMode = am.getRingerMode();
                } catch (Exception ignored) {}
                if (ringerMode == AudioManager.RINGER_MODE_NORMAL) {
                    startAudioLocked(appCtx);
                    audioActive = true;
                }
            }
            return;
        }

        stopLocked();
        activeCallId = safeId;
        isRinging = true;
        audioActive = false;

        int ringerMode = AudioManager.RINGER_MODE_NORMAL;
        try {
            AudioManager am = (AudioManager) appCtx.getSystemService(Context.AUDIO_SERVICE);
            if (am != null) {
                ringerMode = am.getRingerMode();
            }
        } catch (Exception ignored) {}

        if (playAudio && ringerMode == AudioManager.RINGER_MODE_NORMAL) {
            startAudioLocked(appCtx);
            audioActive = true;
        }

        if (ringerMode != AudioManager.RINGER_MODE_SILENT) {
            startVibrationLocked(appCtx);
        }

        MAIN_HANDLER.removeCallbacks(AUTO_STOP_RUNNABLE);
        MAIN_HANDLER.postDelayed(AUTO_STOP_RUNNABLE, MAX_RING_MS);
    }

    public static synchronized boolean isRingingFor(String callId) {
        return isRinging && callId != null && !callId.isEmpty() && callId.equals(activeCallId);
    }

    public static synchronized void stop(String callId) {
        if (callId != null && !callId.isEmpty() && !activeCallId.isEmpty() && !callId.equals(activeCallId)) {
            return;
        }
        stopLocked();
    }

    public static synchronized void stopAll() {
        stopLocked();
    }

    private static void startAudioLocked(Context appCtx) {
        Uri uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
        if (uri == null) {
            uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION);
        }
        if (uri == null) return;

        boolean started = false;
        try {
            MediaPlayer mp = new MediaPlayer();
            mp.setDataSource(appCtx, uri);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                mp.setAudioAttributes(new AudioAttributes.Builder()
                        .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                        .build());
            } else {
                mp.setAudioStreamType(AudioManager.STREAM_RING);
            }
            mp.setLooping(true);
            mp.setOnErrorListener((player, what, extra) -> {
                stopAll();
                return true;
            });
            mp.prepare();
            mp.start();
            mediaPlayer = mp;
            started = true;
        } catch (Exception ignored) {
            if (mediaPlayer != null) {
                try {
                    mediaPlayer.release();
                } catch (Exception ignored2) {}
                mediaPlayer = null;
            }
        }

        if (!started) {
            try {
                Ringtone rt = RingtoneManager.getRingtone(appCtx, uri);
                if (rt != null) {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                        rt.setLooping(true);
                    }
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                        rt.setAudioAttributes(new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                                .build());
                    }
                    rt.play();
                    ringtone = rt;
                }
            } catch (Exception ignored) {
                ringtone = null;
            }
        }
    }

    private static void startVibrationLocked(Context appCtx) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                VibratorManager vm = (VibratorManager) appCtx.getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                vibrator = vm != null ? vm.getDefaultVibrator() : null;
            } else {
                @SuppressWarnings("deprecation")
                Vibrator v = (Vibrator) appCtx.getSystemService(Context.VIBRATOR_SERVICE);
                vibrator = v;
            }

            if (vibrator != null && vibrator.hasVibrator()) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    vibrator.vibrate(VibrationEffect.createWaveform(VIBRATE_PATTERN, 0));
                } else {
                    @SuppressWarnings("deprecation")
                    long[] pat = VIBRATE_PATTERN;
                    vibrator.vibrate(pat, 0);
                }
            }
        } catch (Exception ignored) {
            vibrator = null;
        }
    }

    private static void stopLocked() {
        MAIN_HANDLER.removeCallbacks(AUTO_STOP_RUNNABLE);
        isRinging = false;
        audioActive = false;
        activeCallId = "";

        if (mediaPlayer != null) {
            try {
                if (mediaPlayer.isPlaying()) {
                    mediaPlayer.stop();
                }
            } catch (Exception ignored) {}
            try {
                mediaPlayer.release();
            } catch (Exception ignored) {}
            mediaPlayer = null;
        }

        if (ringtone != null) {
            try {
                if (ringtone.isPlaying()) {
                    ringtone.stop();
                }
            } catch (Exception ignored) {}
            ringtone = null;
        }

        if (vibrator != null) {
            try {
                vibrator.cancel();
            } catch (Exception ignored) {}
            vibrator = null;
        }
    }
}
