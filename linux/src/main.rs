//! Linux shell: the web interface in WebKitGTK, laid over the video mpv draws in the same window.

mod discord;
mod mpris;
mod mpv;
mod player;
mod update;
mod web;

use gtk::{gdk, gio, glib, prelude::*};
use mpv::Mpv;
use std::cell::{Cell, RefCell};
use std::ffi::c_void;
use std::time::{Duration, Instant};
use webkit::prelude::*;

const APP_ID: &str = "ch.jrmy.poplaxy";

/// Size of the window when it is not maximized, and the smallest the interface is drawn for.
const WINDOW: (i32, i32) = (1600, 900);
const SMALLEST: (i32, i32) = (380, 360);
/// Around the window buttons.
const MARGIN: i32 = 12;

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
                mpris::follow(&patch);
                if patch.get("pos").is_some() {
                    // mpv gives the position on every frame, the interface only needs 4 per second.
                    if LAST_POSITION.get().is_some_and(|t| t.elapsed() < POSITION_EVERY) {
                        return;
                    }
                    LAST_POSITION.set(Some(Instant::now()));
                }
                app.view
                    .evaluate_javascript(&format!("window.__player?.({patch})"), None, None, gio::Cancellable::NONE, |_| {});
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

fn build(app: &gtk::Application, tv: bool) {
    let window = gtk::ApplicationWindow::builder()
        .application(app)
        .title("Poplaxy")
        .default_width(WINDOW.0)
        .default_height(WINDOW.1)
        .build();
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
            unsafe { gdk4_wayland_sys::gdk_wayland_display_get_wl_display(display.as_ptr() as *mut _) }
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

    let view = web::web_view(&window);
    let overlay = gtk::Overlay::builder().child(&area).build();
    overlay.add_overlay(&view);
    // The real GNOME buttons: they follow the user's settings (which ones, and on which side).
    let controls = [(gtk::PackType::Start, gtk::Align::Start), (gtk::PackType::End, gtk::Align::End)].map(|(side, align)| {
        let buttons = gtk::WindowControls::builder()
            .side(side)
            .halign(align)
            .valign(gtk::Align::Start)
            .margin_top(MARGIN)
            .margin_start(MARGIN)
            .margin_end(MARGIN)
            .build();
        overlay.add_overlay(&buttons);
        window
            .bind_property("fullscreened", &buttons, "visible")
            .invert_boolean()
            .sync_create()
            .build();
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
    window.set_size_request(SMALLEST.0, SMALLEST.1);

    // mpv refuses to start if numbers are written with a comma.
    unsafe { libc::setlocale(libc::LC_NUMERIC, c"C".as_ptr()) };
    APP.set(Some(App {
        mpv: Mpv::new(on_events),
        controls,
        area,
        view: view.clone(),
    }));

    view.load_uri(if tv {
        "app://poplaxy/index.html?couch"
    } else {
        "app://poplaxy/index.html"
    });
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
    let code = app.run_with_args::<&str>(&[]);
    update::start_again();
    code
}
