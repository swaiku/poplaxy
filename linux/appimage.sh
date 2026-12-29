#!/bin/sh
# Builds release/Poplaxy-x86_64.AppImage, with every library it needs, so that it runs on any distribution.
# To run in an Arch Linux container, after `bun run build`: see the linux:appimage command of package.json.
set -eu
cd "$(dirname "$0")/.."

# Bundles WebKitGTK, which cannot be moved by hand: the paths of its processes are written in the library.
TOOL=https://raw.githubusercontent.com/pkgforge-dev/Anylinux-AppImages/8fce900c0d91225180d851f8ded1b24df5f16a11/useful-tools/quick-sharun.sh
TOOL_SHA256=262b260e78d9636ba48a4d932048c669e433d21be23a0b1dbb884ae561380ec6

pacman -Syu --noconfirm --needed base-devel rust gtk4 webkitgtk-6.0 mpv gst-plugins-good wget strace xorg-server-xvfb xorg-xauth zsync file patchelf

work=$(mktemp -d)
# The drivers of Arch need LLVM, 37 MB of the AppImage, to draw without a graphics card. These are the same without it.
# shortcut: neither signed nor pinned, since each build replaces the one before; build our own if that is not enough.
wget -qO "$work/mesa.pkg.tar.zst" https://github.com/pkgforge-dev/archlinux-pkgs-debloated/releases/download/continuous/mesa-mini-x86_64.pkg.tar.zst
sha256sum "$work/mesa.pkg.tar.zst" # to know later what a release was made with
pacman -U --noconfirm "$work/mesa.pkg.tar.zst"

wget -qO "$work/quick-sharun" "$TOOL"
echo "$TOOL_SHA256  $work/quick-sharun" | sha256sum -c -
chmod +x "$work/quick-sharun"

# The CI gives its own, to keep them from one build to the next.
export CARGO_HOME="${CARGO_HOME:-$work/cargo}" CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$work/target}"
cargo test --locked --release --manifest-path linux/Cargo.toml
cargo build --locked --release --manifest-path linux/Cargo.toml

export APPDIR="$work/AppDir" OUTPATH="$PWD/release" OUTNAME=Poplaxy-x86_64.AppImage
VERSION=$(sed -n 's/.*"version": "\(.*\)".*/\1/p' package.json)
export VERSION
export DESKTOP="$PWD/linux/ch.jrmy.poplaxy.desktop" ICON="$PWD/linux/icon.png"
mkdir -p "$APPDIR/share/poplaxy" "$APPDIR/share/licenses" "$OUTPATH"
cp -R dist/. "$APPDIR/share/poplaxy"
# The licenses of what is bundled have to come with it.
cp LICENSE "$APPDIR/share/licenses/poplaxy"
cp -R /usr/share/licenses "$APPDIR/share/licenses/system"
for crate in "$CARGO_HOME"/registry/src/*/*/; do
  for file in "$crate"LICEN[SC]E*; do
    [ -f "$file" ] && install -Dm644 "$file" "$APPDIR/share/licenses/crates/$(basename "$crate")/$(basename "$file")"
  done
done

POPLAXY_DIST="$APPDIR/share/poplaxy" "$work/quick-sharun" "$CARGO_TARGET_DIR/release/poplaxy"
# shellcheck disable=SC2016 # expanded when the app starts
echo 'POPLAXY_DIST=${SHARUN_DIR}/share/poplaxy' >> "$APPDIR/.env"
cp linux/sandbox.hook "$APPDIR/bin/"
# Starts the app once, to store first the files it opens first: its window comes about a quarter sooner. Needs FUSE.
OPTIMIZE_LAUNCH=1 GTK_A11Y=none dbus-run-session -- "$work/quick-sharun" --make-appimage
