//! What is being watched, on the Discord profile. Discord is only contacted once there is something to show, which is off by default.

use gtk::glib;
use serde_json::{Value, json};
use std::io::{self, Read, Write};
use std::os::unix::net::UnixStream;
use std::sync::{
    LazyLock,
    mpsc::{Receiver, Sender, channel},
};
use std::thread;
use std::time::Duration;

/// Public id of the "Poplaxy" application on discord.com/developers: Discord shows its name and its icon.
const APPLICATION: &str = "1586139696642269278";

/// Discord may be opened after the movie.
const RETRY_EVERY: Duration = Duration::from_secs(15);
/// Discord takes 5 changes every 20 seconds.
const BETWEEN_CHANGES: Duration = Duration::from_secs(4);
const ANSWER_WITHIN: Duration = Duration::from_secs(5);
const LONGEST_ANSWER: u32 = 64 * 1024;

/// Kinds of messages.
const HANDSHAKE: u32 = 0;
const FRAME: u32 = 1;

/// In the runtime folder: installed on the system, then from Flathub.
/// shortcut: only the first Discord that runs, not from Snap; add their paths here and in the Flatpak permissions.
const SOCKETS: [&str; 2] = ["discord-ipc-0", "app/com.discordapp.Discord/discord-ipc-0"];

// A thread of its own: Discord may take its time to answer.
static CHANGES: LazyLock<Sender<Value>> = LazyLock::new(|| {
    let (sender, receiver) = channel();
    thread::spawn(move || follow(&receiver));
    sender
});

/// Shows an activity, or none with `null`.
pub fn show(activity: &Value) {
    _ = CHANGES.send(activity.clone());
}

fn follow(changes: &Receiver<Value>) {
    let mut link = None;
    while let Ok(mut activity) = changes.recv() {
        loop {
            while let Ok(newer) = changes.try_recv() {
                activity = newer;
            }
            if update(&mut link, &activity).is_ok() {
                break;
            }
            if let Ok(newer) = changes.recv_timeout(RETRY_EVERY) {
                activity = newer;
            }
        }
        thread::sleep(BETWEEN_CHANGES);
    }
}

fn update(link: &mut Option<UnixStream>, activity: &Value) -> io::Result<()> {
    // Taken out until it has worked: a broken connection is opened again the next time.
    let open = link.take();
    if activity.is_null() {
        return Ok(()); // Discord removes the activity when the connection closes
    }
    let mut discord = open.map_or_else(connect, Ok)?;
    let request = json!({
        "cmd": "SET_ACTIVITY",
        "args": { "pid": std::process::id(), "activity": activity },
        "nonce": "poplaxy",
    });
    let answer = exchange(&mut discord, FRAME, &request)?;
    if answer["evt"] == "ERROR" {
        eprintln!("Discord refused the activity: {}", answer["data"]["message"]);
    }
    *link = Some(discord);
    Ok(())
}

fn connect() -> io::Result<UnixStream> {
    let folder = glib::user_runtime_dir();
    let mut discord = SOCKETS
        .iter()
        .find_map(|path| UnixStream::connect(folder.join(path)).ok())
        .ok_or(io::ErrorKind::NotFound)?;
    discord.set_read_timeout(Some(ANSWER_WITHIN))?;
    discord.set_write_timeout(Some(ANSWER_WITHIN))?;
    exchange(&mut discord, HANDSHAKE, &json!({ "v": 1, "client_id": APPLICATION }))?;
    Ok(discord)
}

/// Sends a message and reads its answer: the kind and the length on 4 bytes each, then JSON.
fn exchange(discord: &mut (impl Read + Write), kind: u32, message: &Value) -> io::Result<Value> {
    let text = message.to_string();
    let head = [kind.to_le_bytes(), (text.len() as u32).to_le_bytes()].concat();
    discord.write_all(&[&head, text.as_bytes()].concat())?;

    let mut number = [0; 4];
    discord.read_exact(&mut number)?;
    let answered = u32::from_le_bytes(number);
    discord.read_exact(&mut number)?;
    let length = u32::from_le_bytes(number);
    if length > LONGEST_ANSWER {
        return Err(io::ErrorKind::InvalidData.into());
    }
    let mut answer = vec![0; length as usize];
    discord.read_exact(&mut answer)?;
    // Any other kind means that Discord closes the connection, for an unknown application for example.
    if answered != FRAME {
        return Err(io::Error::other(String::from_utf8_lossy(&answer).into_owned()));
    }
    Ok(serde_json::from_slice(&answer)?)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn answered(kind: u32, length: u32, text: &str) -> (io::Result<Value>, Vec<u8>) {
        let (mut ours, mut discord) = UnixStream::pair().unwrap();
        let head = [kind.to_le_bytes(), length.to_le_bytes()].concat();
        discord.write_all(&[&head, text.as_bytes()].concat()).unwrap();
        let answer = exchange(&mut ours, HANDSHAKE, &json!({ "v": 1 }));
        drop(ours);
        let mut sent = Vec::new();
        _ = discord.read_to_end(&mut sent);
        (answer, sent)
    }

    #[test]
    fn speaks_like_discord() {
        let (answer, sent) = answered(FRAME, 13, r#"{"evt":"READY"}"#.get(..13).unwrap());
        assert!(answer.is_err()); // cut in the middle
        assert_eq!(sent, b"\0\0\0\0\x07\0\0\0{\"v\":1}");
        assert_eq!(answered(FRAME, 15, r#"{"evt":"READY"}"#).0.unwrap()["evt"], "READY");
    }

    #[test]
    fn does_not_trust_the_answer() {
        assert!(answered(2, 13, r#"{"code":4000}"#).0.is_err());
        assert!(answered(FRAME, u32::MAX, "").0.is_err());
    }
}
