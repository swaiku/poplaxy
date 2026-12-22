//! Coque Linux : l'interface web dans WebKitGTK, posée sur la vidéo que mpv dessine dans la même fenêtre.

mod glass;
mod mpv;

use glass::{Glass, Panes};
use gtk::{gdk, gio, glib, prelude::*};
use mpv::Mpv;
use serde_json::Value;
use std::cell::{Cell, RefCell};
use std::ffi::c_void;
use std::path::{Component, Path, PathBuf};
use std::time::{Duration, Instant};
use webkit::prelude::*;

const APP_ID: &str = "app.seance.Seance";

/// Offre à la page le même contrat que le pont Android.
const BRIDGE: &str = "
const post = (...message) => webkit.messageHandlers.seance.postMessage(JSON.stringify(message));
window.linux = {
  player: (command, value) => post('player', command, value),
  window: (action) => post('window', action),
};";

struct App {
    mpv: Mpv,
    glass: Option<Glass>,
    panes: Panes,
    controls: [gtk::WindowControls; 2],
    area: gtk::GLArea,
    view: webkit::WebView,
}

thread_local! {
    static APP: RefCell<Option<App>> = const { RefCell::new(None) };
    static LAST_POSITION: Cell<Option<Instant>> = const { Cell::new(None) };
}

