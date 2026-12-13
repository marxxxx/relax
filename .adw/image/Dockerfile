# relax's agent image, built by .adw/compose.yml: the ai-dev-workflow image plus what headless
# Chromium needs to render WebGL on the host GPU instead of SwiftShader (CPU). The launchers
# rebuild it on the newest base image on every start; see .adw/README.md, section 7.
ARG BASE_IMAGE=marxx/ai-dev-workflow:node-latest
FROM ${BASE_IMAGE}

# Headless Chromium uses the GPU only through ANGLE on Vulkan; the base image has Mesa GL only.
RUN set -eux; \
    apt-get update; \
    apt-get install -y --no-install-recommends libvulkan1 mesa-vulkan-drivers; \
    rm -rf /var/lib/apt/lists/*

# Every Chromium launch (Playwright MCP in every harness, the agent's own Playwright scripts) goes
# through Playwright's binaries, so the GPU flags go there rather than into each caller.
COPY chromium-gpu.sh /usr/local/lib/relax-gpu/chromium-gpu.sh
RUN set -eux; \
    wrapped=0; \
    for bin in "$PLAYWRIGHT_BROWSERS_PATH"/chromium-*/chrome-linux*/chrome \
               "$PLAYWRIGHT_BROWSERS_PATH"/chromium_headless_shell-*/chrome-headless-shell-linux*/chrome-headless-shell; do \
      [ -x "$bin" ] || continue; \
      mv "$bin" "$bin.real"; \
      install -m 0755 /usr/local/lib/relax-gpu/chromium-gpu.sh "$bin"; \
      wrapped=$((wrapped + 1)); \
    done; \
    test "$wrapped" -eq 2

COPY gpu-entrypoint.sh /usr/local/bin/gpu-entrypoint.sh
RUN chmod 0755 /usr/local/bin/gpu-entrypoint.sh
ENTRYPOINT ["/usr/local/bin/gpu-entrypoint.sh"]
CMD ["bash"]
