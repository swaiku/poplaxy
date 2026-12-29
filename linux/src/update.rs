//! Installs the new version, then opens it. For the AppImage, see `appimage.rs`.
//! The Flatpak updates itself, through the portal: only from the repository it was installed from, signed with the same key.
//! https://docs.flatpak.org/en/latest/libflatpak-api-reference.html#gdbus-org.freedesktop.portal.Flatpak

use crate::{APP, appimage};
use gtk::{gio, glib, prelude::*};
use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use std::path::Path;
use webkit::prelude::WebViewExt;

const PORTAL: &str = "org.freedesktop.portal.Flatpak";
const PATH: &str = "/org/freedesktop/portal/Flatpak";
const MONITOR: &str = "org.freedesktop.portal.Flatpak.UpdateMonitor";
/// Start the version that is installed now, not the one that is running.
const LATEST_VERSION: u32 = 2;
const NOT_SUPPORTED: &str = "org.freedesktop.DBus.Error.NotSupported";

thread_local! {
    /// Listens to the progress, during an update.
    static PROGRESS: RefCell<Option<gio::SignalSubscription>> = const { RefCell::new(None) };
    static RESTART: Cell<bool> = const { Cell::new(false) };
}

#[derive(Debug, PartialEq)]
enum Step {
    Running(u32),
    /// The portal is done. Whether it installed something is another matter: see `installed`.
    Over,
    /// The new version needs more permissions: the portal never grants them, a person has to update.
    Permissions,
}

fn flatpak() -> bool {
    Path::new("/.flatpak-info").exists()
}

pub fn available() -> bool {
    flatpak() || appimage::file().is_some()
}

/// Flatpak leaves this file in the version that runs once another one took its place, whoever asked for it.
fn installed() -> bool {
    Path::new("/app/.updated").exists() || appimage::installed()
}

fn step(info: &glib::VariantDict) -> Step {
    let number = |key| info.lookup::<u32>(key).ok().flatten().unwrap_or(0);
    if number("status") != 0 {
        // Without any operation, the same error says that the desktop cannot ask for the consent.
        let refused = info.lookup::<String>("error").ok().flatten().as_deref() == Some(NOT_SUPPORTED);
        return if refused && number("n_ops") > 0 {
            Step::Permissions
        } else {
            Step::Over
        };
    }
    let (done, of) = (number("op") * 100 + number("progress").min(100), number("n_ops").max(1));
    Step::Running((done / of).min(100))
}

pub fn install() {
    if installed() {
        return tell("ready", 0);
    }
    if appimage::running() {
        return;
    }
    glib::spawn_future_local(async {
        if !flatpak() {
            let last = Cell::new(0);
            let told = move |percent| {
                if last.replace(percent) != percent {
                    tell("running", percent);
                }
            };
            let result = appimage::install(told).await;
            if let Err(error) = &result {
                eprintln!("No update: {error}");
            }
            return tell(if result.is_ok() { "ready" } else { "failed" }, 0);
        }
        if let Err(error) = ask().await {
            eprintln!("No update: {error}");
            finish("failed");
        }
    });
}

async fn ask() -> Result<(), glib::Error> {
    let bus = gio::bus_get_future(gio::BusType::Session).await?;
    let call = |path: String, interface: &'static str, method: &'static str, values: glib::Variant| {
        bus.call_future(
            Some(PORTAL),
            &path,
            interface,
            method,
            Some(&values),
            None,
            gio::DBusCallFlags::NONE,
            -1,
        )
    };
    let options = || glib::VariantDict::new(None).end();
    let monitor = call(
        PATH.into(),
        PORTAL,
        "CreateUpdateMonitor",
        glib::Variant::tuple_from_iter([options()]),
    )
    .await?;
    let monitor = monitor.child_value(0).str().unwrap_or_default().to_owned();
    let progress = bus.subscribe_to_signal(
        Some(PORTAL),
        Some(MONITOR),
        Some("Progress"),
        Some(&monitor),
        None,
        gio::DBusSignalFlags::NONE,
        |signal| match step(&glib::VariantDict::new(Some(&signal.parameters.child_value(0)))) {
            Step::Running(percent) => tell("running", percent),
            // Later: a subscription cannot be dropped by its own callback.
            Step::Over => _ = glib::idle_add_local_once(|| finish("failed")),
            Step::Permissions => _ = glib::idle_add_local_once(|| finish("permissions")),
        },
    );
    PROGRESS.set(Some(progress));
    call(
        monitor,
        MONITOR,
        "Update",
        glib::Variant::tuple_from_iter(["".to_variant(), options()]),
    )
    .await?;
    Ok(())
}

