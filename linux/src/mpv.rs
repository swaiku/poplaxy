//! Minimal wrapper around libmpv: commands, observed properties and rendering in an OpenGL context.

use libmpv2_sys::*;
use serde_json::{Value, json};
use std::ffi::{CStr, CString, c_char, c_int, c_void};
use std::ptr::{null, null_mut};

#[link(name = "EGL")]
unsafe extern "C" {
    pub fn eglGetProcAddress(name: *const c_char) -> *mut c_void;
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

fn c(s: &str) -> CString {
    CString::new(s.replace('\0', "")).unwrap()
}

pub struct Mpv {
    handle: *mut mpv_handle,
    render: *mut mpv_render_context,
}

impl Mpv {
    /// `wakeup` is called from an mpv thread as soon as events are waiting.
    pub fn new(wakeup: unsafe extern "C" fn(*mut c_void)) -> Self {
        unsafe {
            let handle = mpv_create();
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
                mpv_set_option_string(handle, c(name).as_ptr(), c(value).as_ptr());
            }
            // Diagnostics: flatpak run --env=POPLAXY_LOG=/tmp/mpv.log --filesystem=/tmp ch.jrmy.poplaxy
            if let Ok(file) = std::env::var("POPLAXY_LOG") {
                mpv_set_option_string(handle, c"log-file".as_ptr(), c(&file).as_ptr());
            }
            assert!(mpv_initialize(handle) >= 0, "libmpv does not initialize");
            for (i, (name, format)) in OBSERVED.iter().enumerate() {
                mpv_observe_property(handle, i as u64, c(name).as_ptr(), *format);
            }
            mpv_set_wakeup_callback(handle, Some(wakeup), null_mut());
            mpv
        }
    }

    pub fn command(&self, args: &[&str]) -> bool {
        let owned: Vec<CString> = args.iter().map(|a| c(a)).collect();
        let mut pointers: Vec<*const c_char> = owned.iter().map(|a| a.as_ptr()).collect();
        pointers.push(null());
        unsafe { mpv_command_async(self.handle, 0, pointers.as_mut_ptr()) >= 0 }
    }

    pub fn set(&self, name: &str, value: &str) {
        self.command(&["set", name, value]);
    }

    /// To be called with the OpenGL context current.
    pub fn attach_gl(&mut self, wl_display: *mut c_void, update: unsafe extern "C" fn(*mut c_void)) {
        unsafe extern "C" fn proc_address(_: *mut c_void, name: *const c_char) -> *mut c_void {
            unsafe { eglGetProcAddress(name) }
        }
        let mut init = mpv_opengl_init_params {
            get_proc_address: Some(proc_address),
            get_proc_address_ctx: null_mut(),
        };
        let mut params = vec![
            mpv_render_param {
                type_: mpv_render_param_type_MPV_RENDER_PARAM_API_TYPE,
                data: c"opengl".as_ptr() as *mut c_void,
            },
            mpv_render_param {
                type_: mpv_render_param_type_MPV_RENDER_PARAM_OPENGL_INIT_PARAMS,
                data: &raw mut init as *mut c_void,
            },
        ];
        if !wl_display.is_null() {
            params.push(mpv_render_param {
                type_: mpv_render_param_type_MPV_RENDER_PARAM_WL_DISPLAY,
                data: wl_display,
            });
        }
        params.push(mpv_render_param {
            type_: mpv_render_param_type_MPV_RENDER_PARAM_INVALID,
            data: null_mut(),
        });
        unsafe {
            let code = mpv_render_context_create(&mut self.render, self.handle, params.as_mut_ptr());
            if code < 0 {
                eprintln!("video rendering unavailable: {}", error(code));
                return;
            }
            mpv_render_context_set_update_callback(self.render, Some(update), null_mut());
        }
    }

    pub fn detach_gl(&mut self) {
        if !self.render.is_null() {
            unsafe { mpv_render_context_free(self.render) };
            self.render = null_mut();
        }
    }

    pub fn has_frame(&self) -> bool {
        !self.render.is_null()
            && unsafe { mpv_render_context_update(self.render) } & mpv_render_update_flag_MPV_RENDER_UPDATE_FRAME as u64 != 0
    }

    /// Draws the current frame into this framebuffer.
    pub fn draw(&self, framebuffer: i32, width: i32, height: i32) {
        if self.render.is_null() {
            return;
        }
        let mut fbo = mpv_opengl_fbo {
            fbo: framebuffer,
            w: width,
            h: height,
            internal_format: 0,
        };
        let mut flip: c_int = 1;
        let mut params = [
            mpv_render_param {
                type_: mpv_render_param_type_MPV_RENDER_PARAM_OPENGL_FBO,
                data: &raw mut fbo as *mut c_void,
            },
            mpv_render_param {
                type_: mpv_render_param_type_MPV_RENDER_PARAM_FLIP_Y,
                data: &raw mut flip as *mut c_void,
            },
            mpv_render_param {
                type_: mpv_render_param_type_MPV_RENDER_PARAM_INVALID,
                data: null_mut(),
            },
        ];
        unsafe { mpv_render_context_render(self.render, params.as_mut_ptr()) };
    }

    /// Drains the event queue and turns it into pieces of state for the interface.
    pub fn poll(&self, mut emit: impl FnMut(Value)) {
        loop {
            let event = unsafe { &*mpv_wait_event(self.handle, 0.0) };
            #[allow(non_upper_case_globals)]
            match event.event_id {
                mpv_event_id_MPV_EVENT_NONE => return,
                mpv_event_id_MPV_EVENT_PLAYBACK_RESTART => emit(json!({ "buffering": false })),
                mpv_event_id_MPV_EVENT_END_FILE => {
                    let end = unsafe { &*(event.data as *const mpv_event_end_file) };
                    if end.reason == mpv_end_file_reason_MPV_END_FILE_REASON_ERROR {
                        eprintln!("playback: {}", error(end.error));
                        emit(json!({ "error": "the source does not answer, try another one" }));
                    }
                }
                mpv_event_id_MPV_EVENT_PROPERTY_CHANGE => {
                    let property = unsafe { &*(event.data as *const mpv_event_property) };
                    let name = unsafe { CStr::from_ptr(property.name) }.to_str().unwrap_or_default();
                    if let Some(patch) = translate(name, unsafe { read(property) }) {
                        emit(patch);
                    }
                }
                _ => {}
            }
        }
    }
}

