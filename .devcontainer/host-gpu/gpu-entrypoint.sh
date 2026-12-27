#!/bin/sh
# Entrypoint of the host-gpu Feature, runs as root on every container start. Puts the remote user into the group
# that owns the host's render nodes. A fixed --group-add in runArgs would not do: the group id differs per host.
# Never fatal: without a usable render node Chromium renders on the CPU.
set -u

warn() { echo "gpu-entrypoint: $*" >&2; }

user=$(cat /usr/local/share/relax-gpu/remote-user)
found=0
for node in /dev/dri/renderD*; do
  [ -c "$node" ] || continue
  found=1
  gid=$(stat -c %g "$node")
  [ "$gid" != 0 ] || continue
  group=$(getent group "$gid" | cut -d: -f1)
  if [ -z "$group" ]; then
    group="host-render-$gid"
    groupadd -g "$gid" "$group" || { warn "could not create group $group"; continue; }
  fi
  usermod -aG "$group" "$user" || warn "could not add $user to $group"
done
[ "$found" = 1 ] || warn 'no /dev/dri render node; Chromium renders on the CPU (SwiftShader).'
exit 0
