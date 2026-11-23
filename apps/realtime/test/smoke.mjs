/**
 * End-to-end check against a locally running worker (`npm run dev:worker`).
 * Creates a lobby, connects two players, starts a game, and syncs one move.
 */
const BASE = process.env.REALTIME_URL ?? "http://127.0.0.1:8787";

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

async function createLobby() {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    try {
      const response = await fetch(`${BASE}/lobbies`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ game: "western-checkers" }),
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

const { code, token: hostToken, lobby } = await createLobby();
assert(lobby.seats.length === 2, "western lobby should have two seats");

const snapshot = await (await fetch(`${BASE}/lobbies/${code}`)).json();
assert(snapshot.code === code, "lobby snapshot mismatch");

const guestToken = `guest-${Math.random().toString(16).slice(2)}`;
const host = openSocket(code, hostToken);
const guest = openSocket(code, guestToken);
await Promise.all([host.ready, guest.ready]);

const connected = (message) => message.type === "lobby"
  && message.lobby.seats.filter((seat) => seat.connected).length === 2;
await Promise.all([
  host.wait(connected, "both players connected"),
  guest.wait(connected, "both players connected"),
]);

host.send({ type: "start", token: hostToken });
await guest.wait((message) => message.type === "lobby" && message.lobby.status === "playing", "game start");

host.send({
  type: "move",
  token: hostToken,
  expectedVersion: 1,
  move: { from: { row: 5, col: 0 }, to: { row: 4, col: 1 } },
});
const synced = await guest.wait((message) => message.type === "lobby" && message.lobby.version === 2, "synced move");
assert(synced.lobby.state.turn === "dark", "turn should pass to dark after a light move");

guest.send({
  type: "move",
  token: guestToken,
  expectedVersion: 2,
  move: { from: { row: 2, col: 1 }, to: { row: 1, col: 2 } },
});
const rejected = await guest.wait(
  (message) => message.type === "error" && ["illegal-move", "not-your-turn"].includes(message.code),
  "rejected illegal move",
);
assert(rejected.code === "illegal-move", `unexpected error code: ${rejected.code}`);

host.socket.close();
guest.socket.close();
console.log(`smoke test passed for lobby ${code}`);
process.exit(0);