/// The portal may say several times that it is over: only the first one counts.
fn finish(failure: &str) {
    PROGRESS.take();
    tell(if installed() { "ready" } else { failure }, 0);
}

fn tell(step: &str, percent: u32) {
    APP.with_borrow(|app| {
        if let Some(app) = app {
            let script = format!("window.__update?.('{step}', {percent})");
            app.view.evaluate_javascript(&script, None, None, gio::Cancellable::NONE, |_| {});
        }
    });
}

/// Closes the app, which `start_again` then opens in its new version.
pub fn restart() {
    if installed()
        && let Some(app) = gio::Application::default()
    {
        RESTART.set(true);
        app.quit();
    }
}

/// Once the app is closed: opens the new version, if `restart` asked for it.
pub fn start_again() {
    if RESTART.get()
        && let Err(error) = spawn()
    {
        eprintln!("Not started again: {error}");
    }
}

fn spawn() -> Result<(), Box<dyn std::error::Error>> {
    let bus = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE)?;
    let call = |to: &str, path: &str, method: &str, values: glib::Variant| {
        bus.call_sync(
            Some(to),
            path,
            to,
            method,
            Some(&values),
            None,
            gio::DBusCallFlags::NONE,
            -1,
            gio::Cancellable::NONE,
        )
    };
    // Otherwise the new one would find this one still there, hand it the focus and close.
    call(
        "org.freedesktop.DBus",
        "/org/freedesktop/DBus",
        "ReleaseName",
        (crate::APP_ID,).to_variant(),
    )?;
    if !flatpak() {
        return Ok(appimage::start(&appimage::file().ok_or("no AppImage")?)?);
    }
    let bytes = |text: String| [text.as_bytes(), b"\0"].concat();
    let values = (
        bytes("/".into()),
        std::env::args().map(bytes).collect::<Vec<_>>(), // `--tv` stays
        HashMap::<u32, glib::variant::Handle>::new(),
        HashMap::<String, String>::new(),
        LATEST_VERSION,
        glib::VariantDict::new(None),
    );
    call(PORTAL, PATH, "Spawn", values.to_variant())?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn told(values: &[(&str, u32)]) -> Step {
        let info = glib::VariantDict::new(None);
        for (key, value) in values {
            info.insert(key, value);
        }
        step(&info)
    }

    #[test]
    fn counts_every_operation() {
        assert_eq!(told(&[("n_ops", 2), ("op", 0), ("progress", 50), ("status", 0)]), Step::Running(25));
        assert_eq!(
            told(&[("n_ops", 2), ("op", 1), ("progress", 100), ("status", 0)]),
            Step::Running(100)
        );
        assert_eq!(told(&[]), Step::Running(0));
        assert_eq!(told(&[("n_ops", 1), ("op", 1), ("progress", 100)]), Step::Running(100));
    }

    #[test]
    fn tells_missing_permissions_from_other_failures() {
        let failed = |error: &str, operations: u32| {
            let info = glib::VariantDict::new(None);
            info.insert("status", 3u32);
            info.insert("n_ops", operations);
            info.insert("error", error);
            step(&info)
        };
        assert_eq!(failed(NOT_SUPPORTED, 1), Step::Permissions);
        assert_eq!(failed(NOT_SUPPORTED, 0), Step::Over);
        assert_eq!(failed("org.freedesktop.DBus.Error.Failed", 1), Step::Over);
    }

    #[test]
    fn stops_whatever_the_outcome() {
        for status in 1..=3 {
            assert_eq!(told(&[("status", status)]), Step::Over);
        }
    }
}
