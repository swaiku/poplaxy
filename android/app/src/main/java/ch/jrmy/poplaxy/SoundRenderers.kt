package ch.jrmy.poplaxy

import android.content.Context
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.common.util.Util
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.audio.AudioOutputProvider
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.AudioTrackAudioOutputProvider
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.audio.ForwardingAudioOutputProvider
import androidx.media3.exoplayer.audio.TeeAudioProcessor

/** Some TVs give 1 MB to the sound: Media3 asks for 2 to 4 with DTS-HD, and its own retries never go low enough. */
@OptIn(UnstableApi::class)
class SoundRenderers(context: Context, private val meter: LevelMeter?) : DefaultRenderersFactory(context) {
    override fun buildAudioSink(context: Context, enableFloatOutput: Boolean, enableAudioOutputPlaybackParams: Boolean): AudioSink =
        DefaultAudioSink.Builder(context)
            .setEnableFloatOutput(enableFloatOutput)
            .setEnableAudioOutputPlaybackParameters(enableAudioOutputPlaybackParams)
            .setAudioOutputProvider(SmallerBuffer(AudioTrackAudioOutputProvider.Builder(context).build()))
            .apply { meter?.let { setAudioProcessors(arrayOf(TeeAudioProcessor(it))) } }
            .build()

    private class SmallerBuffer(provider: AudioOutputProvider) : ForwardingAudioOutputProvider(provider) {
        override fun getAudioOutput(config: AudioOutputProvider.OutputConfig) = try {
            super.getAudioOutput(config)
        } catch (error: AudioOutputProvider.InitializationException) {
            // PCM must hold whole frames, and Media3 already retries it well.
            if (Util.isEncodingLinearPcm(config.encoding) || config.bufferSize <= SMALL_BUFFER) throw error
            super.getAudioOutput(config.buildUpon().setBufferSize(SMALL_BUFFER).build())
        }
    }

    private companion object {
        const val SMALL_BUFFER = 512 * 1024 // bytes: Android rounds up to a power of two, and 1 MB does not fit in 1 MB
    }
}
