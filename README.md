# Arcade.io

Small TypeScript starter for Arcade.io, beginning with Western Checkers and Chinese Checkers.

## Structure

- `apps/web` — React + Vite client
- `apps/realtime` — Cloudflare Worker and Durable Object entrypoint
- `packages/games` — shared TypeScript game identifiers and starter models

## Getting started

Requires Node.js 20 or newer.

```sh
npm install
npm run dev
```

The Worker can be run separately with `npm run dev:worker`. Its Socket.IO server integration is intentionally a next step: Cloudflare Durable Objects expose WebSockets, while Socket.IO requires a Socket.IO protocol server. The community `socket.io-serverless` adapter is listed as the intended integration point; it currently supports WebSocket transport only. See its [limitations](https://github.com/jokester/socket.io-serverless#limitations).

## Game status

- Western Checkers: playable locally for two players, with compulsory captures, multi-jumps, kings, win detection, and white moving first from the bottom.
- Chinese Checkers: playable locally for two players, with the 121-hole star board, steps, chained jumps, win detection, and white moving first from the bottom.
