//! Commands of the interface, translated for mpv.

use crate::mpv::Mpv;
use serde_json::Value;

/// Measures how loud the sound is, about 10 times per second.
const LEVELS: &str = "@levels:lavfi=[astats=metadata=1:reset=5:measure_perchannel=none:measure_overall=RMS_level]";

fn is_http(url: &str) -> bool {
    url.starts_with("https://") || url.starts_with("http://")
}

/// Runs a command of the interface. They are described in docs/player-contract.md.
pub fn command(mpv: &Mpv, command: &str, value: &Value) {
    let number = || value.as_f64().unwrap_or(0.0).to_string();
    let track = || value.as_i64().map_or("no".to_owned(), |id| id.to_string());
    match command {
        "load" => {
            // The addresses come from addons: never a local file nor an internal mpv protocol.
            let Some(url) = value["url"].as_str().filter(|u| is_http(u)) else {
                return;
            };
            crate::LAST_POSITION.set(None);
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
            mpv.set("af", if value["levels"] == true { LEVELS } else { "" });
            image_format(mpv, "fit");
            mpv.command(&[
                "loadfile",
                url,
                "replace",
                "-1",
                &format!("start={}", value["start"].as_f64().unwrap_or(0.0)),
            ]);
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
        format!(
            "#{:02X}{}",
            (number("opacity") * 2.55).round() as u8,
            color("background").trim_start_matches('#')
        )
    } else {
        color("edgeColor").to_owned()
    };
    let shadow = if boxed {
        "4"
    } else if edge == "shadow" {
        "2"
    } else {
        "0"
    }; // the margin of the box
    for (name, value) in [
        ("sub-scale", number("size").to_string()),
        // In 720ths of the height. Unlike sub-pos, it leaves the signs of ASS subtitles where they are.
        ("sub-margin-y", (number("position") * 7.2).round().to_string()),
        ("sub-color", color("color").to_owned()),
        ("sub-outline-color", color("edgeColor").to_owned()),
        ("sub-outline-size", if edge == "outline" { "1.65" } else { "0" }.to_owned()),
        (
            "sub-border-style",
            if boxed { "background-box" } else { "outline-and-shadow" }.to_owned(),
        ),
        ("sub-back-color", behind),
        ("sub-shadow-offset", shadow.to_owned()),
        ("sub-bold", if style["bold"] == true { "yes" } else { "no" }.to_owned()),
        (
            "sub-ass-override",
            if style["original"] == false { "force" } else { "scale" }.to_owned(),
        ),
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

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_plays_from_the_web() {
        assert!(is_http("https://x/a.mkv") && is_http("http://x/a.mkv"));
        assert!(!is_http("file:///etc/passwd"));
    }
}
