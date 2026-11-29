#!/bin/sh
# Installed by .adw/image/Dockerfile in place of Playwright's Chromium binaries (the originals are
# <name>.real). With a usable render node, ANGLE renders on the host GPU through Mesa Vulkan;
# without one, Chromium starts unchanged (SwiftShader).
for node in /dev/dri/renderD*; do
  if [ -r "$node" ] && [ -w "$node" ]; then
    exec "$0.real" --use-angle=vulkan --enable-features=Vulkan --disable-vulkan-surface \
      --ignore-gpu-blocklist "$@"
  fi
done
exec "$0.real" "$@"
