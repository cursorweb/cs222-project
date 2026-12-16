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

Local hot-seat play needs no server. Click **Multiplayer** in the header to create or join an online lobby; the invite link is a URL with `?lobby=CODE`. Your seat token is stored in `sessionStorage`, so refreshing the page reclaims your seat while opening the link in another tab gets a new seat for a new player. Closing the tab loses that token; reopening the link then shows you as a spectator, and you can click **Take seat** on any seat whose player has disconnected (including your old one) to keep playing. A connected player's seat can never be taken, and automatic joins only fill vacant seats.

In the waiting room you can pick any vacant seat ("Switch here") instead of taking the first free one. For Chinese Checkers, the host can also change the seat count (2/3/4/6) at any time before starting — growing a 2-player lobby to 6 appends empty colored arms; occupied seats are never removed. The six-arm board caps Chinese Checkers at 6 players.

## Server API

- `POST /lobbies` with `{ "game": "western-checkers" | "chinese-checkers", "playerCount"?: 2|3|4|6 }` → `{ code, token, lobby }`
- `GET /lobbies/:code` → public lobby snapshot (no seat tokens)
- `GET /ws?lobby=CODE&token=TOKEN` → WebSocket for that lobby

The `/api` prefix exists only in development, where Vite proxies `/api/*` to the Worker and strips it. A deployed client talks to the Worker directly at `/lobbies` and `/ws` — never `/api/lobbies`.

Clients send `join` (optionally with a `seatId`, which may name a vacant seat or one whose player has disconnected), `move`, `end-turn` (stop a Chinese Checkers jump chain), `start`, `restart`, `leave`, `claim-host`, `set-player-count` (host-only, waiting Chinese lobbies), `chat`, and `react` messages. The Durable Object validates every action with `reduceLobby()`/`@arcade/games`, increments the version for game changes, and broadcasts a per-recipient snapshot.

**Chat:** seated players can send messages (up to 200 characters) and quick reactions; spectators can only react. Lobbies keep the last 50 chat entries in the snapshot's `chat` list. Reactions are also pushed immediately as `{ type: "reaction", reaction, seatId }` events (`seatId` is `null` for spectators, whose reactions are not logged). Chat never changes `version`, and each connection is rate-limited (5 messages per 5 s, 6 reactions per 3 s). Idle lobbies expire after `LOBBY_TTL_HOURS` (default 24) via a Durable Object alarm.

## Commands

```sh
npm run typecheck
npm test
npm run build
npm run smoke --workspace @arcade/realtime   # with the worker running
```

## Deployment

Deployment is manual. There are two independent resources:

| Resource | Holds | Production name | Preview name |
| --- | --- | --- | --- |
| Cloudflare Worker + Durable Object | Lobby state, WebSocket sessions, move validation | `arcade-realtime` | `arcade-realtime-dev` |
| Cloudflare Pages site | React client (`apps/web/dist`) | project `arcade-web` | same project, branch `preview` |

`VITE_REALTIME_URL` is baked into the JavaScript at **build time**, so it must be set before `vite build`. The Worker serves `/lobbies` and `/ws`; `/api` is only a Vite dev-proxy prefix.

Wrangler 4 is a root dev dependency. One-time login if needed: `npx wrangler login`. Free-plan Durable Objects must use SQLite — `apps/realtime/wrangler.toml` already uses `new_sqlite_classes`.

### One-time setup

```powershell
# Skip if the project already exists.
npx wrangler pages project create arcade-web --production-branch main
```

Pages assigns a **global** `<project>.pages.dev` name. If that name is taken, Cloudflare appends a random suffix — this account got `arcade-web-1kh.pages.dev`, which cannot be renamed. Preview aliases hang off that: `https://preview.arcade-web-1kh.pages.dev`. The `coder100` subdomain belongs to `workers.dev`, so Worker URLs look like `https://arcade-realtime-dev.coder100.workers.dev`.

### Preview (test a branch safely)

The preview Worker and Pages branch use different names from production, so they cannot overwrite it.

1. Deploy the preview Worker. It prints its URL — copy it:

   ```powershell
   npm run deploy:preview:worker
   ```

2. Paste that URL into `apps/web/.env.preview` (only needed once). For this account it is already:

   ```
   VITE_REALTIME_URL=https://arcade-realtime-dev.coder100.workers.dev
   ```

3. Build against that URL and deploy the Pages preview:

   ```powershell
   npm run deploy:preview:web
   ```

4. Open `https://preview.arcade-web-1kh.pages.dev`, click **Multiplayer → Create**, open the invite link in another browser/incognito window, and test moving and the guest's **Leave game** button.

After the first setup, redeploy both with one command:

```powershell
npm run deploy:preview
```

Logs: `npx wrangler tail arcade-realtime-dev`. To rebuild without deploying, use `npm run build:preview`.

To delete the preview: `npx wrangler delete arcade-realtime-dev`, and `npx wrangler pages project delete arcade-web` — only while the project is still preview-only, since deleting the project removes *all* its deployments. The latest deployment of a branch cannot be deleted individually; older ones can via `npx wrangler pages deployment list --project-name arcade-web` and `npx wrangler pages deployment delete <id>`.

### Production

Do this only when the branch is ready on `main`. Do **not** run the bare `deploy:worker` / `deploy:web` scripts while testing preview.

```powershell
# Windows PowerShell (same shell as the build):
$env:VITE_REALTIME_URL = "https://arcade-realtime.coder100.workers.dev"
npm run deploy:worker
npm run deploy:web
```

Unix equivalent: `export VITE_REALTIME_URL=https://arcade-realtime.coder100.workers.dev`.

Production URLs: `https://arcade-realtime.coder100.workers.dev` and `https://arcade-web-1kh.pages.dev`. Running `npm run deploy:web` after setting the env var builds the client and deploys `apps/web/dist` to the `arcade-web` Pages project. For local overrides, copy `.env.example` to `.env`; leave the variable empty to keep using the Vite dev proxy.

## Game status

- Western Checkers: two players, compulsory captures, multi-jumps, kings, win detection, light moves first from the bottom.
- Chinese Checkers: 2/3/4/6 players on the 121-hole star board, steps, chained jumps, win detection, light moves first from the bottom. Vacant seats are skipped when advancing turns.
