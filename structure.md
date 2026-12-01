# Structure

Guidance for contributors and AI agents working in this repo. (Renamed from `AGENTS.md`.)

## What this repo is

Arcade.io is a TypeScript monorepo for two turn-based board games — Western Checkers and Chinese Checkers. Local hot-seat play works without a server; online play uses an authoritative Cloudflare Worker + Durable Object backend.

## The key split: rules vs. authority

These two packages exist for different reasons, and keeping them apart is the central design decision:

| | `packages/games` | `apps/realtime` |
| --- | --- | --- |
| Answers | *"Is this move legal, and what is the resulting board?"* | *"Who may move now, is this stale, and who else must hear about it?"* |
| Nature | Pure functions over JSON state. No I/O. | Thin adapter: HTTP, WebSockets, storage, alarms. |
| Runs in | The browser (for highlighting) **and** the Worker (for validation). | The Cloudflare edge only. |
| Trusted? | Rules are trusted by both sides. | The only authority for match state. |

Why both are needed:

- The browser must compute legal moves locally for responsive highlighting — but it may only send a move *intent*, never mutate server state.
- The server must re-check every move independently — a browser can be modified, so client state is never authoritative.
- If the rules lived only in the Worker, the UI would need a round trip per highlight. If they lived only in the UI, the server could not validate anything.
- A Durable Object gives one serialized, persistent state machine per invite code — no database or message queue is needed at this scale.

## Layout

| Path | Responsibility |
| --- | --- |
| `apps/web/` | React + Vite + Tailwind v4 client. Presentation, input, local play, `useMultiplayer` session hook. |
| `apps/realtime/` | Cloudflare Worker (`src/index.ts`) and Durable Object (`src/LobbyActor.ts`). Lobby lifecycle, sockets, authoritative state. |
| `packages/games/` | Pure rules and state models: legal moves, move application, game factories. |
| `packages/multiplayer/` | Wire protocol, seat/lobby models, and pure `reduceLobby()` state machine. Depends only on `@arcade/games`. |
| `docs/` | Team notes. |
| Root `package.json` | npm workspaces, build/test/typecheck/deploy scripts, Jest config. |

## Two programs, two libraries

One frontend, one backend — the other two entries are not services. They have no port, no process, and no deployment; they are plain TypeScript imported by whichever program needs them.

```
  apps/web  ───── WebSocket / HTTP ─────>  apps/realtime
  frontend · browser                       backend · Cloudflare edge
  screen, clicks, local play               one Durable Object per lobby
                                           owns the shared match
       │                                         │
       └────────────── imports ──────────────────┘
                              │
                 ┌────────────┴────────────┐
          packages/multiplayer       packages/games
          message shapes             legal moves + applyGameMove
          + lobby decisions          + board/state models
                 │
                 └── calls games (lobby decisions sit on top of rules)
```

| Piece | Runs where | Owns |
| --- | --- | --- |
| `apps/web` | browser | what the player sees and clicks; local hot-seat play |
| `apps/realtime` | Cloudflare edge | the one shared match: seats, turns, versions, persistence |
| `packages/multiplayer` | shared by both | the wire format and every lobby decision (`reduceLobby()`) |
| `packages/games` | shared by both | the rules: legal moves, applying moves, game state |

Why libraries rather than putting everything in the two apps: both programs need the same definitions. The browser needs the rules to highlight legal moves without a round trip; the backend needs them to reject illegal ones. The browser needs the message types to talk to the socket; the backend needs `reduceLobby()` to decide what to do with them. As libraries, there is one definition of each instead of two copies that can drift.

Why two libraries rather than one: `games` knows nothing about lobbies, seats, or tokens — only boards and moves. `multiplayer` knows nothing about capture rules or hole geometry — only who may act and what everyone sees. Adding a game touches `games`; adding a lobby feature touches `multiplayer`.

## A move, end to end

1. The browser derives candidate moves from the authoritative snapshot with `getGameLegalMoves(state)` and highlights them. It does **not** apply the move locally.
2. The player clicks a target; the client sends `{ type: "move", move, expectedVersion }` with its seat token.
3. `LobbyActor` matches the token to a socket, checks it against `sessions`, and calls `reduceLobby()`.
4. The reducer checks status, seat/turn ownership, and `expectedVersion`, then calls `applyGameMove()` from `@arcade/games`. Illegal moves throw and become an `error` message.
5. On success the reducer increments `version`, skips vacant colors when advancing the turn, and returns a new lobby.
6. The actor persists it, sets the expiry alarm, and broadcasts `publicView(lobby, token)` — a per-recipient copy with `isYou` set only on that socket's seat and no tokens anywhere.

Local play bypasses the Worker entirely: `useLocalGame` calls `@arcade/games` directly.

## Ownership boundaries (important)

- **`packages/games`**: pure functions over JSON-serializable state. `apply...Move` returns new state and throws on illegal moves. Never add network, storage, or React code here.
- **`packages/multiplayer`**: all lobby decisions live in `reduceLobby()`. No Cloudflare types, no browser APIs. Both client and server may import its types; only the server runs the reducer.
- **`apps/realtime`**: thin adapter. Routes HTTP/WS, persists lobby JSON, sets expiry alarms, broadcasts `publicView()` snapshots. Do not implement game rules here — call the reducer.
- **`apps/web`**: computes legal moves locally from authoritative state for highlighting, but sends only a move *intent* to the server. Never apply a move locally to state that came from the server.

