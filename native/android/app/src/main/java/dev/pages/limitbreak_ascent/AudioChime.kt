package dev.pages.limitbreak_ascent

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioTrack
import kotlin.math.PI
import kotlin.math.sin

/**
 * Plays a short two-tone rest completion chime using AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK
 * so background music apps (Spotify, YouTube Music, podcasts) duck briefly instead of pausing.
 */
object AudioChime {
    private const val SAMPLE_RATE = 24_000

    fun play(context: Context) {
        val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        if (audioManager.ringerMode == AudioManager.RINGER_MODE_SILENT) return

        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        val focusRequest = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
            .setAudioAttributes(attrs)
            .setAcceptsDelayedFocusGain(false)
            .build()

        val pcm = synthesizeTwoTone()
        val format = AudioFormat.Builder()
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .setSampleRate(SAMPLE_RATE)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .build()

        val granted = audioManager.requestAudioFocus(focusRequest)
        var track: AudioTrack? = null
        try {
            track = AudioTrack.Builder()
                .setAudioAttributes(attrs)
                .setAudioFormat(format)
                .setBufferSizeInBytes(pcm.size * 2)
                .setTransferMode(AudioTrack.MODE_STATIC)
                .build()
            track.write(pcm, 0, pcm.size)
            track.play()
            Thread.sleep(360L)
        } catch (_: Throwable) {
            // Audio device unavailable or interrupted.
        } finally {
            try {
                track?.stop()
                track?.release()
            } catch (_: Throwable) {
            }
            if (granted == AudioManager.AUDIOFOCUS_REQUEST_GRANTED) {
                audioManager.abandonAudioFocusRequest(focusRequest)
            }
        }
    }

    private fun synthesizeTwoTone(): ShortArray {
        val totalSamples = (SAMPLE_RATE * 0.34).toInt()
        val buf = ShortArray(totalSamples)
        val seg1End = (SAMPLE_RATE * 0.14).toInt()
        val seg2Start = (SAMPLE_RATE * 0.17).toInt()
        val seg2End = (SAMPLE_RATE * 0.33).toInt()

        for (i in 0 until totalSamples) {
            val sample = when {
                i < seg1End -> {
                    val env = envelope(i, 0, seg1End)
                    sin(2.0 * PI * 660.0 * i / SAMPLE_RATE) * env * 0.28
                }
                i in seg2Start until seg2End -> {
                    val env = envelope(i, seg2Start, seg2End)
                    sin(2.0 * PI * 880.0 * (i - seg2Start) / SAMPLE_RATE) * env * 0.28
                }
                else -> 0.0
            }
            buf[i] = (sample * Short.MAX_VALUE).toInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt()).toShort()
        }
        return buf
    }

    private fun envelope(pos: Int, start: Int, end: Int): Double {
        val len = (end - start).coerceAtLeast(1)
        val rel = (pos - start).toDouble() / len
        val fadeIn = (rel / 0.12).coerceAtMost(1.0)
        val fadeOut = ((1.0 - rel) / 0.25).coerceAtMost(1.0)
        return fadeIn * fadeOut
    }
}
