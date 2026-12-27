#!/bin/sh
# Dev Container Feature of relax (referenced as ./host-gpu in devcontainer.json), runs as root while the image
# builds: what headless Chromium needs to render WebGL on the host GPU instead of SwiftShader (CPU).
set -eux

# Headless Chromium uses the GPU only through ANGLE on Vulkan; the base image has Mesa GL only.
apt-get update
apt-get install -y --no-install-recommends libvulkan1 mesa-vulkan-drivers
rm -rf /var/lib/apt/lists/*

dest=/usr/local/share/relax-gpu
mkdir -p "$dest"
install -m 0755 chromium-gpu.sh gpu-entrypoint.sh "$dest/"
printf '%s\n' "$_REMOTE_USER" > "$dest/remote-user"

# Every Chromium launch (Playwright MCP in every harness, the agent's own Playwright scripts)
# goes through Playwright's binaries, so the GPU flags go there rather than into each caller.
wrapped=0
for bin in "${PLAYWRIGHT_BROWSERS_PATH:?the playwright Feature must be installed before host-gpu}"/chromium-*/chrome-linux*/chrome \
           "$PLAYWRIGHT_BROWSERS_PATH"/chromium_headless_shell-*/chrome-headless-shell-linux*/chrome-headless-shell; do
  [ -x "$bin" ] || continue
  mv "$bin" "$bin.real"
  install -m 0755 "$dest/chromium-gpu.sh" "$bin"
  wrapped=$((wrapped + 1))
done
test "$wrapped" -eq 2
