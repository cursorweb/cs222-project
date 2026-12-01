# Packages

Shared TypeScript libraries used by both the web app and the realtime worker. These are not services: they have no process, port, or deployment. They are built as plain ESM packages and imported by `apps/web` and `apps/realtime`.

## Layout

| Package | Purpose | Depends on |
| --- | --- | --- |
| `@arcade/games` (`packages/games`) | Pure game rules and state models. | None |
| `@arcade/multiplayer` (`packages/multiplayer`) | Wire protocol, lobby/seat models, and pure lobby reducer. | `@arcade/games` |

Build order matters: `games` -> `multiplayer` -> apps. Root scripts handle this (`build:packages`, `predev`, `pretest`). Source files use ESM imports with `.js` extensions.

## `@arcade/games`

Owns the answer to: *"Is this move legal, and what is the resulting board?"*

- **Pure functions over JSON-serializable state.** No network, storage, timers, React, or Cloudflare APIs.
- **Game factories** create initial state (`createWesternCheckersGame`, `createChineseCheckersGame`, `createGameWithOptions`).
- **Legal move calculation** is used by the browser for responsive highlighting and by the server for validation (`getLegalMoves`, `getChineseCheckersLegalMoves`, `getGameLegalMoves`).
- **Move application** validates and returns a new state, or throws on illegal moves (`applyCheckersMove`, `applyChineseCheckersMove`, `applyGameMove`).
- **State includes UI-relevant metadata** produced by rules, such as `continuation` for forced western jumps and `lastMove` for highlighting the most recently applied move.

Because rules run on both sides, they must be deterministic and independent of lobby/session concerns.

## `@arcade/multiplayer`

Owns the answer to: *"Who may move now, is this stale, and who else must hear about it?"*

- **Protocol/types** define client/server messages and public lobby views (`protocol.ts`). `LobbyView` is the wire snapshot; it contains no seat tokens.
- **Model/types** define internal lobby/seat/token shapes (`model.ts`).
- **`reduceLobby()`** (`lobby.ts`) is the only place lobby decisions happen. It validates actions, checks host/seat/turn/version rules, applies game moves through `@arcade/games`, advances version/status/turn, and returns `{ lobby, errors, changed }`.
- **`publicView()`** creates a per-recipient snapshot, marking `isYou` for the matching token and stripping tokens.

The reducer has no Cloudflare or browser types. `apps/realtime` is a thin adapter around it: socket/HTTP -> reducer -> persistence -> broadcast.

## State immutability and cloning

Game state objects are treated as immutable snapshots at package boundaries. `apply*Move` functions return new state objects rather than mutating inputs. `@arcade/multiplayer` also deep-copies lobby/game state when reducing actions and when building public views.

This cloning is intentional:

- **Pure reducer semantics.** A reducer should not mutate the previous lobby/state object that callers may still hold.
- **Safe snapshots.** `publicView()` and broadcast/persistence paths must not accidentally share nested mutable arrays/objects with live lobby state.
- **Nested mutable data.** Game state contains nested structures (`board` rows, western `continuation`/`lastMove.from/to/capture`, Chinese `players` and `lastMove.path`). A shallow object spread is not enough to isolate them.

When adding fields to game state, update the relevant clone/copy logic so snapshots remain deep enough for all mutable nested fields. Also update protocol/view/types/tests as needed.