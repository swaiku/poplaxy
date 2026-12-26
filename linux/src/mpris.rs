//! The media controls of the desktop: panel, lock screen, keyboard and headset keys. Only there during playback.
//! https://specifications.freedesktop.org/mpris-spec/latest/

use crate::APP;
use gtk::{gio, glib, prelude::*};
use serde_json::Value;
use std::cell::RefCell;
use webkit::prelude::WebViewExt;

const NAME: &str = "org.mpris.MediaPlayer2.ch.jrmy.poplaxy";
const PATH: &str = "/org/mpris/MediaPlayer2";
const PLAYER: &str = "org.mpris.MediaPlayer2.Player";
/// What changes during playback. The position is left out: the desktop counts by itself.
const CHANGING: [&str; 5] = ["PlaybackStatus", "Metadata", "CanGoNext", "CanGoPrevious", "CanSeek"];
const MICROSECONDS: f64 = 1e6;
/// Seconds between two positions from which it is a jump, not playback.
const JUMP: f64 = 1.0;

// shortcut: no volume, it would have to follow the setting of the page; add it when someone asks for it.
const INTERFACES: &str = r#"<node>
<interface name="org.mpris.MediaPlayer2">
  <method name="Raise"/><method name="Quit"/>
  <property name="CanQuit" type="b" access="read"/>
  <property name="CanRaise" type="b" access="read"/>
  <property name="HasTrackList" type="b" access="read"/>
  <property name="Identity" type="s" access="read"/>
  <property name="DesktopEntry" type="s" access="read"/>
  <property name="SupportedUriSchemes" type="as" access="read"/>
  <property name="SupportedMimeTypes" type="as" access="read"/>
</interface>
<interface name="org.mpris.MediaPlayer2.Player">
  <method name="Next"/><method name="Previous"/><method name="Pause"/><method name="PlayPause"/><method name="Stop"/><method name="Play"/>
  <method name="Seek"><arg name="Offset" type="x" direction="in"/></method>
  <method name="SetPosition"><arg name="TrackId" type="o" direction="in"/><arg name="Position" type="x" direction="in"/></method>
  <method name="OpenUri"><arg name="Uri" type="s" direction="in"/></method>
  <signal name="Seeked"><arg name="Position" type="x"/></signal>
  <property name="PlaybackStatus" type="s" access="read"/>
  <property name="Rate" type="d" access="read"/>
  <property name="MinimumRate" type="d" access="read"/>
  <property name="MaximumRate" type="d" access="read"/>
  <property name="Metadata" type="a{sv}" access="read"/>
  <property name="Position" type="x" access="read"/>
  <property name="CanGoNext" type="b" access="read"/>
  <property name="CanGoPrevious" type="b" access="read"/>
  <property name="CanPlay" type="b" access="read"/>
  <property name="CanPause" type="b" access="read"/>
  <property name="CanSeek" type="b" access="read"/>
  <property name="CanControl" type="b" access="read"/>
</interface>
</node>"#;

#[derive(Default)]
struct Playing {
    title: String,
    line: String,
    art: String,
    next: bool,
    /// A radio: no length nor position, and the page says when it is stopped.
    live: bool,
    stopped: bool,
    /// Tells the videos apart: a jump asked for the previous one is ignored.
    track: u32,
    pos: f64,
    dur: f64,
    paused: bool,
}

#[derive(Default)]
struct State {
    playing: Playing,
    /// Set the first time something is played.
    bus: Option<gio::DBusConnection>,
    /// Held during playback: the desktop shows the controls as long as the name exists.
    name: Option<gio::OwnerId>,
}

thread_local! {
    static STATE: RefCell<State> = RefCell::default();
}

#[derive(Debug, PartialEq)]
enum Told {
    Nothing,
    Changed,
    Moved,
}

impl Playing {
    fn track_id(&self) -> String {
        format!("/ch/jrmy/poplaxy/track/{}", self.track)
    }

    /// Takes what the page says of the video. It comes from addons.
    fn describe(&mut self, media: &Value) {
        // A null character cannot be sent, and would stop the app.
        let text = |key: &str| media[key].as_str().unwrap_or_default().replace('\0', "");
        self.title = text("title");
        self.line = text("line");
        self.art = Some(text("art")).filter(|a| a.starts_with("https://")).unwrap_or_default();
        self.next = media["next"] == true;
        self.live = media["live"].is_string();
        self.stopped = media["live"] == "stopped";
        if self.live {
            (self.pos, self.dur) = (0.0, 0.0);
        }
        self.track += 1;
    }

    /// Takes a piece of player state, and says what the desktop has to know about it.
    fn follow(&mut self, patch: &Value) -> Told {
        // mpv gives what it has downloaded of a stream as its length, which never stops growing.
        if self.live && patch.get("paused").is_none() {
            return Told::Nothing;
        }
        if let Some(pos) = patch["pos"].as_f64() {
            let jumped = (pos - self.pos).abs() > JUMP;
            self.pos = pos;
            if jumped {
                return Told::Moved;
            }
        } else if let Some(dur) = patch["dur"].as_f64() {
            self.dur = dur;
            return Told::Changed;
        } else if let Some(paused) = patch["paused"].as_bool() {
            self.paused = paused;
            return Told::Changed;
        } else if patch["buffering"] == false {
            return Told::Moved; // the desktop kept counting while the video was waiting
        }
        Told::Nothing
    }

