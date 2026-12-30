#!/bin/sh
# Starts an AppImage on a virtual screen, and fails unless it draws its page: a file that builds may still not open.
# Usage: try-appimage.sh FILE PICTURE. Needs xvfb, dbus and ImageMagick.
set -eu
SECONDS_TO_START=60
COLORS=100 # a window without its page has a handful of them

if [ -z "${INSIDE:-}" ]; then
  home=$(mktemp -d) # not the data of whoever runs it
  export INSIDE=1 HOME="$home" XDG_RUNTIME_DIR="$home" GDK_BACKEND=x11 GTK_A11Y=none
  unset WAYLAND_DISPLAY XDG_DATA_HOME XDG_CACHE_HOME XDG_CONFIG_HOME
  exec xvfb-run -a -s '-screen 0 1280x800x24' dbus-run-session -- "$0" "$@"
fi

"$1" &
app=$!
trap 'kill "$app" 2>/dev/null || true' EXIT
for _ in $(seq "$SECONDS_TO_START"); do
  sleep 1
  kill -0 "$app" || { echo 'It closed by itself.'; exit 1; }
  import -window root "$2"
  colors=$(identify -format %k "$2")
  if [ "$colors" -gt "$COLORS" ]; then
    sleep 3 # it may still crash right after
    kill -0 "$app"
    import -window root "$2"
    echo "It starts: $colors colors."
    exit 0
  fi
done
echo "Nothing on the screen after $SECONDS_TO_START s: $colors colors."
exit 1
