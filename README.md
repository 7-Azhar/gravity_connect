# Gravity Remote

Gravity Remote lets a phone on the same WiFi control this Windows PC with a trackpad, keyboard, and virtual gamepad.

This project is designed for personal LAN use. Do not expose port `9000` directly to the public internet.

## Requirements

- Windows PC
- Node.js
- ViGEmBus installed if you want Xbox controller emulation
- Phone and PC connected to the same WiFi

## First-Time Setup

Install dependencies:

```bash
cd client
npm install

cd ../server
npm install
```

Create a local server config:

```bash
cd server
copy .env.example .env
```

Edit `server/.env` and replace `ACCESS_TOKEN` with a long random value. Example:

```env
PORT=9000
ACCESS_TOKEN=my-long-private-token
REQUIRE_TOKEN=true
ALLOWED_ORIGINS=
```

## Run For Personal Use

Build the phone UI:

```bash
cd client
npm run build
```

Start the Windows control server:

```bash
cd ../server
npm start
```

The server prints a QR code. Scan it with your phone. The QR URL includes the access token once, and the client stores it in local storage.

## Development

Run the server:

```bash
cd server
npm run dev
```

Run the Vite dev client:

```bash
cd client
npm run dev
```

The Vite dev server proxies Socket.IO traffic to `http://localhost:9000`.

## Safety Notes

- Keep this on trusted WiFi only.
- Keep `REQUIRE_TOKEN=true`.
- Do not commit `server/.env`.
- Windows Firewall may ask whether to allow Node.js on private networks.
- Only one person should actively control the PC at a time. The app now rejects unauthenticated sockets, but it is still a local personal tool rather than a multi-user cloud service.
