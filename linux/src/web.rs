//! The page: its files, its web view, and the bridge that lets it talk to the app.

use crate::{APP, player, update};
use gtk::{gdk, gio, glib, prelude::*};
use serde_json::Value;
use std::path::{Component, Path, PathBuf};
use webkit::prelude::*;

/// Offers the page the same contract as the Android bridge.
const BRIDGE: &str = "
const post = (...message) => webkit.messageHandlers.poplaxy.postMessage(JSON.stringify(message));
window.linux = {
  player: (command, value) => post('player', command, value),
  window: (action) => post('window', action),
  trailer: (id) => post('trailer', id),
  open: (url) => post('open', url),
  discord: (activity) => post('discord', activity),
  media: (media) => post('media', media),
  save: (name, text) => post('save', name, text),
};";

/// Not everywhere: the page offers the update when the app can install it.
const BRIDGE_UPDATE: &str = "window.linux.update = (action) => post('update', action);";

/// Comes from addons: nothing but an id may end up in the address that gets opened.
fn is_youtube_id(id: &str) -> bool {
    id.len() == 11 && id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_')
}

/// Saves a text where the person chooses. The page is told how it went, unless they change their mind.
fn save(window: &gtk::ApplicationWindow, name: &str, text: &str) {
    let answer = |saved: bool| {
        APP.with_borrow(|app| {
            let Some(app) = app else { return };
            app.view
                .evaluate_javascript(&format!("window.__saved?.({saved})"), None, None, gio::Cancellable::NONE, |_| {});
        });
    };
    let text = text.to_owned();
    let dialog = gtk::FileDialog::builder().initial_name(name).build();
    dialog.save(Some(window), gio::Cancellable::NONE, move |file| match file {
        // Private: a backup holds the keys of the person.
        Ok(file) => file.replace_contents_async(
            text.into_bytes(),
            None,
            false,
            gio::FileCreateFlags::PRIVATE,
            gio::Cancellable::NONE,
            move |result| {
                if let Err((_, error)) = &result {
                    eprintln!("The file could not be saved: {error}");
                }
                answer(result.is_ok());
            },
        ),
        Err(error) if error.matches(gtk::DialogError::Dismissed) => {}
        Err(error) => {
            eprintln!("No dialog to save a file: {error}");
            answer(false);
        }
    });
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

pub fn web_view(window: &gtk::ApplicationWindow) -> webkit::WebView {
    let root = PathBuf::from(std::env::var("POPLAXY_DIST").unwrap_or("/app/share/poplaxy".into()));
    let context = webkit::WebContext::new();
    context.register_uri_scheme("app", move |request| match asset(&root, &request.path().unwrap_or_default()) {
        Some((data, mime)) => {
            let length = data.len() as i64;
            request.finish(
                &gio::MemoryInputStream::from_bytes(&glib::Bytes::from_owned(data)),
                length,
                Some(mime),
            );
        }
        None => request.finish_error(&mut glib::Error::new(gio::IOErrorEnum::NotFound, "not found")),
    });
    if let Some(security) = context.security_manager() {
        security.register_uri_scheme_as_secure("app");
        security.register_uri_scheme_as_cors_enabled("app");
    }

    let content = webkit::UserContentManager::new();
    let bridge = if update::available() {
        [BRIDGE, BRIDGE_UPDATE].concat()
    } else {
        BRIDGE.into()
    };
    content.add_script(&webkit::UserScript::new(
        &bridge,
        webkit::UserContentInjectedFrames::TopFrame,
        webkit::UserScriptInjectionTime::Start,
        &[],
        &[],
    ));
    content.register_script_message_handler("poplaxy", None);
    content.connect_script_message_received(
        Some("poplaxy"),
        glib::clone!(
            #[weak]
            window,
            move |_, message| {
                let Ok(Value::Array(message)) = serde_json::from_str(&message.to_str()) else {
                    return;
                };
                let text = |i: usize| message.get(i).and_then(Value::as_str).unwrap_or_default();
                match text(0) {
                    "player" => APP.with_borrow(|app| {
                        let Some(app) = app else { return };
                        player::command(&app.mpv, text(1), message.get(2).unwrap_or(&Value::Null));
                    }),
                    "window" => crate::window_action(&window, text(1)),
                    "trailer" if is_youtube_id(text(1)) => {
                        let url = format!("https://www.youtube.com/watch?v={}", text(1));
                        gtk::UriLauncher::new(&url).launch(Some(&window), gio::Cancellable::NONE, |_| {});
                    }
                    "save" => save(&window, text(1), text(2)),
                    "update" if text(1) == "install" => update::install(),
                    "update" if text(1) == "restart" => update::restart(),
                    "discord" => crate::discord::show(message.get(1).unwrap_or(&Value::Null)),
                    "media" => crate::mpris::show(message.get(1).unwrap_or(&Value::Null)),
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn files_stay_in_the_folder() {
        let root = std::env::temp_dir().join("poplaxy-test");
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(root.join("a.js"), "1").unwrap();
        assert_eq!(asset(&root, "/a.js").unwrap().1, "text/javascript");
        // WebKit refuses an image without its type.
        std::fs::write(root.join("a.svg"), "<svg/>").unwrap();
        assert_eq!(asset(&root, "/a.svg").unwrap().1, "image/svg+xml");
        assert!(asset(&root, "/../poplaxy-test/a.js").is_none());
        assert!(asset(&root, "//etc/passwd.js").is_none());
    }

    #[test]
    fn trailers_are_only_ids() {
        assert!(is_youtube_id("U2Qp5pL3ovA") && !is_youtube_id("a&b=/../cde"));
    }
}
