//! Minimal wrapper around libmpv: commands, observed properties and rendering in an OpenGL context.
//! The only file allowed to use `unsafe`: each block says why it is right.

#![warn(clippy::undocumented_unsafe_blocks)]

use gtk::{gdk, prelude::*};
use libmpv2_sys::*;
use serde_json::{Value, json};
use std::ffi::{CStr, CString, c_char, c_int, c_void};
use std::ptr::{null, null_mut};

#[link(name = "EGL")]
unsafe extern "C" {
    fn eglGetProcAddress(name: *const c_char) -> *mut c_void;
}

const OBSERVED: [(&str, mpv_format); 11] = [
    ("time-pos", mpv_format_MPV_FORMAT_DOUBLE),
    ("duration", mpv_format_MPV_FORMAT_DOUBLE),
    ("demuxer-cache-time", mpv_format_MPV_FORMAT_DOUBLE),
    ("pause", mpv_format_MPV_FORMAT_FLAG),
    ("paused-for-cache", mpv_format_MPV_FORMAT_FLAG),
    ("seeking", mpv_format_MPV_FORMAT_FLAG),
    ("eof-reached", mpv_format_MPV_FORMAT_FLAG),
    // As text, mpv gives these lists in JSON.
    ("track-list", mpv_format_MPV_FORMAT_STRING),
    ("chapter-list", mpv_format_MPV_FORMAT_STRING),
    ("metadata", mpv_format_MPV_FORMAT_STRING),
    ("af-metadata/levels", mpv_format_MPV_FORMAT_STRING), // LEVELS in player.rs
];

/// Called by mpv from its own threads: it must not use mpv, only wake the one that does.
type Callback = extern "C" fn(*mut c_void);

/// What mpv tells, copied out of its memory.
enum Event {
    Restarted,
    Failed(String),
    Property(&'static str, Value),
    Other,
}

fn c(s: &str) -> CString {
    CString::new(s.replace('\0', "")).unwrap()
}

/// `data` has to be of the type that render.h gives for `type_`.
fn param<T>(type_: mpv_render_param_type, data: *mut T) -> mpv_render_param {
    mpv_render_param { type_, data: data.cast() }
}

pub struct Mpv {
    /// Never destroyed: valid until the app closes.
    handle: *mut mpv_handle,
    /// Valid, or null while there is no window to draw in.
    render: *mut mpv_render_context,
}

impl Mpv {
    /// `wakeup` is called as soon as events are waiting.
    pub fn new(wakeup: Callback) -> Self {
        // mpv refuses to start if numbers are written with a comma.
        // SAFETY: the text is a constant, and this runs once, at startup: nothing else in the app changes the locale.
        unsafe { libc::setlocale(libc::LC_NUMERIC, c"C".as_ptr()) };
        // SAFETY: takes nothing; the result is checked right below.
        let handle = unsafe { mpv_create() };
        assert!(!handle.is_null(), "libmpv does not start");
        let mpv = Mpv {
            handle,
            render: null_mut(),
        };
        for (name, value) in [
            ("vo", "libmpv"),
            ("hwdec", "auto-safe"),
            ("idle", "yes"),
            ("keep-open", "yes"),
            ("osd-level", "0"),
            ("sub-auto", "no"),
            ("config", "no"),
            ("ytdl", "no"),
            ("terminal", if cfg!(debug_assertions) { "yes" } else { "no" }),
        ] {
            mpv.option(name, value);
        }
        // Diagnostics: flatpak run --env=POPLAXY_LOG=/tmp/mpv.log --filesystem=/tmp ch.jrmy.poplaxy
        if let Ok(file) = std::env::var("POPLAXY_LOG") {
            mpv.option("log-file", &file);
        }
        // SAFETY: the handle is valid, and is only initialized here.
        let started = unsafe { mpv_initialize(handle) };
        assert!(started >= 0, "libmpv does not initialize");
        for (i, (name, format)) in OBSERVED.iter().enumerate() {
            // SAFETY: the handle is valid, and mpv copies the name.
            unsafe { mpv_observe_property(handle, i as u64, c(name).as_ptr(), *format) };
        }
        // SAFETY: the handle is valid, and the callback is a function, which never goes away.
        unsafe { mpv_set_wakeup_callback(handle, Some(wakeup), null_mut()) };
        mpv
    }

