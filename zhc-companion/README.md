# ZHC Companion

Local project companion for the repositories under `D:\zhc`.

## What it does

- Lists local projects under the configured workspace root.
- Browses folders and previews text files.
- Scans common Python and Node route patterns to surface callable APIs.
- Proxies API calls from the mobile app to local services.
- Shows recent changed files and supports simple local reminder notifications.

## Run the local server

```powershell
cd D:\zhc\zhc-companion\server
npm start
```

The server listens on `http://0.0.0.0:4788` by default.

## Run the mobile app

```powershell
cd D:\zhc\zhc-companion\mobile
npm install
npm start
```

Open it with Expo Go on Android/iOS, or press `w` in the Expo terminal for a web preview.

If you use a physical phone, make sure the phone and this computer are on the same network, then set the server URL in the app to this computer's LAN IP, for example:

```text
http://192.168.1.23:4788
```

