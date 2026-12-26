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
import android.opengl.GLES20
import android.os.Handler
import android.os.HandlerThread
import android.util.Log
import android.view.Surface
import android.view.SurfaceHolder
import android.view.SurfaceView
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.CountDownLatch

/**
 * Cuts the picture with the graphics chip, for TVs whose video chip stretches it instead.
 * One rectangle per frame and nothing else, away from the interface: no copy, and only the part shown is read.
 * In OpenGL ES 2, the only one these chips know (Mali-470).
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

        // A single triangle, larger than the screen: no line in the middle.
        private val corners = ByteBuffer.allocateDirect(6 * Float.SIZE_BYTES).order(ByteOrder.nativeOrder()).asFloatBuffer().apply {
            put(floatArrayOf(0f, 0f, 2f, 0f, 0f, 2f)).rewind()
        }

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
                EGL14.EGL_RENDERABLE_TYPE, EGL14.EGL_OPENGL_ES2_BIT, EGL14.EGL_NONE
            )
            val found = IntArray(1)
            check(EGL14.eglChooseConfig(display, wanted, 0, configs, 0, 1, found, 0) && found[0] > 0) { "no OpenGL ES 2" }
            val version = intArrayOf(EGL14.EGL_CONTEXT_CLIENT_VERSION, 2, EGL14.EGL_NONE)
            egl = EGL14.eglCreateContext(display, configs[0], EGL14.EGL_NO_CONTEXT, version, 0)
            window = EGL14.eglCreateWindowSurface(display, configs[0], screen, intArrayOf(EGL14.EGL_NONE), 0)
            check(EGL14.eglMakeCurrent(display, window, window, egl)) { "no surface" }
            show = program(picture.light != Light.SDR)
            measure = program(false)
        }

        /** Returns the texture that receives the video. */
        private fun textures(): Int {
            val (video, colors, target) = IntArray(3).also { GLES20.glGenTextures(3, it, 0) }
            if (picture.light != Light.SDR) {
                GLES20.glActiveTexture(GLES20.GL_TEXTURE1)
                GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, colors)
                image(ToneMap.SIDE, ToneMap.SIDE, ToneMap.table(picture.light == Light.HLG))
                smooth(GLES20.GL_TEXTURE_2D)
            }
            GLES20.glActiveTexture(GLES20.GL_TEXTURE0)
            GLES20.glBindTexture(GLES20.GL_TEXTURE_2D, target)
            image(COLUMNS, picture.rows, null)
            smooth(GLES20.GL_TEXTURE_2D)
            GLES20.glGenFramebuffers(1, small, 0)
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, small[0])
            GLES20.glFramebufferTexture2D(GLES20.GL_FRAMEBUFFER, GLES20.GL_COLOR_ATTACHMENT0, GLES20.GL_TEXTURE_2D, target, 0)
            GLES20.glBindTexture(GLES11Ext.GL_TEXTURE_EXTERNAL_OES, video)
            smooth(GLES11Ext.GL_TEXTURE_EXTERNAL_OES)
            check(GLES20.glGetError() == GLES20.GL_NO_ERROR) { "no textures" }
            return video
        }

        private fun image(width: Int, height: Int, data: ByteBuffer?) =
            GLES20.glTexImage2D(GLES20.GL_TEXTURE_2D, 0, GLES20.GL_RGBA, width, height, 0, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, data)

        private fun smooth(target: Int) {
            for (filter in listOf(GLES20.GL_TEXTURE_MIN_FILTER, GLES20.GL_TEXTURE_MAG_FILTER)) {
                GLES20.glTexParameteri(target, filter, GLES20.GL_LINEAR)
            }
            for (side in listOf(GLES20.GL_TEXTURE_WRAP_S, GLES20.GL_TEXTURE_WRAP_T)) {
                GLES20.glTexParameteri(target, side, GLES20.GL_CLAMP_TO_EDGE)
            }
        }

        private fun draw() {
            val texture = texture ?: return
            if (released) return
            texture.updateTexImage()
            texture.getTransformMatrix(matrix)
            // Once cut, the picture keeps its size: a movie that changes format does not zoom in and out.
            if (bar == 0f && frames++ % MEASURE_EVERY == 0) {
                val found = bars.next(brightness())
                if (bars.seen >= Bars.ENOUGH) bar = found
            }
            val (across, down) = visible(picture.ratio, width.toFloat() / height, bar)
            if (bars.none && across > WHOLE && down > WHOLE) giveUp()
            paint(show, 0, width, height, across, down)
            EGLExt.eglPresentationTimeANDROID(display, window, texture.timestamp) // when the player wants it on screen
            EGL14.eglSwapBuffers(display, window)
        }

        private fun paint(program: Int, target: Int, width: Int, height: Int, across: Float, down: Float) {
            GLES20.glBindFramebuffer(GLES20.GL_FRAMEBUFFER, target)
            GLES20.glViewport(0, 0, width, height)
            GLES20.glUseProgram(program)
            GLES20.glUniformMatrix4fv(GLES20.glGetUniformLocation(program, "place"), 1, false, matrix, 0)
            GLES20.glUniform2f(GLES20.glGetUniformLocation(program, "part"), across, down)
            GLES20.glVertexAttribPointer(CORNER, 2, GLES20.GL_FLOAT, false, 0, corners)
            GLES20.glEnableVertexAttribArray(CORNER)
            GLES20.glDrawArrays(GLES20.GL_TRIANGLES, 0, 3)
        }

        /** Brightest point of each row, on a few columns. */
        private fun brightness(): IntArray {
            paint(measure, small[0], COLUMNS, picture.rows, 1f, 1f)
            pixels.rewind()
            GLES20.glReadPixels(0, 0, COLUMNS, picture.rows, GLES20.GL_RGBA, GLES20.GL_UNSIGNED_BYTE, pixels)
            for (y in rows.indices) {
                pixels.get(line)
                var most = 0
                for (i in line.indices) if (i % 4 != 3) most = maxOf(most, line[i].toInt() and 0xff)
                rows[y] = most
            }
            return rows
        }

        private fun program(hdr: Boolean): Int {
            val program = GLES20.glCreateProgram()
            val fragment = if (hdr) FRAGMENT.replace("gl_FragColor = seen;", COLORS) else FRAGMENT
            for ((type, source) in listOf(GLES20.GL_VERTEX_SHADER to VERTEX, GLES20.GL_FRAGMENT_SHADER to fragment)) {
                val shader = GLES20.glCreateShader(type)
                GLES20.glShaderSource(shader, source)
                GLES20.glCompileShader(shader)
                GLES20.glAttachShader(program, shader)
                GLES20.glDeleteShader(shader)
            }
            GLES20.glBindAttribLocation(program, CORNER, "corner")
            GLES20.glLinkProgram(program)
            val linked = IntArray(1)
            GLES20.glGetProgramiv(program, GLES20.GL_LINK_STATUS, linked, 0)
            check(linked[0] != 0) { GLES20.glGetProgramInfoLog(program) }
            GLES20.glUseProgram(program)
            if (hdr) GLES20.glUniform1i(GLES20.glGetUniformLocation(program, "colors"), 1)
            return program
        }
    }

    private companion object {
        const val MEASURE_EVERY = 24 // frames: about a second
        const val COLUMNS = 32 // looked at to find the black bars
        const val WHOLE = 0.99f // share shown, from which nothing is really cut

        const val CORNER = 0 // place of the attribute

        const val VERTEX = """
            attribute vec2 corner;
            uniform mat4 place;
            uniform vec2 part;
            varying vec2 at;
            void main() {
                gl_Position = vec4(corner * 2.0 - 1.0, 0.0, 1.0);
                at = (place * vec4((corner - 0.5) * part + 0.5, 0.0, 1.0)).xy;
            }"""

        const val FRAGMENT = """#extension GL_OES_EGL_image_external : require
            precision mediump float;
            uniform samplerExternalOES video;
            uniform sampler2D colors;
            varying vec2 at;
            void main() {
                vec4 seen = texture2D(video, at);
                gl_FragColor = seen;
            }"""

        // Between the two closest squares of ToneMap.table. These chips count on 16 bits: every number stays small,
        // and the half keeps a division that falls just short from giving the square before.
        const val COLORS = """
                vec3 color = seen.rgb * ${ToneMap.SIZE - 1}.0;
                float first = min(floor(color.b), ${ToneMap.SIZE - 2}.0);
                vec2 rows = floor((vec2(first, first + 1.0) + 0.5) / ${ToneMap.SQUARES}.0);
                vec2 columns = vec2(first, first + 1.0) - rows * ${ToneMap.SQUARES}.0;
                vec2 inside = (color.rg + 0.5) / ${ToneMap.SIDE}.0;
                gl_FragColor = mix(
                    texture2D(colors, vec2(columns.x, rows.x) / ${ToneMap.SQUARES}.0 + inside),
                    texture2D(colors, vec2(columns.y, rows.y) / ${ToneMap.SQUARES}.0 + inside),
                    color.b - first);"""
    }
}
