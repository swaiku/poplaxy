package ch.jrmy.poplaxy

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.SurfaceTexture
import android.opengl.EGL14
import android.opengl.EGLConfig
import android.opengl.EGLContext
import android.opengl.EGLDisplay
import android.opengl.EGLExt
import android.opengl.EGLSurface
import android.opengl.GLES11Ext
import android.opengl.GLES30
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
import java.nio.ByteBuffer
import java.util.concurrent.CountDownLatch

/**
 * Cuts the picture with the graphics chip, for TVs whose video chip stretches it instead.
 * One rectangle per frame and nothing else, away from the interface: no copy, and only the part shown is read.
 */
@SuppressLint("ViewConstructor")
class CropView(context: Context, private val picture: Picture, private val listener: Listener) :
    SurfaceView(context),
    SurfaceHolder.Callback {
    enum class Light { SDR, PQ, HLG }

    /** `ratio`: width for a height of 1. `rows`: height in pixels. */
    class Picture(val ratio: Float, val rows: Int, val light: Light)

    /** Called on the main thread. */
    interface Listener {
        fun onInput(surface: Surface)

        /** The player must let go of it before this returns. */
        fun onInputLost(surface: Surface)

        /** Nothing to cut, or this chip cannot do it. */
        fun onUseless()
    }

    private var painter: Painter? = null

    init {
        setZOrderMediaOverlay(true) // over the usual surface, under the interface
        holder.addCallback(this)
    }

    override fun surfaceCreated(holder: SurfaceHolder) {}

    override fun surfaceChanged(holder: SurfaceHolder, format: Int, width: Int, height: Int) {
        val known = painter
        if (known == null) painter = Painter(holder.surface, width, height) else known.resize(width, height)
    }

    override fun surfaceDestroyed(holder: SurfaceHolder) {
        painter?.release()
        painter = null
    }

    private inner class Painter(private val screen: Surface, private var width: Int, private var height: Int) {
        private val thread = HandlerThread("crop").apply { start() }
        private val gl = Handler(thread.looper)
        private val bars = Bars()
        private var bar = 0f
        private var useless = false
        private var frames = 0
        private var input: Surface? = null // main thread
        private var texture: SurfaceTexture? = null
        private var display: EGLDisplay = EGL14.EGL_NO_DISPLAY
        private var egl: EGLContext = EGL14.EGL_NO_CONTEXT
        private var window: EGLSurface = EGL14.EGL_NO_SURFACE
        private var show = 0
        private var measure = 0
        private val small = IntArray(1)
        private val pixels = ByteBuffer.allocateDirect(COLUMNS * picture.rows * 4)
        private val line = ByteArray(COLUMNS * 4)
        private val rows = IntArray(picture.rows)
        private val matrix = FloatArray(16)

        @Volatile private var released = false

        init {
            gl.post {
                try {
                    open()
                    val source = SurfaceTexture(textures()).also { texture = it }
                    source.setOnFrameAvailableListener({ draw() }, gl)
                    post {
                        if (!released) input = Surface(source).also(listener::onInput)
                    }
                } catch (e: IllegalStateException) {
                    Log.w("Poplaxy", "the graphics chip cannot cut the picture", e)
                    giveUp()
                }
            }
        }

        fun resize(width: Int, height: Int) = gl.post {
            this.width = width
            this.height = height
        }

        /** Waits: the system takes the surface back right after. */
        fun release() {
            released = true
            input?.let(listener::onInputLost)
            val done = CountDownLatch(1)
            gl.post {
                texture?.release()
                if (display != EGL14.EGL_NO_DISPLAY) {
                    EGL14.eglMakeCurrent(display, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_SURFACE, EGL14.EGL_NO_CONTEXT)
                    EGL14.eglDestroySurface(display, window)
                    EGL14.eglDestroyContext(display, egl)
                    EGL14.eglReleaseThread() // the display is shared with the interface: never terminated
                }
                done.countDown()
            }
            done.await()
            input?.release()
            thread.quitSafely()
        }

        private fun giveUp() {
            if (useless) return
            useless = true
            post { if (!released) listener.onUseless() }
        }

        private fun open() {
            display = EGL14.eglGetDisplay(EGL14.EGL_DEFAULT_DISPLAY)
            check(EGL14.eglInitialize(display, IntArray(1), 0, IntArray(1), 0)) { "no display" }
            val configs = arrayOfNulls<EGLConfig>(1)
            val wanted = intArrayOf(
                EGL14.EGL_RED_SIZE, 8, EGL14.EGL_GREEN_SIZE, 8, EGL14.EGL_BLUE_SIZE, 8,
                EGL14.EGL_RENDERABLE_TYPE, EGLExt.EGL_OPENGL_ES3_BIT_KHR, EGL14.EGL_NONE
            )
            val found = IntArray(1)
            check(EGL14.eglChooseConfig(display, wanted, 0, configs, 0, 1, found, 0) && found[0] > 0) { "no OpenGL ES 3" }
            val version = intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 3, EGL14.EGL_NONE)
            egl = EGL14.eglCreateContext(display, configs[0], EGL14.EGL_NO_CONTEXT, version, 0)
            window = EGL14.eglCreateWindowSurface(display, configs[0], screen, intArrayOf(EGL14.EGL_NONE), 0)
            check(EGL14.eglMakeCurrent(display, window, window, egl)) { "no surface" }
            show = program(picture.light != Light.SDR)
            measure = program(false)
        }

        /** Returns the texture that receives the video. */
        private fun textures(): Int {
            val (video, colors, target) = IntArray(3).also { GLES30.glGenTextures(3, it, 0) }
            if (picture.light != Light.SDR) {
                GLES30.glActiveTexture(GLES30.GL_TEXTURE1)
                GLES30.glBindTexture(GLES30.GL_TEXTURE_3D, colors)
                GLES30.glTexImage3D(
                    GLES30.GL_TEXTURE_3D, 0, GLES30.GL_RGB10_A2, ToneMap.SIZE, ToneMap.SIZE, ToneMap.SIZE, 0,
                    GLES30.GL_RGBA, GLES30.GL_UNSIGNED_INT_2_10_10_10_REV, ToneMap.table(picture.light == Light.HLG)
                )
                smooth(GLES30.GL_TEXTURE_3D)
            }
            GLES30.glActiveTexture(GLES30.GL_TEXTURE0)
            GLES30.glBindTexture(GLES30.GL_TEXTURE_2D, target)
            GLES30.glTexStorage2D(GLES30.GL_TEXTURE_2D, 1, GLES30.GL_RGBA8, COLUMNS, picture.rows)
            GLES30.glGenFramebuffers(1, small, 0)
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, small[0])
            GLES30.glFramebufferTexture2D(GLES30.GL_FRAMEBUFFER, GLES30.GL_COLOR_ATTACHMENT0, GLES30.GL_TEXTURE_2D, target, 0)
            GLES30.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, video)
            smooth(GLES11Ext.GL_TEXTURE_EXTERNAL_OES)
            check(GLES30.glGetError() == GLES30.GL_NO_ERROR) { "no textures" }
            return video
        }

        private fun smooth(target: Int) {
            for (filter in listOf(GLES30.GL_TEXTURE_MIN_FILTER, GLES30.GL_TEXTURE_MAG_FILTER)) {
                GLES30.glTexParameteri(target, filter, GLES30.GL_LINEAR)
            }
            for (side in listOf(GLES30.GL_TEXTURE_WRAP_S, GLES30.GL_TEXTURE_WRAP_T, GLES30.GL_TEXTURE_WRAP_R)) {
                if (side == GLES30.GL_TEXTURE_WRAP_R && target != GLES30.GL_TEXTURE_3D) continue
                GLES30.glTexParameteri(target, side, GLES30.GL_CLAMP_TO_EDGE)
            }
        }

        private fun draw() {
            val texture = texture ?: return
            if (released) return
            texture.updateTexImage()
            texture.getTransformMatrix(matrix)
            if (frames++ % MEASURE_EVERY == 0) bar = bars.next(brightness())
            val (across, down) = visible(picture.ratio, width.toFloat() / height, bar)
            if (bars.none && across > WHOLE && down > WHOLE) giveUp()
            paint(show, 0, width, height, across, down)
            EGLExt.eglPresentationTimeANDROID(display, window, texture.timestamp) // when the player wants it on screen
            EGL14.eglSwapBuffers(display, window)
        }

        private fun paint(program: Int, target: Int, width: Int, height: Int, across: Float, down: Float) {
            GLES30.glBindFramebuffer(GLES30.GL_FRAMEBUFFER, target)
            GLES30.glViewport(0, 0, width, height)
            GLES30.glUseProgram(program)
            GLES30.glUniformMatrix4fv(GLES30.glGetUniformLocation(program, "place"), 1, false, matrix, 0)
            GLES30.glUniform2f(GLES30.glGetUniformLocation(program, "part"), across, down)
            GLES30.glDrawArrays(GLES30.GL_TRIANGLES, 0, 3)
        }

        /** Brightest point of each row, on a few columns. */
        private fun brightness(): IntArray {
            paint(measure, small[0], COLUMNS, picture.rows, 1f, 1f)
            pixels.rewind()
            GLES30.glReadPixels(0, 0, COLUMNS, picture.rows, GLES30.GL_RGBA, GLES30.GL_UNSIGNED_BYTE, pixels)
            for (y in rows.indices) {
                pixels.get(line)
                var most = 0
                for (i in line.indices) if (i % 4 != 3) most = maxOf(most, line[i].toInt() and 0xff)
                rows[y] = most
            }
            return rows
        }

        private fun program(hdr: Boolean): Int {
            val program = GLES30.glCreateProgram()
            val fragment = if (hdr) FRAGMENT.replace("color = seen", COLORS) else FRAGMENT
            for ((type, source) in listOf(GLES30.GL_VERTEX_SHADER to VERTEX, GLES30.GL_FRAGMENT_SHADER to fragment)) {
                val shader = GLES30.glCreateShader(type)
                GLES30.glShaderSource(shader, source)
                GLES30.glCompileShader(shader)
                GLES30.glAttachShader(program, shader)
                GLES30.glDeleteShader(shader)
            }
            GLES30.glLinkProgram(program)
            val linked = IntArray(1)
            GLES30.glGetProgramiv(program, GLES30.GL_LINK_STATUS, linked, 0)
            check(linked[0] != 0) { GLES30.glGetProgramInfoLog(program) }
            GLES30.glUseProgram(program)
            if (hdr) GLES30.glUniform1i(GLES30.glGetUniformLocation(program, "colors"), 1)
            return program
        }
    }

    private companion object {
        const val MEASURE_EVERY = 24 // frames: about a second
        const val COLUMNS = 32 // looked at to find the black bars
        const val WHOLE = 0.99f // share shown, from which nothing is really cut

        // A single triangle, larger than the screen: no line in the middle, and no list of points to send.
        const val VERTEX = """#version 300 es
            uniform mat4 place;
            uniform vec2 part;
            out vec2 at;
            void main() {
                vec2 corner = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
                gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
                at = (place * vec4((corner - 0.5) * part + 0.5, 0.0, 1.0)).xy;
            }"""

        const val FRAGMENT = """#version 300 es
            #extension GL_OES_EGL_image_external_essl3 : require
            precision mediump float;
            uniform samplerExternalOES video;
            uniform mediump sampler3D colors;
            in highp vec2 at;
            out vec4 color;
            void main() {
                vec4 seen = texture(video, at);
                color = seen;
            }"""

        // Aims at the middle of the first and of the last color of the table.
        const val COLORS = "color = texture(colors, seen.rgb * ${(ToneMap.SIZE - 1f) / ToneMap.SIZE} + ${0.5f / ToneMap.SIZE})"
    }
}