    fn option(&self, name: &str, value: &str) {
        // SAFETY: the handle is valid, and mpv copies both texts.
        unsafe { mpv_set_option_string(self.handle, c(name).as_ptr(), c(value).as_ptr()) };
    }

    // Never the version that waits for mpv: this thread also draws, and each would wait for the other (render.h, "Threading").
    pub fn command(&self, args: &[&str]) -> bool {
        let owned: Vec<CString> = args.iter().map(|a| c(a)).collect();
        let mut pointers: Vec<*const c_char> = owned.iter().map(|a| a.as_ptr()).collect();
        pointers.push(null());
        // SAFETY: the handle is valid; the list ends with a null, and mpv copies it before it returns.
        unsafe { mpv_command_async(self.handle, 0, pointers.as_mut_ptr()) >= 0 }
    }

    pub fn set(&self, name: &str, value: &str) {
        self.command(&["set", name, value]);
    }

    /// To be called with the OpenGL context current, like all that draws below. `update` is called when there is something to draw.
    pub fn attach_gl(&mut self, display: &gdk::Display, update: Callback) {
        extern "C" fn proc_address(_: *mut c_void, name: *const c_char) -> *mut c_void {
            // SAFETY: mpv, the only caller, gives a text that ends with a zero.
            unsafe { eglGetProcAddress(name) }
        }
        let mut init = mpv_opengl_init_params {
            get_proc_address: Some(proc_address),
            get_proc_address_ctx: null_mut(),
        };
        let mut params = vec![
            param(mpv_render_param_type_MPV_RENDER_PARAM_API_TYPE, c"opengl".as_ptr().cast_mut()),
            param(mpv_render_param_type_MPV_RENDER_PARAM_OPENGL_INIT_PARAMS, &raw mut init),
        ];
        // Gives mpv access to hardware decoding on Wayland.
        if display.type_().name() == "GdkWaylandDisplay" {
            // SAFETY: its type was just checked, and GTK keeps the display open until the app closes.
            let wayland = unsafe { gdk4_wayland_sys::gdk_wayland_display_get_wl_display(display.as_ptr().cast()) };
            params.push(param(mpv_render_param_type_MPV_RENDER_PARAM_WL_DISPLAY, wayland));
        }
        params.push(param(mpv_render_param_type_MPV_RENDER_PARAM_INVALID, null_mut::<c_void>()));
        // SAFETY: the handle is valid; the list ends with INVALID, and what it points to outlives the call.
        let code = unsafe { mpv_render_context_create(&mut self.render, self.handle, params.as_mut_ptr()) };
        if code < 0 {
            eprintln!("video rendering unavailable: {}", error(code));
            return;
        }
        // SAFETY: the context was just created, and the callback is a function, which never goes away.
        unsafe { mpv_render_context_set_update_callback(self.render, Some(update), null_mut()) };
    }

    pub fn detach_gl(&mut self) {
        if !self.render.is_null() {
            // SAFETY: not null, so valid, and forgotten right after.
            unsafe { mpv_render_context_free(self.render) };
            self.render = null_mut();
        }
    }

    pub fn has_frame(&self) -> bool {
        if self.render.is_null() {
            return false;
        }
        // SAFETY: not null, so valid.
        let flags = unsafe { mpv_render_context_update(self.render) };
        flags & mpv_render_update_flag_MPV_RENDER_UPDATE_FRAME as u64 != 0
    }

