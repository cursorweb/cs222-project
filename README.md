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

- Western Checkers: initial board and shared model are in place; legal move rules are not yet implemented.
- Chinese Checkers: registered as a game type; board geometry and rules are not yet implemented.