// mpv prévient depuis ses propres fils : le travail repasse toujours par la boucle de GTK.
unsafe extern "C" fn on_events(_: *mut c_void) {
    glib::idle_add_once(|| {
        APP.with_borrow(|app| {
            let Some(app) = app else { return };
            app.mpv.poll(|patch| {
                if patch.get("pos").is_some() {
                    // mpv donne la position à chaque image, l'interface n'a besoin que de 4 par seconde.
                    if LAST_POSITION.get().is_some_and(|t| t.elapsed() < Duration::from_millis(250)) {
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

fn player_command(mpv: &Mpv, command: &str, value: &Value) {
    let number = || value.as_f64().unwrap_or(0.0).to_string();
    let track = || value.as_i64().map_or("no".to_owned(), |id| id.to_string());
    match command {
        "load" => {
            // Les adresses viennent des extensions : jamais de fichier local ni de protocole interne à mpv.
            let Some(url) = value["url"].as_str().filter(|u| is_http(u)) else { return };
            LAST_POSITION.set(None);
            mpv.set("http-header-fields", "");
            for (name, content) in value["headers"].as_object().into_iter().flatten() {
                if let Some(content) = content.as_str() {
                    mpv.command(&["change-list", "http-header-fields", "append", &format!("{name}: {content}")]);
                }
            }
            mpv.set("volume", &value["volume"].as_f64().unwrap_or(100.0).to_string());
            mpv.set("sid", "auto");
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
        "subsize" => mpv.set("sub-scale", &number()),
        "subdelay" => mpv.set("sub-delay", &number()),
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

fn image_format(mpv: &Mpv, format: &str) {
    let ratio = matches!(format, "16:9" | "4:3" | "2.39:1").then_some(format);
    mpv.set("video-aspect-override", ratio.unwrap_or("no"));
    mpv.set("panscan", if format == "fill" { "1" } else { "0" });
    mpv.set("keepaspect", if format == "stretch" { "no" } else { "yes" });
}

/// Fait avancer les fondus du verre, même si la vidéo est en pause.
fn animate_glass(app: &mut App, list: &Value) {
    app.panes.set(list);
    let last = Cell::new(None);
    app.area.add_tick_callback(move |area, clock| {
        let now = clock.frame_time();
        let seconds = last.replace(Some(now)).map_or(0.0, |t| (now - t) as f32 / 1e6);
        area.queue_render();
        let moving = APP.with_borrow_mut(|app| app.as_mut().is_some_and(|app| app.panes.step(seconds)));
        if moving || seconds == 0.0 { glib::ControlFlow::Continue } else { glib::ControlFlow::Break }
    });
}

fn window_action(window: &gtk::ApplicationWindow, action: &str) {
    match action {
        "fullscreen" => window.set_fullscreened(!window.is_fullscreen()),
        "maximize" => window.set_maximized(!window.is_maximized()),
        "minimize" => window.minimize(),
        "close" => window.close(),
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

/// Fichier de l'interface demandé par `app://seance/…`, sans jamais sortir du dossier.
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
        "woff2" => "font/woff2",
        "woff" => "font/woff",
        _ => "application/octet-stream",
    };
    Some((std::fs::read(root.join(relative)).ok()?, mime))
}

fn web_view(window: &gtk::ApplicationWindow) -> webkit::WebView {
    let root = PathBuf::from(std::env::var("SEANCE_DIST").unwrap_or("/app/share/seance".into()));
    let context = webkit::WebContext::new();
    context.register_uri_scheme("app", move |request| {
        match asset(&root, &request.path().unwrap_or_default()) {
            Some((data, mime)) => {
                let length = data.len() as i64;
                request.finish(&gio::MemoryInputStream::from_bytes(&glib::Bytes::from_owned(data)), length, Some(mime));
            }
            None => request.finish_error(&mut glib::Error::new(gio::IOErrorEnum::NotFound, "introuvable")),
        }
    });
    if let Some(security) = context.security_manager() {
        security.register_uri_scheme_as_secure("app");
        security.register_uri_scheme_as_cors_enabled("app");
    }

    let content = webkit::UserContentManager::new();
    content.add_script(&webkit::UserScript::new(BRIDGE, webkit::UserContentInjectedFrames::TopFrame, webkit::UserScriptInjectionTime::Start, &[], &[]));
    content.register_script_message_handler("seance", None);
    content.connect_script_message_received(
        Some("seance"),
        glib::clone!(
            #[weak]
            window,
            move |_, message| {
                let Ok(Value::Array(message)) = serde_json::from_str(&message.to_str()) else { return };
                let text = |i: usize| message.get(i).and_then(Value::as_str).unwrap_or_default();
                match text(0) {
                    "player" => APP.with_borrow_mut(|app| {
                        let Some(app) = app else { return };
                        let value = message.get(2).unwrap_or(&Value::Null);
                        match text(1) {
                            "glass" => animate_glass(app, value),
                            command => player_command(&app.mpv, command, value),
                        }
                    }),
                    "window" => window_action(&window, text(1)),
                    _ => {}
                }
            }
        ),
    );

    let data = glib::user_data_dir().join("seance");
    let cache = glib::user_cache_dir().join("seance");
    let session = webkit::NetworkSession::new(data.to_str(), cache.to_str());
    let settings = webkit::Settings::builder()
        .hardware_acceleration_policy(webkit::HardwareAccelerationPolicy::Always)
        .enable_developer_extras(cfg!(debug_assertions))
        .enable_write_console_messages_to_stdout(cfg!(debug_assertions))
        .enable_back_forward_navigation_gestures(false)
        .build();
    let view = webkit::WebView::builder().web_context(&context).network_session(&session).user_content_manager(&content).settings(&settings).build();
    // Transparente partout où la page l'est, donc sur la vidéo pendant la lecture.
    view.set_background_color(&gdk::RGBA::TRANSPARENT);
    if !cfg!(debug_assertions) {
        view.connect_context_menu(|_, _, _| true);
    }
    // Le pont n'est offert qu'à notre page : aucune navigation ailleurs.
    view.connect_decide_policy(|_, decision, kind| {
        let ours = decision
            .downcast_ref::<webkit::NavigationPolicyDecision>()
            .and_then(|d| d.navigation_action()?.request()?.uri())
            .is_some_and(|uri| uri.starts_with("app://seance/"));
        if kind != webkit::PolicyDecisionType::Response && !ours {
            decision.ignore();
            return true;
        }
        false
    });
    view
}

fn build(app: &gtk::Application, tv: bool) {
    let window = gtk::ApplicationWindow::builder().application(app).title("Séance").default_width(1600).default_height(900).build();
    // Une barre de titre vide : la page dessine la sienne, et la fenêtre reste redimensionnable par ses bords.
    let bar = gtk::Box::default();
    bar.set_visible(false);
    window.set_titlebar(Some(&bar));

    let area = gtk::GLArea::builder().auto_render(false).hexpand(true).vexpand(true).build();
    area.connect_realize(|area| {
        area.make_current();
        if let Some(error) = area.error() {
            eprintln!("OpenGL indisponible : {error}");
            return;
        }
        let display = area.display();
        // Donne à mpv l'accès au décodage matériel sous Wayland.
        let wayland = if display.type_().name() == "GdkWaylandDisplay" {
            unsafe { gdk4_wayland_sys::gdk_wayland_display_get_wl_display(display.as_ptr() as *mut _) as *mut c_void }
        } else {
            std::ptr::null_mut()
        };
        let gl = unsafe { glow::Context::from_loader_function_cstr(|name| mpv::eglGetProcAddress(name.as_ptr())) };
        APP.with_borrow_mut(|app| {
            let app = app.as_mut().unwrap();
            app.mpv.attach_gl(wayland, on_frame);
            // Sans verre, la lecture marche quand même.
            app.glass = Glass::new(gl).inspect_err(|e| eprintln!("verre indisponible : {e}")).ok();
        });
    });
    area.connect_unrealize(|area| {
        area.make_current();
        APP.with_borrow_mut(|app| {
            if let Some(app) = app {
                app.mpv.detach_gl();
                app.glass = None;
            }
        });
    });
    area.connect_render(|area, _| {
        let scale = area.scale_factor();
        let (w, h) = (area.width() * scale, area.height() * scale);
        APP.with_borrow_mut(|app| {
            let Some(app) = app else { return };
            let target = mpv::current_framebuffer();
            match &mut app.glass {
                Some(glass) if !app.panes.is_empty() => glass.draw(&app.panes, target, w, h, scale as f32, |fbo| app.mpv.draw(fbo, w, h)),
                _ => app.mpv.draw(target, w, h),
            }
        });
        glib::Propagation::Stop
    });
    area.connect_resize(|area, _, _| area.queue_render());

    let view = web_view(&window);
    let overlay = gtk::Overlay::builder().child(&area).build();
    overlay.add_overlay(&view);
    // Les vrais boutons de GNOME : ils suivent les réglages de l'utilisateur (lesquels, et de quel côté).
    let controls = [(gtk::PackType::Start, gtk::Align::Start), (gtk::PackType::End, gtk::Align::End)].map(|(side, align)| {
        let buttons = gtk::WindowControls::builder().side(side).halign(align).valign(gtk::Align::Start).margin_top(12).margin_start(12).margin_end(12).build();
        overlay.add_overlay(&buttons);
        window.bind_property("fullscreened", &buttons, "visible").invert_boolean().sync_create().build();
        buttons
    });
    // Boutons à gauche : la page décale son bouton retour.
    let left = controls[0].clone();
    view.connect_load_changed(move |view, event| {
        if event == webkit::LoadEvent::Finished {
            let script = format!("document.documentElement.classList.toggle('controls-left', {})", !left.is_empty());
            view.evaluate_javascript(&script, None, None, gio::Cancellable::NONE, |_| {});
        }
    });
    overlay.set_overflow(gtk::Overflow::Hidden); // coins arrondis comme les autres fenêtres
    window.set_child(Some(&overlay));
    window.set_size_request(380, 360);

    // mpv refuse de démarrer si les nombres s'écrivent avec une virgule.
    unsafe { libc::setlocale(libc::LC_NUMERIC, c"C".as_ptr()) };
    APP.set(Some(App { mpv: Mpv::new(on_events), glass: None, panes: Panes::default(), controls, area, view: view.clone() }));

    view.load_uri("app://seance/index.html");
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
        let root = std::env::temp_dir().join("seance-test");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(root.join("a.js"), "1").unwrap();
        assert_eq!(asset(&root, "/a.js").unwrap().1, "text/javascript");
        assert!(asset(&root, "/../seance-test/a.js").is_none());
        assert!(asset(&root, "//etc/passwd.js").is_none());
        assert!(!is_http("file:///etc/passwd"));
    }
}
