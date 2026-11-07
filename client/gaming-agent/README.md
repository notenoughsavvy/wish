# WISH Gaming Companion (Windows)

The companion reads local Windows hardware counters and the foreground game window, then exposes them only to the browser on `127.0.0.1:43721`. It reports the game process session length. WISH shares readings and game status with accepted friends only after you enable sharing in Gaming Analysis. Stop the companion with Ctrl+C, or turn sharing off in the app.

From the `client` folder, run `npm run gaming-agent`. Keep it running while you want local hardware readings. NVIDIA GPU temperature and VRAM are available when `nvidia-smi` is installed; other readings depend on Windows counter support. Unsupported values remain unavailable.

For actual in-game FPS, install [PresentMon](https://github.com/GameTechDev/PresentMon/releases/latest), then run `npm run gaming-agent:admin` and accept the Windows UAC prompt. PresentMon reads frame presentation events; the browser's own refresh rate is never used as a substitute. If capture is blocked or unsupported, FPS stays unavailable.