    /// Draws the current frame into the framebuffer that is bound.
    pub fn draw(&self, width: i32, height: i32) {
        if self.render.is_null() {
            return;
        }
        let mut fbo = mpv_opengl_fbo {
            fbo: current_framebuffer(),
            w: width,
            h: height,
            internal_format: 0,
        };
        let mut flip: c_int = 1;
        let mut params = [
            param(mpv_render_param_type_MPV_RENDER_PARAM_OPENGL_FBO, &raw mut fbo),
            param(mpv_render_param_type_MPV_RENDER_PARAM_FLIP_Y, &raw mut flip),
            param(mpv_render_param_type_MPV_RENDER_PARAM_INVALID, null_mut::<c_void>()),
        ];
        // SAFETY: not null, so valid; the list ends with INVALID, and what it points to outlives the call.
        unsafe { mpv_render_context_render(self.render, params.as_mut_ptr()) };
    }

    /// Drains the event queue and turns it into pieces of state for the interface.
    pub fn poll(&self, mut emit: impl FnMut(Value)) {
        while let Some(event) = self.next_event() {
            match event {
                Event::Restarted => emit(json!({ "buffering": false })),
                Event::Failed(why) => {
                    eprintln!("playback: {why}");
                    emit(json!({ "error": "the source does not answer, try another one" }));
                }
                Event::Property(name, value) => {
                    if let Some(patch) = translate(name, value) {
                        emit(patch);
                    }
                }
                Event::Other => {}
            }
        }
    }

