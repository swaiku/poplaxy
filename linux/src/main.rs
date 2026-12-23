//! Linux shell: the web interface in WebKitGTK, laid over the video mpv draws in the same window.

mod mpv;

use gtk::{gdk, gio, glib, prelude::*};
use mpv::Mpv;
use serde_json::Value;
use std::cell::{Cell, RefCell};
use std::ffi::c_void;
use std::path::{Component, Path, PathBuf};
use std::time::{Duration, Instant};
use webkit::prelude::*;

const APP_ID: &str = "app.poplaxy.Poplaxy";

/// Offers the page the same contract as the Android bridge.
const BRIDGE: &str = "
const post = (...message) => webkit.messageHandlers.poplaxy.postMessage(JSON.stringify(message));
window.linux = {
  player: (command, value) => post('player', command, value),
  window: (action) => post('window', action),
  trailer: (id) => post('trailer', id),
  open: (url) => post('open', url),
};";

struct App {
    mpv: Mpv,
    controls: [gtk::WindowControls; 2],
    area: gtk::GLArea,
    view: webkit::WebView,
}

const POSITION_EVERY: Duration = Duration::from_millis(250);

thread_local! {
    static APP: RefCell<Option<App>> = const { RefCell::new(None) };
    static LAST_POSITION: Cell<Option<Instant>> = const { Cell::new(None) };
}

// mpv notifies from its own threads: the work always goes back through GTK's loop.
unsafe extern "C" fn on_events(_: *mut c_void) {
    glib::idle_add_once(|| {
        APP.with_borrow(|app| {
            let Some(app) = app else { return };
            app.mpv.poll(|patch| {
                if patch.get("pos").is_some() {
                    // mpv gives the position on every frame, the interface only needs 4 per second.
                    if LAST_POSITION.get().is_some_and(|t| t.elapsed() < POSITION_EVERY) {
                        return;
                    }
                    LAST_POSITION.set(Some(Instant::now()));
                }
                app.view.evaluate_javascript(&format!("window.__player?.({patch})"), None, None, gio::Cancellable::NONE, |_| {});
            });
        })
    });
}

unsafe extern "C" fn on_frame(_: *mut c_void) {
    glib::idle_add_full(glib::Priority::HIGH, || {
        APP.with_borrow(|app| {
            if let Some(app) = app
                && app.mpv.has_frame()
            {
                app.area.queue_render();
            }
        });
        glib::ControlFlow::Break
    });
}

fn is_http(url: &str) -> bool {
    url.starts_with("https://") || url.starts_with("http://")
}

