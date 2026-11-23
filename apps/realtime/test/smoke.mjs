/**
 * End-to-end check against a locally running worker (`npm run dev:worker`).
 * Covers: lobby creation/snapshot, two-player sync, illegal-move rejection,
 * seat reclaim after a refresh-like reconnect, a duplicate token getting a
 * snapshot instead of hanging, host-driven resize of a waiting Chinese lobby
 * (2 -> 6), choosing a specific vacant seat, vacant-turn skipping, and six
 * distinct tokens filling six seats. Run with Node 22+.
 */
import { getChineseCheckersLegalMoves } from "@arcade/games";

const BASE = process.env.REALTIME_URL ?? "http://127.0.0.1:8787";
/** Set to "/api" when exercising the Vite dev proxy instead of the worker directly. */
const API_PREFIX = process.env.REALTIME_API_PREFIX ?? "";

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function openSocket(code, token) {
  const socket = new WebSocket(`${BASE.replace(/^http/, "ws")}/ws?lobby=${code}&token=${token}`);
  const inbox = [];
  const waiters = [];

  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    inbox.push(message);
    for (let index = waiters.length - 1; index >= 0; index -= 1) {
      const waiter = waiters[index];
      if (!waiter.predicate(message)) continue;
      waiters.splice(index, 1);
      clearTimeout(waiter.timer);
      waiter.resolve(message);
    }
  });

  const ready = new Promise((resolve, reject) => {
    socket.addEventListener("open", resolve, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });

  return {
    socket,
    ready,
    send(message) { socket.send(JSON.stringify(message)); },
    wait(predicate, label, timeoutMs = 5000) {
      const found = inbox.find(predicate);
      if (found) return Promise.resolve(found);
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(`Timed out waiting for ${label}`)), timeoutMs);
        waiters.push({ predicate, resolve, timer });
      });
    },
  };
}

