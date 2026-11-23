# Arcade.io

TypeScript monorepo for two turn-based board games: Western Checkers and Chinese Checkers. Play locally hot-seat, or create an invite link and play online through a Cloudflare Worker with authoritative state.

## Structure

| Path | Responsibility |
| --- | --- |
| `apps/web` | React + Vite + Tailwind v4 client. Presentation, input, and the multiplayer session hook. |
| `apps/realtime` | Cloudflare Worker + Durable Object. Lobby lifecycle, WebSocket sessions, authoritative game state. |
| `packages/games` | Pure rules and JSON-serializable state for both games. No I/O or framework code. |
| `packages/multiplayer` | Wire protocol, seat/lobby models, and the pure `reduceLobby()` state machine. |
| `structure.md` | Ownership boundaries, conventions, and extension points for contributors and AI agents. |

See `structure.md` before making changes — it documents which layer owns which decisions.

## Getting started

Requires Node.js 20 or newer (Node 22+ for the smoke script).

```sh
npm install
npm run dev
```

`npm run dev` starts Vite and the Worker together. The Vite dev server proxies `/api` and `/ws` to `http://127.0.0.1:8787`, so the client uses same-origin URLs during development. To run only one side:

```sh
npm run dev:web
npm run dev:worker
```

Local hot-seat play needs no server. Click **Multiplayer** in the header to create or join an online lobby; the invite link is a URL with `?lobby=CODE`. Your seat token is stored in `sessionStorage`, so refreshing the page reclaims your seat while opening the link in another tab gets a new seat for a new player.

In the waiting room you can pick any vacant seat ("Switch here") instead of taking the first free one. For Chinese Checkers, the host can also change the seat count (2/3/4/6) at any time before starting — growing a 2-player lobby to 6 appends empty colored arms; occupied seats are never removed. The six-arm board caps Chinese Checkers at 6 players.

## Server API

- `POST /lobbies` with `{ "game": "western-checkers" | "chinese-checkers", "playerCount"?: 2|3|4|6 }` → `{ code, token, lobby }`
- `GET /lobbies/:code` → public lobby snapshot (no seat tokens)
- `GET /ws?lobby=CODE&token=TOKEN` → WebSocket for that lobby

The `/api` prefix exists only in development, where Vite proxies `/api/*` to the Worker and strips it. A deployed client talks to the Worker directly at `/lobbies` and `/ws` — never `/api/lobbies`.

Clients send `join` (optionally with a `seatId`), `move`, `start`, `restart`, `leave`, `claim-host`, and `set-player-count` (host-only, waiting Chinese lobbies) messages. The Durable Object validates every action with `reduceLobby()`/`@arcade/games`, increments the version, and broadcasts a per-recipient snapshot. Idle lobbies expire after `LOBBY_TTL_HOURS` (default 24) via a Durable Object alarm.

## Commands

```sh
npm run typecheck
npm test
npm run build
npm run smoke --workspace @arcade/realtime   # with the worker running
```

## Deployment

Deployment is manual. There are two independent resources: a Worker (lobby authority) and a Pages site (the React client). `VITE_REALTIME_URL` is baked into the client at build time, so it must be correct *before* `vite build`.

### Preview (use this for testing a branch)

The preview resources have separate names, so they cannot overwrite production: Worker `arcade-realtime-dev`, Pages deployment on branch `preview` at `https://preview.arcade-web.pages.dev`.

1. Deploy the preview Worker and copy the URL it prints:

   ```sh
   npm run deploy:preview:worker
   ```

2. Paste that URL into `apps/web/.env.preview` (once):

   ```
   VITE_REALTIME_URL=https://arcade-realtime-dev.<your-subdomain>.workers.dev
   ```

3. Build against that URL and deploy the Pages preview:

   ```sh
   npm run deploy:preview:web
   ```

Or run both steps at once with `npm run deploy:preview` after filling in `.env.preview`.

To delete the preview later: `npx wrangler pages deployment list --project-name arcade-web` then `npx wrangler pages deployment delete <id>`, and `npx wrangler delete arcade-realtime-dev`.

### Production

```sh
# Unix:
export VITE_REALTIME_URL=https://arcade-realtime.<your-subdomain>.workers.dev
# Windows PowerShell:
$env:VITE_REALTIME_URL = "https://arcade-realtime.<your-subdomain>.workers.dev"

npm run deploy:worker
npm run deploy:web
```

`npm run deploy:web` builds the client and deploys `apps/web/dist` to the `arcade-web` Cloudflare Pages project. Copy `.env.example` to `.env` for local overrides; leave the variable empty to keep using the Vite dev proxy.

## Game status

- Western Checkers: two players, compulsory captures, multi-jumps, kings, win detection, light moves first from the bottom.
- Chinese Checkers: 2/3/4/6 players on the 121-hole star board, steps, chained jumps, win detection, light moves first from the bottom. Vacant seats are skipped when advancing turns.