/// Comes from addons: nothing but an id may end up in the address that gets opened.
fn is_youtube_id(id: &str) -> bool {
    id.len() == 11 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

fn player_command(mpv: &Mpv, command: &str, value: &Value) {
    let number = || value.as_f64().unwrap_or(0.0).to_string();
    let track = || value.as_i64().map_or("no".to_owned(), |id| id.to_string());
    match command {
        "load" => {
            // The addresses come from addons: never a local file nor an internal mpv protocol.
            let Some(url) = value["url"].as_str().filter(|u| is_http(u)) else { return };
            LAST_POSITION.set(None);
            mpv.set("http-header-fields", "");
            for (name, content) in value["headers"].as_object().into_iter().flatten() {
                if let Some(content) = content.as_str() {
                    mpv.command(&["change-list", "http-header-fields", "append", &format!("{name}: {content}")]);
                }
            }
            mpv.set("volume", &value["volume"].as_f64().unwrap_or(100.0).to_string());
            mpv.set("sid", "no"); // the interface chooses once it knows the tracks
            mpv.set("aid", "auto");
            mpv.set("pause", "no");
            mpv.set("sub-delay", "0");
            image_format(mpv, "fit");
            mpv.command(&["loadfile", url, "replace", "-1", &format!("start={}", value["start"].as_f64().unwrap_or(0.0))]);
        }
        "stop" => _ = mpv.command(&["stop"]),
        "pause" => mpv.set("pause", if value == true { "yes" } else { "no" }),
        "seek" => _ = mpv.command(&["seek", &number(), "absolute"]),
        "sub" => mpv.set("sid", &track()),
        "audio" => mpv.set("aid", &track()),
        "lift" => mpv.set("sub-pos", if value == true { "82" } else { "100" }),
        "substyle" => subtitle_style(mpv, value),
        "subdelay" => mpv.set("sub-delay", &number()),
        "surround" => mpv.set("audio-channels", if value == false { "stereo" } else { "auto-safe" }),
        "hwdec" => mpv.set("hwdec", if value == false { "no" } else { "auto-safe" }),
        "aspect" => image_format(mpv, value.as_str().unwrap_or("fit")),
        "volume" => mpv.set("volume", &number()),
        "addsub" => {
            if let Some(url) = value["url"].as_str().filter(|u| is_http(u)) {
                mpv.command(&["sub-add", url, "select", "", value["lang"].as_str().unwrap_or_default()]);
            }
        }
        _ => {}
    }
}

fn subtitle_style(mpv: &Mpv, style: &Value) {
    let number = |key: &str| style[key].as_f64().unwrap_or(0.0);
    let color = |key: &str| style[key].as_str().unwrap_or("#000000");
    let edge = style["edge"].as_str().unwrap_or_default();
    // mpv has a single color for the box and the shadow: with a box, the shadow is left out.
    let boxed = number("opacity") > 0.0;
    let behind = if boxed {
        format!("#{:02X}{}", (number("opacity") * 2.55).round() as u8, color("background").trim_start_matches('#'))
    } else {
        color("edgeColor").to_owned()
    };
    let shadow = if boxed { "4" } else if edge == "shadow" { "2" } else { "0" }; // the margin of the box
    for (name, value) in [
        ("sub-scale", number("size").to_string()),
        // In 720ths of the height. Unlike sub-pos, it leaves the signs of ASS subtitles where they are.
        ("sub-margin-y", (number("position") * 7.2).round().to_string()),
        ("sub-color", color("color").to_owned()),
        ("sub-outline-color", color("edgeColor").to_owned()),
        ("sub-outline-size", if edge == "outline" { "1.65" } else { "0" }.to_owned()),
        ("sub-border-style", if boxed { "background-box" } else { "outline-and-shadow" }.to_owned()),
        ("sub-back-color", behind),
        ("sub-shadow-offset", shadow.to_owned()),
        ("sub-bold", if style["bold"] == true { "yes" } else { "no" }.to_owned()),
        ("sub-ass-override", if style["original"] == false { "force" } else { "scale" }.to_owned()),
    ] {
        mpv.set(name, &value);
    }
}

fn image_format(mpv: &Mpv, format: &str) {
    let ratio = matches!(format, "16:9" | "4:3" | "2.39:1").then_some(format);
    mpv.set("video-aspect-override", ratio.unwrap_or("no"));
    mpv.set("panscan", if format == "fill" { "1" } else { "0" });
    mpv.set("keepaspect", if format == "stretch" { "no" } else { "yes" });
}

fn window_action(window: &gtk::ApplicationWindow, action: &str) {
    match action {
        "fullscreen" => window.set_fullscreened(!window.is_fullscreen()),
        // Follows the choice made in the desktop settings, like any title bar.
        "titlebar" => match window.settings().gtk_titlebar_double_click().as_deref() {
            Some("minimize") => window.minimize(),
            Some("none" | "menu" | "lower") => {}
            _ => window.set_maximized(!window.is_maximized()),
        },
        "idle" | "awake" => APP.with_borrow(|app| {
            for side in app.iter().flat_map(|a| &a.controls) {
                side.set_opacity(if action == "awake" { 1.0 } else { 0.0 });
            }
        }),
        "drag" => {
            let toplevel = window.surface().and_downcast::<gdk::Toplevel>();
            let pointer = gtk::prelude::WidgetExt::display(window).default_seat().and_then(|s| s.pointer());
            if let (Some(toplevel), Some(pointer)) = (toplevel, pointer) {
                let (x, y) = toplevel.device_position(&pointer).map_or((0.0, 0.0), |(x, y, _)| (x, y));
                toplevel.begin_move(&pointer, gdk::BUTTON_PRIMARY as i32, x, y, gdk::CURRENT_TIME);
            }
        }
        _ => {}
    }
}

/// File of the interface asked for by `app://poplaxy/…`, without ever leaving the folder.
fn asset(root: &Path, path: &str) -> Option<(Vec<u8>, &'static str)> {
    let relative = Path::new(path.trim_start_matches('/'));
    if !relative.components().all(|c| matches!(c, Component::Normal(_))) {
        return None;
    }
    let mime = match relative.extension()?.to_str()? {
        "html" => "text/html",
        "js" => "text/javascript",
        "css" => "text/css",
        "json" => "application/json",
        "jpg" => "image/jpeg",
        "svg" => "image/svg+xml",
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        _ => "application/octet-stream",
    };
    Some((std::fs::read(root.join(relative)).ok()?, mime))
}

fn web_view(window: &gtk::ApplicationWindow) -> webkit::WebView {
    let root = PathBuf::from(std::env::var("POPLAXY_DIST").unwrap_or("/app/share/poplaxy".into()));
    let context = webkit::WebContext::new();
    context.register_uri_scheme("app", move |request| {
        match asset(&root, &request.path().unwrap_or_default()) {
            Some((data, mime)) => {
                let length = data.len() as i64;
                request.finish(&gio::MemoryInputStream::from_bytes(&glib::Bytes::from_owned(data)), length, Some(mime));
            }
            None => request.finish_error(&mut glib::Error::new(gio::IOErrorEnum::NotFound, "not found")),
        }
    });
    if let Some(security) = context.security_manager() {
        security.register_uri_scheme_as_secure("app");
        security.register_uri_scheme_as_cors_enabled("app");
    }

    let content = webkit::UserContentManager::new();
    content.add_script(&webkit::UserScript::new(BRIDGE, webkit::UserContentInjectedFrames::TopFrame, webkit::UserScriptInjectionTime::Start, &[], &[]));
    content.register_script_message_handler("poplaxy", None);
    content.connect_script_message_received(
        Some("poplaxy"),
        glib::clone!(
            #[weak]
            window,
            move |_, message| {
                let Ok(Value::Array(message)) = serde_json::from_str(&message.to_str()) else { return };
                let text = |i: usize| message.get(i).and_then(Value::as_str).unwrap_or_default();
                match text(0) {
                    "player" => APP.with_borrow(|app| {
                        let Some(app) = app else { return };
                        player_command(&app.mpv, text(1), message.get(2).unwrap_or(&Value::Null));
                    }),
                    "window" => window_action(&window, text(1)),
                    "trailer" if is_youtube_id(text(1)) => {
                        let url = format!("https://www.youtube.com/watch?v={}", text(1));
                        gtk::UriLauncher::new(&url).launch(Some(&window), gio::Cancellable::NONE, |_| {});
                    }
                    // Settings page of an addon, in the browser.
                    "open" if text(1).starts_with("https://") => {
                        gtk::UriLauncher::new(text(1)).launch(Some(&window), gio::Cancellable::NONE, |_| {});
                    }
                    _ => {}
                }
            }
        ),
    );

    let data = glib::user_data_dir().join("poplaxy");
    let cache = glib::user_cache_dir().join("poplaxy");
    let session = webkit::NetworkSession::new(data.to_str(), cache.to_str());
    let settings = webkit::Settings::builder()
        .hardware_acceleration_policy(webkit::HardwareAccelerationPolicy::Always)
        .enable_developer_extras(cfg!(debug_assertions))
        .enable_write_console_messages_to_stdout(cfg!(debug_assertions))
        .enable_back_forward_navigation_gestures(false)
        .build();
    // WebKitGTK 2.54 piles up the damaged areas while nothing is repainted: after 10 s without a key, the next one froze the page for 0.6 s.
    if let Some(features) = webkit::Settings::all_features() {
        for feature in (0..features.length()).filter_map(|i| features.get(i)) {
            if feature.identifier().as_deref() == Some("UseDamagingInformationForCompositing") {
                settings.set_feature_enabled(&feature, false);
            }
        }
    }
    // The sound of the opening comes before any click.
    let policies = webkit::WebsitePolicies::builder().autoplay(webkit::AutoplayPolicy::Allow).build();
    let view = webkit::WebView::builder()
        .web_context(&context)
        .network_session(&session)
        .user_content_manager(&content)
        .website_policies(&policies)
        .settings(&settings)
        .build();
    // Transparent wherever the page is, so over the video during playback.
    view.set_background_color(&gdk::RGBA::TRANSPARENT);
    if !cfg!(debug_assertions) {
        view.connect_context_menu(|_, _, _| true);
    }
    // The bridge is only offered to our page: no navigation elsewhere.
    view.connect_decide_policy(|_, decision, kind| {
        let ours = decision
            .downcast_ref::<webkit::NavigationPolicyDecision>()
            .and_then(|d| d.navigation_action()?.request()?.uri())
            .is_some_and(|uri| uri.starts_with("app://poplaxy/"));
        if kind != webkit::PolicyDecisionType::Response && !ours {
            decision.ignore();
            return true;
        }
        false
    });
    view
}

fn build(app: &gtk::Application, tv: bool) {
    const MARGIN: i32 = 12;
    let window = gtk::ApplicationWindow::builder().application(app).title("Poplaxy").default_width(1600).default_height(900).build();
    // An empty title bar: the page draws its own, and the window can still be resized from its edges.
    let bar = gtk::Box::default();
    bar.set_visible(false);
    window.set_titlebar(Some(&bar));

    let area = gtk::GLArea::builder().auto_render(false).hexpand(true).vexpand(true).build();
    area.connect_realize(|area| {
        area.make_current();
        if let Some(error) = area.error() {
            eprintln!("OpenGL unavailable: {error}");
            return;
        }
        let display = area.display();
        // Gives mpv access to hardware decoding on Wayland.
        let wayland = if display.type_().name() == "GdkWaylandDisplay" {
            unsafe { gdk4_wayland_sys::gdk_wayland_display_get_wl_display(display.as_ptr() as *mut _) as *mut c_void }
        } else {
            std::ptr::null_mut()
        };
        APP.with_borrow_mut(|app| {
            let app = app.as_mut().unwrap();
            app.mpv.attach_gl(wayland, on_frame);
        });
    });
    area.connect_unrealize(|area| {
        area.make_current();
        APP.with_borrow_mut(|app| {
            if let Some(app) = app {
                app.mpv.detach_gl();
            }
        });
    });
    area.connect_render(|area, _| {
        let scale = area.scale_factor();
        let (w, h) = (area.width() * scale, area.height() * scale);
        APP.with_borrow_mut(|app| {
            let Some(app) = app else { return };
            app.mpv.draw(mpv::current_framebuffer(), w, h);
        });
        glib::Propagation::Stop
    });
    area.connect_resize(|area, _, _| area.queue_render());

    let view = web_view(&window);
    let overlay = gtk::Overlay::builder().child(&area).build();
    overlay.add_overlay(&view);
    // The real GNOME buttons: they follow the user's settings (which ones, and on which side).
    let controls = [(gtk::PackType::Start, gtk::Align::Start), (gtk::PackType::End, gtk::Align::End)].map(|(side, align)| {
        let buttons = gtk::WindowControls::builder().side(side).halign(align).valign(gtk::Align::Start).margin_top(MARGIN).margin_start(MARGIN).margin_end(MARGIN).build();
        overlay.add_overlay(&buttons);
        window.bind_property("fullscreened", &buttons, "visible").invert_boolean().sync_create().build();
        buttons
    });
    // Buttons on the left: the page moves its back button over.
    let left = controls[0].clone();
    view.connect_load_changed(move |view, event| {
        if event == webkit::LoadEvent::Finished {
            let script = format!("document.documentElement.classList.toggle('controls-left', {})", !left.is_empty());
            view.evaluate_javascript(&script, None, None, gio::Cancellable::NONE, |_| {});
        }
    });
    overlay.set_overflow(gtk::Overflow::Hidden); // rounded corners like the other windows
    window.set_child(Some(&overlay));
    window.set_size_request(380, 360);

    // mpv refuses to start if numbers are written with a comma.
    unsafe { libc::setlocale(libc::LC_NUMERIC, c"C".as_ptr()) };
    APP.set(Some(App { mpv: Mpv::new(on_events), controls, area, view: view.clone() }));

    view.load_uri(if tv { "app://poplaxy/index.html?couch" } else { "app://poplaxy/index.html" });
    window.set_fullscreened(tv);
    window.present();
    view.grab_focus();
}

fn main() -> glib::ExitCode {
    let tv = std::env::args().any(|a| a == "--tv");
    let app = gtk::Application::builder().application_id(APP_ID).build();
    app.connect_activate(move |app| match app.active_window() {
        Some(window) => window.present(),
        None => build(app, tv),
    });
    app.run_with_args::<&str>(&[])
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn les_fichiers_restent_dans_le_dossier() {
        let root = std::env::temp_dir().join("poplaxy-test");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(root.join("a.js"), "1").unwrap();
        assert_eq!(asset(&root, "/a.js").unwrap().1, "text/javascript");
        // WebKit refuses an image without its type.
        std::fs::write(root.join("a.svg"), "<svg/>").unwrap();
        assert_eq!(asset(&root, "/a.svg").unwrap().1, "image/svg+xml");
        assert!(asset(&root, "/../poplaxy-test/a.js").is_none());
        assert!(asset(&root, "//etc/passwd.js").is_none());
        assert!(!is_http("file:///etc/passwd"));
        assert!(is_youtube_id("U2Qp5pL3ovA") && !is_youtube_id("a&b=/../cde"));
    }
}
