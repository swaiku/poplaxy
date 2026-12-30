//! The AppImage replaces its own file by the one of the latest release, once its sum is the one the release gives.

use crate::APP;
use gtk::{gio, glib, prelude::*};
use std::cell::{Cell, RefCell};
use std::error::Error;
use std::fs::File;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::rc::Rc;
use webkit::prelude::WebViewExt;

const RELEASE: &str = "https://github.com/swaiku/poplaxy/releases/latest/download/";
const SUMS: &str = "SHA256SUMS";
const NAME: &str = "Poplaxy-x86_64.AppImage";

thread_local! {
    static RUNNING: Cell<bool> = const { Cell::new(false) };
    static INSTALLED: Cell<bool> = const { Cell::new(false) };
}

/// The file to replace; none when this is not an AppImage, or when something else takes care of it.
pub fn file() -> Option<PathBuf> {
    let path = |name| std::env::var_os(name).map(PathBuf::from);
    // Another AppImage, a terminal for example, leaves its own variables to what it starts.
    if !std::env::current_exe().ok()?.starts_with(path("APPDIR")?) {
        return None;
    }
    // shortcut: a copy downloaded next to the one of Homebrew is not updated either, compare the paths if someone asks.
    let homebrew = path("HOMEBREW_PREFIX").unwrap_or("/home/linuxbrew/.linuxbrew".into());
    if homebrew.join("Caskroom/poplaxy").exists() {
        return None;
    }
    let file = path("APPIMAGE")?.canonicalize().ok()?;
    let folder = gio::File::for_path(file.parent()?);
    let access = folder.query_info(
        gio::FILE_ATTRIBUTE_ACCESS_CAN_WRITE,
        gio::FileQueryInfoFlags::NONE,
        gio::Cancellable::NONE,
    );
    access.ok()?.boolean(gio::FILE_ATTRIBUTE_ACCESS_CAN_WRITE).then_some(file)
}

pub fn installed() -> bool {
    INSTALLED.get()
}

/// A page that was loaded again could ask twice.
pub fn running() -> bool {
    RUNNING.get()
}

/// `tell` gets the percentage.
pub async fn install(tell: impl Fn(u32) + 'static) -> Result<(), Box<dyn Error>> {
    RUNNING.set(true);
    let result = replace(tell).await;
    RUNNING.set(false);
    INSTALLED.set(result.is_ok());
    result
}

async fn replace(tell: impl Fn(u32) + 'static) -> Result<(), Box<dyn Error>> {
    let file = file().ok_or("not an AppImage that can be replaced")?;
    // In the same folder: moving it is then instant, and never leaves half a file.
    let (sums, new) = (file.with_file_name(".poplaxy.sums"), file.with_file_name(".poplaxy.new"));
    let result = async {
        fetch(SUMS, &sums, |_| {}).await?;
        fetch(NAME, &new, tell).await?;
        let wanted = sum_of(&std::fs::read_to_string(&sums)?, NAME).ok_or("no sum")?;
        let downloaded = new.clone();
        let found = gio::spawn_blocking(move || sum(&downloaded)).await.map_err(|_| "not read")??;
        if found != wanted {
            return Err("this is not the file of the release".into());
        }
        std::fs::set_permissions(&new, std::fs::metadata(&file)?.permissions())?;
        // The version that runs keeps the old file open until it closes.
        std::fs::rename(&new, &file)?;
        Ok(())
    }
    .await;
    _ = std::fs::remove_file(&sums);
    _ = std::fs::remove_file(&new);
    _ = std::fs::remove_file(file.with_file_name(".poplaxy.new.wkdownload")); // where WebKit starts
    result
}

/// Downloads a file of the latest release.
async fn fetch(name: &str, to: &Path, tell: impl Fn(u32) + 'static) -> Result<(), Box<dyn Error>> {
    let download = APP
        .with_borrow(|app| app.as_ref()?.view.network_session()?.download_uri(&[RELEASE, name].concat()))
        .ok_or("no window")?;
    download.set_allow_overwrite(true); // what a cut download left
    download.set_destination(to.to_str().ok_or("unreadable path")?);
    download.connect_estimated_progress_notify(move |download| tell((download.estimated_progress() * 100.0) as u32));
    gio::GioFuture::new(&download, |download, _, over| {
        let (error, over) = (Rc::new(RefCell::new(Ok(()))), Cell::new(Some(over)));
        let failure = error.clone();
        download.connect_failed(move |_, why| _ = failure.replace(Err(why.clone())));
        // Also comes after a failure.
        download.connect_finished(move |_| {
            if let Some(over) = over.take() {
                over.resolve(error.replace(Ok(())));
            }
        });
    })
    .await?;
    Ok(())
}

/// From the lines of `sha256sum`.
fn sum_of(sums: &str, name: &str) -> Option<String> {
    sums.lines()
        .filter_map(|line| line.split_once("  "))
        .find(|(_, file)| *file == name)
        .map(|(sum, _)| sum.to_owned())
}

/// Also makes sure that the file is on the disk, before it takes the place of the other one.
fn sum(path: &Path) -> std::io::Result<String> {
    let mut file = File::open(path)?;
    let mut checksum = glib::Checksum::new(glib::ChecksumType::Sha256).expect("SHA-256 is always there");
    let mut buffer = vec![0; 1 << 20];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        checksum.update(&buffer[..read]);
    }
    file.sync_all()?;
    Ok(checksum.string().unwrap_or_default())
}

/// Opens the new version, with the same options.
pub fn start(file: &Path) -> std::io::Result<()> {
    let mut command = Command::new(file);
    command.args(std::env::args_os().skip(1)); // `--tv` stays
    // This one starts with the programs of the old version.
    if let Some(path) = std::env::var_os("HOSTPATH") {
        command.env("PATH", path);
    }
    command.spawn().map(drop)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn finds_the_sum_of_one_file() {
        let sums = "aa  Poplaxy-x86_64.AppImage.zsync\nbb  Poplaxy-x86_64.AppImage\n";
        assert_eq!(sum_of(sums, NAME).as_deref(), Some("bb"));
        assert_eq!(sum_of("<html>Not Found</html>", NAME), None);
        assert_eq!(sum_of("", NAME), None);
    }

    #[test]
    fn sums_like_sha256sum() {
        let path = std::env::temp_dir().join("poplaxy-sum");
        std::fs::write(&path, "abc").unwrap();
        assert_eq!(
            sum(&path).unwrap(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn leaves_other_programs_alone() {
        assert_eq!(file(), None); // the tests do not run from an AppImage
    }
}