## How to review changes without reading everything

Review in dependency order — each layer explains the next one:

1. `packages/games` — the rules. Read the state interface plus the legal-move and apply-move functions. These are pure functions, so their tests are the source of truth for game correctness.
2. `packages/multiplayer/src/protocol.ts` — every message the client may send and the server may return. A new feature usually starts here.
3. `packages/multiplayer/src/lobby.ts` — `reduceLobby()`, the only place lobby decisions happen. Find the `case` for the action you're reviewing, then read its tests in `packages/multiplayer/test/lobby.test.ts`.
4. `apps/realtime/src/LobbyActor.ts` — plumbing only: socket → reducer → `publicView()` → broadcast → persistence. There should be no game rules here.
5. `apps/web/src/ui/hooks/useMultiplayer.ts` — the client bridge. Its file comment lists its four jobs; review connection lifecycle and derived UI state separately.
6. `apps/web/src/ui/App.tsx` and `components/` — presentation. `GameSession` in `session.ts` is the contract both `useLocalGame` and `useMultiplayer` implement.

High-signal questions to ask of any diff:

- Does any client code apply a move to server-owned state locally? It must not — only send an intent.
- Does every change go through `reduceLobby()`, so versions, broadcasts, and expiry stay in sync?
- Are tokens kept out of snapshots and logs, and are seat permissions checked server-side?
- Did `npm run typecheck`, `npm test`, and `npm run build` pass? For networking changes, also run the smoke script with the worker up.

## Lobby rules

- `createLobby()` assigns the creator to seat 0 (light). Other sockets claim the first vacant seat unless they pass `seatId`.
- **Choosing a seat**: `join` may include `seatId`. A new token claiming a taken or nonexistent seat gets `seat-taken` / `invalid-seat`. A player already seated can switch to another vacant seat while the lobby is `waiting`; the host seat moves with them. After `start`, seat changes are rejected with `seats-locked`.
- **Changing player count**: the host may send `set-player-count` while `waiting`. Only Chinese Checkers supports it (`2 | 3 | 4 | 6`); the six-arm star board makes 6 the maximum. The colors form a stable prefix (`light, dark, red, blue, green, yellow`), so changing the count appends or removes trailing seats. Removing an occupied seat is rejected with `occupied-seat`; non-hosts get `not-host`, and started games get `seats-locked`. No board is rebuilt until `start`/`restart` consumes the new count.
- Disconnect keeps the seat reserved; reconnecting with the same token reclaims it. `leave` frees it. Each browser tab keeps its own token in `sessionStorage` (survives refresh, not shared with other tabs), so several people can join from the same browser. Every new socket gets a snapshot immediately, even when its `join` is a no-op. Host can start/restart; vacant colors are skipped when advancing turns and can never be declared the winner.
- Idle lobbies expire after `LOBBY_TTL_HOURS` (default 24) via a Durable Object alarm.

Never include seat tokens in `publicView()` snapshots. Server logs may show only the first six characters of a token (`shortToken()` in `apps/realtime/src/log.ts`) so you can tell players apart without exposing a usable credential. All server lines use the same `[lobby CODE] event key=value` format from that helper.

## Commands

```sh
npm install
npm run dev             # web + worker together (Vite proxy forwards /api and /ws)
npm run dev:web         # web only
npm run dev:worker      # worker only, http://127.0.0.1:8787
npm run typecheck
npm test
npm run build
npm run smoke --workspace @arcade/realtime   # with the worker running, Node 22+
```

The smoke script accepts `REALTIME_URL` (default `http://127.0.0.1:8787`) and `REALTIME_API_PREFIX` (set to `/api` to run it through the Vite proxy on port 5173).

Deployment is manual:

```sh
# set VITE_REALTIME_URL to the deployed worker before building the web app
npm run deploy:worker
npm run deploy:web
```

## Conventions

- ESM everywhere. Source files in `packages/*/src` import sibling modules with `.js` extensions.
- Build order matters: `games` → `multiplayer` → apps. Root scripts (`build:packages`, `predev`, `pretest`) enforce it.
- Jest runs from the root with ESM + ts-jest; package tests live in each package's `test/` directory.
- Web styling uses Tailwind v4 through `@tailwindcss/vite`. Theme variables are selected by `data-theme` on `<html>`; global styles live in `apps/web/src/ui/styles.css`.
- Prefer adding shared rules to `@arcade/games` and shared decisions to `@arcade/multiplayer` over duplicating logic in the apps.

## Extension points

- **Bots**: `Seat.kind` and `Seat.bot.strategy` are already modeled; the `add-bot` message is typed but returns `unsupported`. A future bot driver can claim a vacant seat and submit moves through the same reducer path.
- **New games**: add state/move types, factory, legal-move and apply functions in `packages/games`; add dispatchers and seat colors in `packages/multiplayer`; add a board component and a session handler in `apps/web`.

## Don't

- Don't put game rules in the Worker or the UI.
- Don't optimistically mutate authoritative server state on the client.
- Don't expose tokens in snapshots or URLs, and never log a full token — use `shortToken()`.
- Don't change `wrangler.toml` migration tags without handling the old Durable Object classes.
