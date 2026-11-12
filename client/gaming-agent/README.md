# Mainstream Gaming Companion for Windows

The companion reads PC hardware metrics and the active game on this Windows computer. It serves readings only over the local loopback interface at `127.0.0.1:43721`; the Mainstream web app connects after you click **Connect to companion**.

## Download and connect

1. In Mainstream, open **Gaming Analysis** and download the Windows companion ZIP.
2. Extract the ZIP and run `Mainstream-Gaming-Companion.exe`. Leave it running while you want live readings.
3. Return to Mainstream, click **Connect to companion**, and allow Loopback or Local Network access if your browser asks.
4. Turn on **Share my device and gaming stats** only if you want accepted friends to see your details.

The ZIP includes Intel PresentMon 2.6.0 as `PresentMon.exe`, so FPS capture does not require a separate download. If FPS capture is blocked, close the normal companion and run `Run FPS as Administrator.cmd` from the extracted folder, then accept the Windows UAC prompt. Keep it running while the game is open.

FPS is calculated from PresentMon frame presentation events for the detected foreground game. The app does not substitute browser refresh rate for game FPS. If PresentMon cannot capture the game, FPS remains unavailable. GPU usage, temperature, and VRAM readings require an NVIDIA GPU and `nvidia-smi`; CPU, memory, and processor details are reported from Windows.

The bundled PresentMon binary is licensed under MIT by Intel Corporation. See `PresentMon-LICENSE.txt` in the ZIP.

## Privacy and access

The companion binds only to `127.0.0.1`, allows the deployed Mainstream origin and local development origins, and exposes only `/health` and `/metrics`. Live details go to Mainstream friends only when the sharing switch is on. You can turn sharing off at any time.