    fn property(&self, name: &str) -> glib::Variant {
        match name {
            "Identity" => "Poplaxy".to_variant(),
            "DesktopEntry" => crate::APP_ID.to_variant(),
            "SupportedUriSchemes" | "SupportedMimeTypes" => Vec::<String>::new().to_variant(),
            "PlaybackStatus" => if self.paused || self.stopped { "Paused" } else { "Playing" }.to_variant(),
            "Rate" | "MinimumRate" | "MaximumRate" => 1.0.to_variant(),
            "Position" => micros(self.pos).to_variant(),
            "Metadata" => self.metadata(),
            "CanGoNext" => self.next.to_variant(),
            "CanGoPrevious" => (self.live && self.next).to_variant(),
            "CanSeek" => (self.dur > 0.0).to_variant(),
            "CanRaise" | "CanPlay" | "CanPause" | "CanControl" => true.to_variant(),
            _ => false.to_variant(), // CanQuit, HasTrackList
        }
    }

    fn metadata(&self) -> glib::Variant {
        let data = glib::VariantDict::new(None);
        data.insert_value(
            "mpris:trackid",
            &glib::variant::ObjectPath::try_from(self.track_id()).unwrap().to_variant(),
        );
        data.insert("xesam:title", &self.title);
        // GNOME writes "Unknown artist" when there is none, and nothing for an empty one.
        data.insert("xesam:artist", vec![&self.line]);
        if self.dur > 0.0 {
            data.insert("mpris:length", micros(self.dur));
        }
        if !self.art.is_empty() {
            data.insert("mpris:artUrl", &self.art);
        }
        data.end()
    }

    /// What the page has to do for a button of the desktop, with its value in seconds.
    fn action(&self, method: &str, values: &glib::Variant) -> Option<(&'static str, f64)> {
        Some(match method {
            "Play" => ("play", 0.0),
            "Pause" => ("pause", 0.0),
            "PlayPause" => ("toggle", 0.0),
            "Stop" => ("stop", 0.0),
            "Next" if self.next => ("next", 0.0),
            "Previous" if self.live && self.next => ("previous", 0.0),
            "Seek" => ("step", values.get::<(i64,)>()?.0 as f64 / MICROSECONDS),
            "SetPosition" => {
                let (track, to) = values.get::<(glib::variant::ObjectPath, i64)>()?;
                let to = to as f64 / MICROSECONDS;
                if track.as_str() != self.track_id() || !(0.0..=self.dur).contains(&to) {
                    return None;
                }
                ("seek", to)
            }
            _ => return None,
        })
    }
}

fn micros(seconds: f64) -> i64 {
    (seconds * MICROSECONDS) as i64
}

/// Shows the controls for a video, or removes them.
pub fn show(media: &Value) {
    STATE.with_borrow_mut(|state| {
        if media.is_null() {
            if let Some(name) = state.name.take() {
                gio::bus_unown_name(name);
            }
            let track = state.playing.track;
            state.playing = Playing {
                track,
                ..Playing::default()
            };
            return;
        }
        state.playing.describe(media);
        if state.bus.is_none() {
            state.bus = publish().inspect_err(|e| eprintln!("No media controls: {e}")).ok();
        }
        let Some(bus) = &state.bus else { return };
        if state.name.is_none() {
            let flags = gio::BusNameOwnerFlags::NONE;
            state.name = Some(gio::bus_own_name_on_connection(bus, NAME, flags, |_, _| {}, |_, _| {}));
        }
        tell(bus, &state.playing, Told::Changed);
    });
}

/// Keeps up with the engine.
pub fn follow(patch: &Value) {
    STATE.with_borrow_mut(|state| {
        let told = state.playing.follow(patch);
        if let (Some(bus), Some(_)) = (&state.bus, &state.name) {
            tell(bus, &state.playing, told);
        }
    });
}

fn tell(bus: &gio::DBusConnection, playing: &Playing, told: Told) {
    let (interface, signal, values) = match told {
        Told::Nothing => return,
        Told::Moved => (PLAYER, "Seeked", (micros(playing.pos),).to_variant()),
        Told::Changed => {
            let changed = glib::VariantDict::new(None);
            for name in CHANGING {
                changed.insert_value(name, &playing.property(name));
            }
            let values = (PLAYER, changed, Vec::<String>::new()).to_variant();
            ("org.freedesktop.DBus.Properties", "PropertiesChanged", values)
        }
    };
    _ = bus.emit_signal(None, PATH, interface, signal, Some(&values)); // only fails once the bus is gone
}

