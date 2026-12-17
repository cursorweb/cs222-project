# Arcade.io

Arcade.io is a browser-based platform for playing two turn-based board games: **Western Checkers** (draughts) and **Chinese Checkers**. You can play hot-seat on one device, or create an invite link and play online with friends. In online games, a Cloudflare Worker holds the authoritative game state and checks every move.

**Live demo:** https://arcade-web-1kh.pages.dev

---

## Contents

- [Features](#features)
- [Architecture](#architecture)
- [Getting started](#getting-started)
- [How to play](#how-to-play)
- [Server API](#server-api)
- [Development commands](#development-commands)
- [Deployment](#deployment)
- [Current state](#current-state)
- [Known limitations](#known-limitations)
- [Team](#team)

---

## Features

- **Two games**
  - **Western Checkers:** 2 players, compulsory captures, multi-jumps, kings, and win detection.
  - **Chinese Checkers:** 2, 3, 4 or 6 players on the 121-hole star board, with single steps, chained jumps, and win detection.
- **Local hot-seat play** with no server required.
- **Online multiplayer** through shareable invite links (`?lobby=CODE`).
- **Server-authoritative rules:** clients send intents and the server validates every move, so clients can't cheat.
- **Lobby management:** pick any vacant seat, reclaim your seat after a disconnect, and (Chinese Checkers) change the player count before the game starts.
- **Spectators**, with a way for them to take over a seat whose player has disconnected.
- **In-game chat and quick reactions**, with rate limiting.

## Architecture

Arcade.io is a TypeScript monorepo with four workspaces:

| Path | Responsibility |
| --- | --- |
| `apps/web` | React + Vite + Tailwind v4 client. Handles presentation, input, and the multiplayer session hook. |
| `apps/realtime` | Cloudflare Worker + Durable Object. Handles the lobby lifecycle, WebSocket sessions, and authoritative game state. |
| `packages/games` | Pure rules and JSON-serializable state for both games. Contains no I/O or framework code. |
| `packages/multiplayer` | Wire protocol, seat and lobby models, and the pure `reduceLobby()` state machine. |

```
 Browser (apps/web)                    Cloudflare (apps/realtime)
┌───────────────────────┐   HTTP / WS   ┌──────────────────────────────┐
│ React UI              │──────────────▶│ Worker: /lobbies, /ws         │
│ useMultiplayer hook   │◀──────────────│ Durable Object (one per lobby)│
└──────────┬────────────┘   snapshots   └──────────────┬───────────────┘
           │                                           │
           └──────────────┬────────────────────────────┘
                          ▼
     packages/games (rules)  +  packages/multiplayer (protocol, reduceLobby)
```

The game rules and lobby logic live in pure, shared packages. The client uses them for local play and the server uses them to validate online play, so both sides always enforce the same rules.

`structure.md` documents ownership boundaries, conventions, and extension points. Read it before making changes.

## Getting started

### Prerequisites

- Node.js 20 or newer (Node 22+ is needed for the smoke-test script)
- npm

### Install and run

```sh
npm install
npm run dev
```

`npm run dev` starts the Vite dev server and the Worker together. Vite proxies `/api` and `/ws` to the Worker at `http://127.0.0.1:8787`, so during development the client uses same-origin URLs.

To run only one side:

```sh
npm run dev:web      # client only (enough for local hot-seat play)
npm run dev:worker   # Worker only
```

To point a local client at a deployed Worker instead, copy `.env.example` to `.env` and set `VITE_REALTIME_URL`. Leave it empty to keep using the dev proxy.

## How to play

**Local:** choose a game and take turns on the same device. Light moves first, from the bottom.

**Online:**

1. Click **Multiplayer** in the header, then **Create**.
2. Share the invite link (a URL ending in `?lobby=CODE`).
3. In the waiting room, players can click **Switch here** to move to any vacant seat. For Chinese Checkers, the host can change the seat count (2/3/4/6) until the game starts. Growing a lobby adds empty colored arms, and occupied seats are never removed.
4. The host starts the game.

**Seats and reconnecting:**

- Your seat token is kept in `sessionStorage`. Refreshing the page reclaims your seat. Opening the link in a new tab joins as a new player.
- If you close the tab, the token is lost and reopening the link makes you a spectator. You can then click **Take seat** on any seat whose player has disconnected, including your old one.
- A connected player's seat can never be taken, and automatic joins only fill vacant seats.

**Chat:** seated players can send messages (up to 200 characters) and reactions. Spectators can only react.

## Server API

| Method and path | Purpose |
| --- | --- |
| `POST /lobbies` with `{ "game": "western-checkers" \| "chinese-checkers", "playerCount"?: 2\|3\|4\|6 }` | Creates a lobby. Returns `{ code, token, lobby }`. |
| `GET /lobbies/:code` | Returns the public lobby snapshot (no seat tokens). |
| `GET /ws?lobby=CODE&token=TOKEN` | Opens the WebSocket for that lobby. |

> The `/api` prefix exists only in development, where Vite strips it before proxying. A deployed client calls `/lobbies` and `/ws` directly, never `/api/lobbies`.

**Client messages:** `join` (optionally with a `seatId` naming a vacant seat or a disconnected player's seat), `move`, `end-turn` (stops a Chinese Checkers jump chain), `start`, `restart`, `leave`, `claim-host`, `set-player-count` (host only, waiting Chinese Checkers lobbies), `chat`, and `react`.

The Durable Object validates every action with `reduceLobby()` and `@arcade/games`, increments the version on game changes, and broadcasts a snapshot tailored to each recipient.

**Chat details:**

- Snapshots keep the last 50 chat entries in their `chat` list.
- Reactions are also pushed immediately as `{ type: "reaction", reaction, seatId }`. `seatId` is `null` for spectators, and spectator reactions are not logged.
- Chat never changes `version`.
- Each connection is rate-limited to 5 messages per 5 seconds and 6 reactions per 3 seconds.

Idle lobbies expire after `LOBBY_TTL_HOURS` (default 24) through a Durable Object alarm.

## Development commands

```sh
npm run typecheck
npm test
npm run build
npm run smoke --workspace @arcade/realtime   # with the Worker running
```

## Deployment

Deployment is manual and uses two independent Cloudflare resources:

| Resource | Holds | Production | Preview |
| --- | --- | --- | --- |
| Worker + Durable Object | Lobby state, WebSocket sessions, move validation | `arcade-realtime` | `arcade-realtime-dev` |
| Pages site | React client (`apps/web/dist`) | project `arcade-web` | same project, branch `preview` |

Important notes:

- `VITE_REALTIME_URL` is baked into the JavaScript at **build time**, so set it before `vite build`.
- Wrangler 4 is a root dev dependency. Log in once with `npx wrangler login` if needed.
- Free-plan Durable Objects must use SQLite. `apps/realtime/wrangler.toml` already uses `new_sqlite_classes`.

### One-time setup

```powershell
# Skip if the project already exists.
npx wrangler pages project create arcade-web --production-branch main
```

Pages names are global. Because `arcade-web` was taken, Cloudflare assigned `arcade-web-1kh.pages.dev`, which can't be renamed. Preview aliases build on it (`https://preview.arcade-web-1kh.pages.dev`). Worker URLs use the account's `workers.dev` subdomain, e.g. `https://arcade-realtime-dev.coder100.workers.dev`.

### Preview (test a branch safely)

The preview Worker and Pages branch have different names from production, so they can't overwrite it.

1. Deploy the preview Worker and copy the URL it prints:
   ```powershell
   npm run deploy:preview:worker
   ```
2. Put that URL in `apps/web/.env.preview` (only needed once). For this account it is already:
   ```
   VITE_REALTIME_URL=https://arcade-realtime-dev.coder100.workers.dev
   ```
3. Build against that URL and deploy the Pages preview:
   ```powershell
   npm run deploy:preview:web
   ```
4. Open `https://preview.arcade-web-1kh.pages.dev`, click **Multiplayer → Create**, open the invite link in another browser or incognito window, and test moving and the guest's **Leave game** button.

After the first setup, redeploy both with `npm run deploy:preview`. View logs with `npx wrangler tail arcade-realtime-dev`. Build without deploying with `npm run build:preview`.

**Removing the preview:** run `npx wrangler delete arcade-realtime-dev`. Only delete the Pages project (`npx wrangler pages project delete arcade-web`) while it is still preview-only, because that removes *all* its deployments. A branch's latest deployment can't be deleted by itself. Older ones can be removed with `npx wrangler pages deployment list --project-name arcade-web` and `npx wrangler pages deployment delete <id>`.

### Production

Only deploy production once the branch is merged to `main`. Do **not** run the bare `deploy:worker` / `deploy:web` scripts while testing a preview.

```powershell
# Windows PowerShell (use the same shell for the build):
$env:VITE_REALTIME_URL = "https://arcade-realtime.coder100.workers.dev"
npm run deploy:worker
npm run deploy:web
```

On macOS/Linux, use `export VITE_REALTIME_URL=https://arcade-realtime.coder100.workers.dev`.

Production URLs:

- Client: https://arcade-web-1kh.pages.dev
- Worker: https://arcade-realtime.coder100.workers.dev

## Current state

| Area | Status |
| --- | --- |
| Western Checkers rules | Complete: compulsory captures, multi-jumps, kings, win detection |
| Chinese Checkers rules | Complete for 2/3/4/6 players: steps, chained jumps, win detection; vacant seats are skipped when advancing turns |
| Local hot-seat play | Working |
| Online lobbies, seats, reconnect, spectators | Working |
| Chat and reactions | Working |
| Deployment | Live on Cloudflare (manual deploys) |

## Known limitations

- **No accounts.** Identity is a per-tab seat token in `sessionStorage`. Closing the tab loses it; you can only get back in by taking your old seat while it shows as disconnected.
- **Lobbies are temporary.** Idle lobbies expire after 24 hours by default, and there is no game history.
- **Player limits.** Western Checkers is 2 players only. Chinese Checkers is limited to 2, 3, 4 or 6 players by the six-arm board.
- **Manual deployment.** There is no CI/CD pipeline; deploys are run by hand with Wrangler.
- **Development-only `/api` prefix.** Deployed clients must call the Worker directly.

## Team

| Name | Primary role | Main contributions |
| --- | --- | --- |
| **Jerry** | Frontend | `apps/web`: React board interfaces for both games, the WebSocket client and multiplayer session hook, and reactive UI updates from server snapshots. |
| **Akshay** | Backend state and persistence | `apps/realtime`: Durable Object storage (SQLite-backed) for authoritative lobby and game state, and idle-lobby expiry through Durable Object alarms. |
| **Ben** | Sessions and player identity | `packages/multiplayer`: seat tokens, reconnecting and reclaiming seats, spectators, host claiming, and the `reduceLobby()` lobby state machine. |
| **Emir** | UX and interface design | Interface layouts, the waiting-room and seat-selection flow, and the early interaction prototype used to judge how complex the build would be. |

The original plan used Socket.io, a Supabase (PostgreSQL) database for move history, and full user accounts. During development the team moved to Cloudflare Workers with Durable Objects. That gave native WebSockets and built-in authoritative state, and per-tab seat tokens replaced accounts. Each member's role shifted to the matching part of the new architecture.