async function createLobby(body) {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${BASE}${API_PREFIX}/lobbies`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      if (response.status !== 201) {
        throw new Error(`create lobby failed: ${response.status} ${await response.text()}`);
      }
      return response.json();
    } catch (error) {
      if (attempt === 39) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
  throw new Error("Unreachable");
}

function guestToken() {
  return `guest-${Math.random().toString(16).slice(2)}`;
}

function isLobbyMessage(message, version) {
  return message.type === "lobby" && message.lobby.version === version;
}

// --- Western Checkers: create, connect, start, sync, reject an illegal move. ---
const western = await createLobby({ game: "western-checkers" });
assert(western.lobby.seats.length === 2, "western lobby should have two seats");
const snapshot = await (await fetch(`${BASE}${API_PREFIX}/lobbies/${western.code}`)).json();
assert(snapshot.code === western.code, "lobby snapshot mismatch");

const secondToken = guestToken();
const host = openSocket(western.code, western.token);
const guest = openSocket(western.code, secondToken);
await Promise.all([host.ready, guest.ready]);

const bothConnected = (message) => message.type === "lobby"
  && message.lobby.seats.filter((seat) => seat.connected).length === 2;
await Promise.all([
  host.wait(bothConnected, "both players connected"),
  guest.wait(bothConnected, "both players connected"),
]);

host.send({ type: "start", token: western.token });
await guest.wait((message) => message.type === "lobby" && message.lobby.status === "playing", "game start");

host.send({
  type: "move",
  token: western.token,
  expectedVersion: 1,
  move: { from: { row: 5, col: 0 }, to: { row: 4, col: 1 } },
});
const synced = await guest.wait((message) => isLobbyMessage(message, 2), "synced move");
assert(synced.lobby.state.turn === "dark", "turn should pass to dark after a light move");

guest.send({
  type: "move",
  token: secondToken,
  expectedVersion: 2,
  move: { from: { row: 2, col: 1 }, to: { row: 1, col: 2 } },
});
const rejected = await guest.wait(
  (message) => message.type === "error" && ["illegal-move", "not-your-turn"].includes(message.code),
  "rejected illegal move",
);
assert(rejected.code === "illegal-move", `unexpected error code: ${rejected.code}`);

// --- Reconnect with the same token: the seat is reserved and reclaimed. ---
host.socket.close();
await guest.wait(
  (message) => message.type === "lobby" && message.lobby.seats[0]?.connected === false,
  "host disconnect",
);
const reconnected = openSocket(western.code, western.token);
await reconnected.ready;
const reclaimed = await reconnected.wait(
  (message) => message.type === "lobby" && message.lobby.seats.some((seat) => seat.isYou && seat.connected),
  "seat reclaim",
);
assert(
  reclaimed.lobby.seats.filter((seat) => seat.occupied).length === 2,
  "reconnecting must not consume a second seat",
);

// --- A duplicate token (second tab) still gets a snapshot instead of hanging. ---
const duplicate = openSocket(western.code, western.token);
await duplicate.ready;
const duplicateSnapshot = await duplicate.wait(
  (message) => message.type === "lobby" && !!message.lobby,
  "snapshot for a duplicate token",
);
assert(
  duplicateSnapshot.lobby.seats.filter((seat) => seat.occupied).length === 2,
  "a duplicate token must not consume a second seat",
);
duplicate.socket.close();

// --- Chinese Checkers: resize after creation, choose a seat, skip vacant turns. ---
const chinese = await createLobby({ game: "chinese-checkers", playerCount: 2 });
assert(chinese.lobby.seats.length === 2, "lobby should start with two seats");
const chineseGuestToken = guestToken();
const chineseHost = openSocket(chinese.code, chinese.token);
const chineseGuest = openSocket(chinese.code, chineseGuestToken);
await Promise.all([chineseHost.ready, chineseGuest.ready]);
await Promise.all([
  chineseHost.wait(bothConnected, "both Chinese players connected"),
  chineseGuest.wait(bothConnected, "both Chinese players connected"),
]);

chineseHost.send({ type: "set-player-count", token: chinese.token, playerCount: 6 });
const grown = await chineseGuest.wait(
  (message) => message.type === "lobby" && message.lobby.seats.length === 6,
  "seat count increased to six",
);
assert(grown.lobby.playerCount === 6, "playerCount should be six");
assert(
  grown.lobby.seats.slice(0, 2).every((seat) => seat.occupied),
  "occupied seats must survive a resize",
);

// The guest leaves the first vacant seat and deliberately takes the last one.
chineseGuest.send({ type: "join", token: chineseGuestToken, seatId: 5 });
const seated = await chineseHost.wait(
  (message) => message.type === "lobby" && message.lobby.seats[5]?.occupied,
  "guest chose the yellow seat",
);
assert(seated.lobby.seats[5].color === "yellow", "seat 5 should be yellow");
assert(!seated.lobby.seats[1].occupied, "the old seat should be vacant again");

chineseHost.send({ type: "start", token: chinese.token });
const started = await chineseGuest.wait(
  (message) => message.type === "lobby" && message.lobby.status === "playing",
  "Chinese game start",
);
assert(started.lobby.state.turn === "light", "light should move first");

const lightMove = getChineseCheckersLegalMoves(started.lobby.state)[0];
assert(lightMove, "light should have a legal opening move");
chineseHost.send({
  type: "move",
  token: chinese.token,
  move: lightMove,
  expectedVersion: started.lobby.version,
});
const afterLight = await chineseGuest.wait(
  (message) => isLobbyMessage(message, started.lobby.version + 1),
  "light move",
);
assert(
  afterLight.lobby.state.turn === "yellow",
  `vacant dark/red/blue/green should be skipped, got ${afterLight.lobby.state.turn}`,
);

const yellowMove = getChineseCheckersLegalMoves(afterLight.lobby.state)[0];
assert(yellowMove, "yellow should have a legal move");
chineseGuest.send({
  type: "move",
  token: chineseGuestToken,
  move: yellowMove,
  expectedVersion: afterLight.lobby.version,
});
const afterYellow = await chineseHost.wait(
  (message) => isLobbyMessage(message, afterLight.lobby.version + 1),
  "yellow move",
);
assert(
  afterYellow.lobby.state.turn === "light",
  `turn should wrap past vacant seats to light, got ${afterYellow.lobby.state.turn}`,
);

// --- Six distinct tokens fill all six seats. ---
const full = await createLobby({ game: "chinese-checkers", playerCount: 6 });
const fullTokens = [full.token, ...Array.from({ length: 5 }, () => guestToken())];
const fullSockets = fullTokens.map((token) => openSocket(full.code, token));
await Promise.all(fullSockets.map((socket) => socket.ready));
await fullSockets[fullSockets.length - 1].wait(
  (message) => message.type === "lobby" && message.lobby.seats.every((seat) => seat.occupied),
  "six players filling six seats",
);

for (const connection of [...fullSockets, host, guest, reconnected, chineseHost, chineseGuest]) {
  connection.socket.close();
}
console.log(`smoke test passed (western ${western.code}, chinese ${chinese.code})`);
process.exit(0);
