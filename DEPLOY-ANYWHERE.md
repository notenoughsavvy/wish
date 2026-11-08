# Deploy WISH for users on any network

WISH is prepared as one Render web service: it serves the React app, REST API, and Socket.IO from the same HTTPS origin. MongoDB Atlas supplies the shared online database. Phones and PCs will no longer connect to `192.168.x.x` or depend on this PC being on.

## One-time setup

1. Push this workspace to a GitHub repository. Keep the repository private unless you specifically want the source code public. `.env` files, Android build output, local uploads, and local toolchain files are excluded by `.gitignore`.
2. Create a MongoDB Atlas Free cluster and a database user for WISH. In Atlas Network Access, allow the Render service to connect. Render Free uses changing outbound addresses, so Atlas may require the `0.0.0.0/0` access-list entry; protect the database with a unique, strong database-user password and never reuse an account password.
3. In Render, choose **New → Blueprint**, connect the GitHub repository, and let Render read `render.yaml`.
4. When prompted, enter the Atlas connection string as the `MONGODB_URI` secret. Render generates `JWT_SECRET`. Keep both values in Render’s environment settings; do not commit or send them in chat.
5. Wait for the health check at `/api/health` to return `{"status":"ok"}`. The Render service URL is then the WISH website and API.

6. In the Render service environment settings, add `GIPHY_API_KEY` using your GIPHY developer key. The key stays on the server; signed-in WISH users share the GIF search service without entering their own key.
7. For reliable voice rooms across restrictive networks, configure a TURN provider and add its values as `TURN_URLS`, `TURN_USERNAME`, and `TURN_CREDENTIAL`. `TURN_URLS` accepts a comma-separated list of TURN URLs. Keep credentials private.

## Android APK

After Render provides its HTTPS URL, build the Android client with `VITE_API_URL` set to `<Render URL>/api`, then install that newly built APK. The APK must be rebuilt once with the public URL; subsequent backend redeployments do not require an APK update.

## Free-tier limits

Render Free services can sleep after 15 minutes without traffic and may take about a minute to wake for the next request. Their local files are ephemeral, so avatar and message-file uploads need external object storage or a persistent paid disk before relying on them long term. The Free service is suitable to get online for friends to try, but it does not guarantee always-on response times or durable local uploads. [Render Free instance limits](https://render.com/docs/free)