fn publish() -> Result<gio::DBusConnection, glib::Error> {
    let bus = gio::bus_get_sync(gio::BusType::Session, gio::Cancellable::NONE)?;
    let node = gio::DBusNodeInfo::for_xml(INTERFACES)?;
    for name in ["org.mpris.MediaPlayer2", PLAYER] {
        let interface = node.lookup_interface(name).unwrap();
        bus.register_object(PATH, &interface)
            .property(|_, _, _, _, name| STATE.with_borrow(|s| s.playing.property(name)))
            .method_call(|_, _, _, _, method, values, call| {
                if method == "Raise"
                    && let Some(app) = gio::Application::default()
                {
                    app.activate();
                }
                if let Some((action, value)) = STATE.with_borrow(|s| s.playing.action(method, &values)) {
                    ask_page(action, value);
                }
                call.return_value(None);
            })
            .build()?;
    }
    Ok(bus)
}

// Through the page and not straight to mpv: it knows the next episode, and shows where a jump goes.
fn ask_page(action: &str, value: f64) {
    APP.with_borrow(|app| {
        if let Some(app) = app {
            let script = format!("window.__media?.('{action}', {value})");
            app.view.evaluate_javascript(&script, None, None, gio::Cancellable::NONE, |_| {});
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn playing() -> Playing {
        let mut playing = Playing::default();
        playing.describe(&json!({ "title": "Sintel", "line": "S1 E2", "art": "https://a.b/c", "next": true }));
        playing.follow(&json!({ "dur": 60.0 }));
        playing
    }

    #[test]
    fn describes_the_video() {
        let data = glib::VariantDict::new(Some(&playing().metadata()));
        assert_eq!(data.lookup::<String>("xesam:title").unwrap().unwrap(), "Sintel");
        assert_eq!(data.lookup::<Vec<String>>("xesam:artist").unwrap().unwrap(), ["S1 E2"]);
        assert_eq!(data.lookup::<i64>("mpris:length").unwrap(), Some(60_000_000));
    }

    #[test]
    fn hostile_texts_are_harmless() {
        let mut playing = Playing::default();
        playing.describe(&json!({ "title": "a\0b", "line": 3, "art": "file:///etc/passwd" }));
        let data = glib::VariantDict::new(Some(&playing.metadata()));
        assert_eq!(data.lookup::<String>("xesam:title").unwrap().unwrap(), "ab");
        assert!(!data.contains("mpris:artUrl"));
    }

    #[test]
    fn only_tells_what_the_desktop_cannot_guess() {
        let mut playing = playing();
        assert_eq!(playing.follow(&json!({ "pos": 0.04 })), Told::Nothing);
        assert_eq!(playing.follow(&json!({ "pos": 30.0 })), Told::Moved);
        assert_eq!(playing.follow(&json!({ "pos": 5.0 })), Told::Moved);
        assert_eq!(playing.follow(&json!({ "buffering": true })), Told::Nothing);
        assert_eq!(playing.follow(&json!({ "buffering": false })), Told::Moved);
        assert_eq!(playing.follow(&json!({ "paused": true })), Told::Changed);
        assert_eq!(playing.property("PlaybackStatus").str(), Some("Paused"));
    }

    #[test]
    fn a_radio_has_no_length() {
        let mut playing = playing();
        assert_eq!(playing.action("Previous", &().to_variant()), None);
        playing.describe(&json!({ "title": "Radio", "next": true, "live": "playing" }));
        assert_eq!(playing.follow(&json!({ "dur": 11.0 })), Told::Nothing);
        assert_eq!(playing.follow(&json!({ "pos": 30.0 })), Told::Nothing);
        assert_eq!(playing.property("CanSeek").get(), Some(false));
        assert!(!glib::VariantDict::new(Some(&playing.metadata())).contains("mpris:length"));
        assert_eq!(playing.action("Previous", &().to_variant()), Some(("previous", 0.0)));
        assert_eq!(playing.property("PlaybackStatus").str(), Some("Playing"));
        playing.describe(&json!({ "title": "Radio", "live": "stopped" }));
        assert_eq!(playing.property("PlaybackStatus").str(), Some("Paused"));
    }

    #[test]
    fn jumps_stay_in_the_right_video() {
        let mut playing = playing();
        let to = |track: &str, seconds: i64| (glib::variant::ObjectPath::try_from(track).unwrap(), seconds * 1_000_000).to_variant();
        let track = playing.track_id();
        assert_eq!(playing.action("SetPosition", &to(&track, 30)), Some(("seek", 30.0)));
        assert_eq!(playing.action("SetPosition", &to(&track, 61)), None);
        assert_eq!(playing.action("SetPosition", &to(&track, -1)), None);
        assert_eq!(playing.action("Seek", &(-5_000_000i64,).to_variant()), Some(("step", -5.0)));
        assert_eq!(playing.action("Next", &().to_variant()), Some(("next", 0.0)));
        playing.describe(&json!({ "title": "Next one" }));
        assert_eq!(playing.action("SetPosition", &to(&track, 30)), None);
        assert_eq!(playing.action("Next", &().to_variant()), None);
    }
}
