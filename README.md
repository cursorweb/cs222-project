# Arcade.io

Small TypeScript starter for Arcade.io, beginning with Western Checkers and Chinese Checkers.

## Structure

- `apps/web` — React + Vite client
- `apps/realtime` — Cloudflare Worker and Durable Object lobby server
- `packages/games` — shared TypeScript game state and rules
- `packages/multiplayer` — shared lobby protocol, seat models, and the pure lobby reducer

## Getting started

Requires Node.js 20 or newer.

```sh
npm install
npm run dev
```

Local play works without the server. To run the realtime backend separately:

```sh
npm run dev:worker     # http://127.0.0.1:8787
npm run smoke --workspace @arcade/realtime   # with the worker running
```

The smoke script uses Node's global `WebSocket`, so it needs Node 22 or newer.

The Worker currently exposes:

- `POST /lobbies` with `{ "game": "western-checkers" | "chinese-checkers", "playerCount"?: 2|3|4|6 }` → `{ code, token, lobby }`
- `GET /lobbies/:code` → public lobby snapshot
- `GET /ws?lobby=CODE&token=TOKEN` → WebSocket connection for that lobby

Clients send `join`, `move`, `start`, `restart`, `leave`, and `claim-host` messages. The Durable Object owns the authoritative game state, validates each move with `packages/games`, and broadcasts the resulting state. Idle lobbies expire after `LOBBY_TTL_HOURS` (default 24) and are deleted via a Durable Object alarm. The React client is not yet wired to these endpoints; it still plays locally.

## Game status

- Western Checkers: playable locally for two players, with compulsory captures, multi-jumps, kings, win detection, and white moving first from the bottom.
- Chinese Checkers: playable locally for two players, with the 121-hole star board, steps, chained jumps, win detection, and white moving first from the bottom.