    fn next_event(&self) -> Option<Event> {
        // SAFETY: the handle is valid, and only this thread waits for its events. What mpv returns is never null and holds until
        // the next call: all of it is copied here. `data` is of the type client.h gives for each event, then for each format.
        #[allow(non_upper_case_globals)]
        unsafe {
            let event = &*mpv_wait_event(self.handle, 0.0);
            Some(match event.event_id {
                mpv_event_id_MPV_EVENT_NONE => return None,
                mpv_event_id_MPV_EVENT_PLAYBACK_RESTART => Event::Restarted,
                mpv_event_id_MPV_EVENT_END_FILE => {
                    let end = &*(event.data as *const mpv_event_end_file);
                    if end.reason == mpv_end_file_reason_MPV_END_FILE_REASON_ERROR {
                        Event::Failed(error(end.error))
                    } else {
                        Event::Other
                    }
                }
                mpv_event_id_MPV_EVENT_PROPERTY_CHANGE => {
                    let property = &*(event.data as *const mpv_event_property);
                    let value = match property.format {
                        mpv_format_MPV_FORMAT_DOUBLE => json!(*(property.data as *const f64)),
                        mpv_format_MPV_FORMAT_FLAG => json!(*(property.data as *const c_int) != 0),
                        mpv_format_MPV_FORMAT_STRING => {
                            let text = CStr::from_ptr(*(property.data as *const *const c_char));
                            serde_json::from_slice(text.to_bytes()).unwrap_or(Value::Null)
                        }
                        _ => Value::Null, // it has no value for now
                    };
                    // The number it was observed with.
                    Event::Property(OBSERVED[event.reply_userdata as usize].0, value)
                }
                _ => Event::Other,
            })
        }
    }
}

/// Framebuffer in which GTK expects the frame.
fn current_framebuffer() -> i32 {
    const GL_DRAW_FRAMEBUFFER_BINDING: u32 = 0x8CA6;
    type GetInteger = unsafe extern "C" fn(u32, *mut c_int);
    let mut framebuffer = 0;
    // SAFETY: this is the signature of glGetIntegerv, a missing one is `None`, and this value is a single number.
    unsafe {
        let get_integer: Option<GetInteger> = std::mem::transmute(eglGetProcAddress(c"glGetIntegerv".as_ptr()));
        if let Some(get_integer) = get_integer {
            get_integer(GL_DRAW_FRAMEBUFFER_BINDING, &mut framebuffer);
        }
    }
    framebuffer
}

fn error(code: c_int) -> String {
    // SAFETY: mpv has a constant text for any number, even an unknown one.
    unsafe { CStr::from_ptr(mpv_error_string(code)) }.to_string_lossy().into_owned()
}

fn translate(name: &str, value: Value) -> Option<Value> {
    Some(match name {
        "time-pos" => json!({ "pos": value.as_f64()? }),
        "duration" => json!({ "dur": value.as_f64().unwrap_or(0.0) }),
        "demuxer-cache-time" => json!({ "loaded": value.as_f64()? }),
        "pause" => json!({ "paused": value }),
        "paused-for-cache" | "seeking" => json!({ "buffering": value.as_bool()? }),
        "eof-reached" => json!({ "ended": value == true }),
        // shortcut: not the tags of Ogg streams, read them when such a radio matters
        "metadata" => json!({ "song": value["icy-title"].as_str().unwrap_or_default() }),
        // Silence is "-inf".
        "af-metadata/levels" => json!({ "level": value["lavfi.astats.Overall.RMS_level"].as_str()?.parse::<f64>().ok()?.max(-90.0) }),
        "chapter-list" => json!({ "chapters": value.as_array().into_iter().flatten().map(|c| json!({
            // What mpv calls a chapter without a title.
            "title": c["title"].as_str().filter(|t| *t != "(unnamed)").unwrap_or_default(), "time": c["time"],
        })).collect::<Vec<_>>() }),
        "track-list" => json!({ "tracks": value.as_array().into_iter().flatten().filter(|t| t["type"] != "video").map(|t| json!({
            "id": t["id"], "type": t["type"], "lang": t["lang"].as_str().unwrap_or_default(), "title": t["title"].as_str().unwrap_or_default(),
            "selected": t["selected"], "forced": t["forced"] == true, "codec": t["codec"].as_str().unwrap_or_default(), "external": t["external-filename"].as_str().unwrap_or_default(),
        })).collect::<Vec<_>>() }),
        _ => return None,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn translates_the_properties() {
        assert_eq!(translate("time-pos", json!(1.5)), Some(json!({ "pos": 1.5 })));
        assert_eq!(translate("time-pos", Value::Null), None);
        assert_eq!(translate("demuxer-cache-time", json!(9.5)), Some(json!({ "loaded": 9.5 })));
        assert_eq!(translate("eof-reached", Value::Null), Some(json!({ "ended": false })));
        let radio = json!({ "icy-name": "Radio", "icy-title": "Artist - Song" });
        assert_eq!(translate("metadata", radio), Some(json!({ "song": "Artist - Song" })));
        assert_eq!(translate("metadata", Value::Null), Some(json!({ "song": "" })));
        let level = |text: &str| translate("af-metadata/levels", json!({ "lavfi.astats.Overall.RMS_level": text }));
        assert_eq!(level("-17.5"), Some(json!({ "level": -17.5 })));
        assert_eq!(level("-inf"), Some(json!({ "level": -90.0 })));
        assert_eq!(translate("af-metadata/levels", Value::Null), None);
        let chapters = json!([{ "title": "(unnamed)", "time": 0.0 }, { "title": "Intro", "time": 5.0 }]);
        assert_eq!(
            translate("chapter-list", chapters),
            Some(json!({ "chapters": [{ "title": "", "time": 0.0 }, { "title": "Intro", "time": 5.0 }] }))
        );
        let tracks = json!([{ "id": 1, "type": "video" }, { "id": 2, "type": "sub", "lang": "fre", "codec": "ass", "selected": true }]);
        assert_eq!(
            translate("track-list", tracks),
            Some(
                json!({ "tracks": [{ "id": 2, "type": "sub", "lang": "fre", "title": "", "selected": true, "forced": false, "codec": "ass", "external": "" }] })
            )
        );
    }
}