/// Framebuffer in which GTK expects the frame.
pub fn current_framebuffer() -> i32 {
    const GL_DRAW_FRAMEBUFFER_BINDING: u32 = 0x8CA6;
    let mut framebuffer = 0;
    unsafe {
        let get_integer: unsafe extern "C" fn(u32, *mut c_int) = std::mem::transmute(eglGetProcAddress(c"glGetIntegerv".as_ptr()));
        get_integer(GL_DRAW_FRAMEBUFFER_BINDING, &mut framebuffer);
    }
    framebuffer
}

fn error(code: c_int) -> String {
    unsafe { CStr::from_ptr(mpv_error_string(code)) }.to_string_lossy().into_owned()
}

unsafe fn read(p: &mpv_event_property) -> Value {
    if p.data.is_null() {
        return Value::Null;
    }
    #[allow(non_upper_case_globals)]
    unsafe {
        match p.format {
            mpv_format_MPV_FORMAT_DOUBLE => json!(*(p.data as *const f64)),
            mpv_format_MPV_FORMAT_FLAG => json!(*(p.data as *const c_int) != 0),
            mpv_format_MPV_FORMAT_STRING => {
                serde_json::from_slice(CStr::from_ptr(*(p.data as *const *const c_char)).to_bytes()).unwrap_or(Value::Null)
            }
            _ => Value::Null,
        }
    }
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
