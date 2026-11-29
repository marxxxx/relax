#!/bin/sh
# Entrypoint of .adw/image/Dockerfile. Puts the agent user into the group that owns the host's render
# nodes, then runs the base image's entrypoint. compose group_add would not do: the base
# entrypoint drops to the user with gosu, which keeps only the groups listed in /etc/group.
set -eu

if [ "$(id -u)" = 0 ]; then
  found=0
  for node in /dev/dri/renderD*; do
    [ -c "$node" ] || continue
    found=1
    gid=$(stat -c %g "$node")
    [ "$gid" != 0 ] || continue
    group=$(getent group "$gid" | cut -d: -f1)
    if [ -z "$group" ]; then
      group="host-render-$gid"
      groupadd -g "$gid" "$group"
    fi
    usermod -aG "$group" "$APP_USER"
  done
  if [ "$found" = 0 ]; then
    echo "gpu-entrypoint: no /dev/dri render node; Chromium renders on the CPU (SwiftShader)." >&2
  fi
fi

exec /usr/local/bin/entrypoint.sh "$@"
