export interface CubeCoord {
  x: number;
  y: number;
  z: number;
}

export interface ChineseHole extends CubeCoord {
  id: number;
  arm: number | null;
}

const CUBE_STEPS: CubeCoord[] = [
  { x: 1, y: -1, z: 0 },
  { x: 1, y: 0, z: -1 },
  { x: 0, y: 1, z: -1 },
  { x: -1, y: 1, z: 0 },
  { x: -1, y: 0, z: 1 },
  { x: 0, y: -1, z: 1 },
];

const coordKey = ({ x, y, z }: CubeCoord) => `${x},${y},${z}`;

function rotate({ x, y, z }: CubeCoord): CubeCoord {
  return { x: -z, y: -x, z: -y };
}

function buildHoles(): ChineseHole[] {
  const holes: ChineseHole[] = [];
  const seen = new Set<string>();

  function add(coord: CubeCoord, arm: number | null) {
    const key = coordKey(coord);
    if (seen.has(key)) return;
    seen.add(key);
    holes.push({ ...coord, id: holes.length, arm });
  }

  for (let x = -4; x <= 4; x += 1) {
    for (let z = -4; z <= 4; z += 1) {
      const y = -x - z;
      if (Math.max(Math.abs(x), Math.abs(y), Math.abs(z)) <= 4) {
        add({ x, y, z }, null);
      }
    }
  }

  const armBase: CubeCoord[] = [];
  for (let x = 5; x <= 8; x += 1) {
    for (let y = -4; y <= 4 - x; y += 1) {
      armBase.push({ x, y, z: -x - y });
    }
  }

  for (let arm = 0; arm < 6; arm += 1) {
    for (const start of armBase) {
      let point = start;
      for (let turn = 0; turn < arm; turn += 1) {
        point = rotate(point);
      }
      add(point, arm);
    }
  }

  return holes;
}

export const CHINESE_HOLES: readonly ChineseHole[] = buildHoles();

const holesByKey = new Map(CHINESE_HOLES.map((hole) => [coordKey(hole), hole.id]));

function holeAt(x: number, y: number, z: number): number | undefined {
  return holesByKey.get(coordKey({ x, y, z }));
}

export const CHINESE_NEIGHBORS: readonly (readonly number[])[] = CHINESE_HOLES.map((hole) => {
  const neighbors: number[] = [];
  for (const step of CUBE_STEPS) {
    const id = holeAt(hole.x + step.x, hole.y + step.y, hole.z + step.z);
    if (id !== undefined) neighbors.push(id);
  }
  return neighbors;
});

interface ChineseJump {
  over: number;
  to: number;
}

export const CHINESE_JUMPS: readonly (readonly ChineseJump[])[] = CHINESE_HOLES.map((hole) => {
  const jumps: ChineseJump[] = [];
  for (const step of CUBE_STEPS) {
    const over = holeAt(hole.x + step.x, hole.y + step.y, hole.z + step.z);
    const to = holeAt(hole.x + step.x * 2, hole.y + step.y * 2, hole.z + step.z * 2);
    if (over !== undefined && to !== undefined) jumps.push({ over, to });
  }
  return jumps;
});

export const CHINESE_PLAYER_COUNTS = [2, 3, 4, 6] as const;
export type ChinesePlayerCount = typeof CHINESE_PLAYER_COUNTS[number];
export type ChinesePlayerColor = "light" | "dark" | "red" | "blue" | "green" | "yellow";

export interface ChinesePlayerSetup {
  color: ChinesePlayerColor;
  startArm: number;
  targetArm: number;
}

/** Standard layouts: two players occupy opposing points; three occupy alternating points. */
export const CHINESE_PLAYER_SETUPS: Record<ChinesePlayerCount, readonly ChinesePlayerSetup[]> = {
  2: [
    { color: "light", startArm: 2, targetArm: 5 },
    { color: "dark", startArm: 5, targetArm: 2 },
  ],
  3: [
    { color: "light", startArm: 0, targetArm: 3 },
    { color: "dark", startArm: 2, targetArm: 5 },
    { color: "red", startArm: 4, targetArm: 1 },
  ],
  4: [
    { color: "light", startArm: 1, targetArm: 4 },
    { color: "dark", startArm: 2, targetArm: 5 },
    { color: "red", startArm: 4, targetArm: 1 },
    { color: "blue", startArm: 5, targetArm: 2 },
  ],
  6: [
    { color: "light", startArm: 0, targetArm: 3 },
    { color: "dark", startArm: 1, targetArm: 4 },
    { color: "red", startArm: 2, targetArm: 5 },
    { color: "blue", startArm: 3, targetArm: 0 },
    { color: "green", startArm: 4, targetArm: 1 },
    { color: "yellow", startArm: 5, targetArm: 2 },
  ],
};

export function getChineseCheckersPlayers(playerCount: ChinesePlayerCount): readonly ChinesePlayerSetup[] {
  return CHINESE_PLAYER_SETUPS[playerCount];
}

export interface ChineseCheckersState {
  type: "chinese-checkers";
  board: (ChinesePlayerColor | null)[];
  playerCount: ChinesePlayerCount;
  players: ChinesePlayerColor[];
  turn: ChinesePlayerColor;
  /** Set when a jumped marble may continue jumping before the turn changes. */
  continuation?: number;
  /** The most recently applied move, used by the UI to highlight what changed. */
  lastMove?: ChineseCheckersMove;
  winner?: ChinesePlayerColor;
}

export interface ChineseCheckersMove {
  from: number;
  to: number;
  path: number[];
}

export function createChineseCheckersGame(playerCount: ChinesePlayerCount = 2): ChineseCheckersState {
  const playerSetups = getChineseCheckersPlayers(playerCount);
  const board: (ChinesePlayerColor | null)[] = CHINESE_HOLES.map((hole) => {
    const player = playerSetups.find((setup) => setup.startArm === hole.arm);
    return player?.color ?? null;
  });
  const players = playerSetups.map((setup) => setup.color);
  return { type: "chinese-checkers", board, playerCount, players, turn: players[0] };
}

function singleJumpsFrom(state: ChineseCheckersState, from: number, includeBlocked = false): ChineseCheckersMove[] {
  const moves: ChineseCheckersMove[] = [];
  const blocked = !includeBlocked && state.continuation !== undefined ? state.lastMove?.from : undefined;
  for (const jump of CHINESE_JUMPS[from]) {
    if (jump.to === blocked) continue;
    if (state.board[jump.over] !== null && state.board[jump.to] === null) {
      moves.push({ from, to: jump.to, path: [jump.to] });
    }
  }
  return moves;
}

function stepMovesFrom(state: ChineseCheckersState, from: number): ChineseCheckersMove[] {
  const moves: ChineseCheckersMove[] = [];
  for (const neighbor of CHINESE_NEIGHBORS[from]) {
    if (state.board[neighbor] === null) {
      moves.push({ from, to: neighbor, path: [neighbor] });
    }
  }
  return moves;
}

export function getChineseCheckersLegalMoves(
  state: ChineseCheckersState,
  from?: number,
): ChineseCheckersMove[] {
  if (state.winner) return [];

  if (state.continuation !== undefined) {
    if (from !== undefined && from !== state.continuation) return [];
    return singleJumpsFrom(state, state.continuation);
  }

  const origins = from === undefined
    ? CHINESE_HOLES.filter((hole) => state.board[hole.id] === state.turn).map((hole) => hole.id)
    : [from];

  const moves: ChineseCheckersMove[] = [];
  for (const origin of origins) {
    if (state.board[origin] !== state.turn) continue;
    moves.push(...stepMovesFrom(state, origin), ...singleJumpsFrom(state, origin));
  }

  return moves;
}

export function applyChineseCheckersMove(
  state: ChineseCheckersState,
  move: ChineseCheckersMove,
): ChineseCheckersState {
  const legal = getChineseCheckersLegalMoves(state, move.from)
    .find((candidate) => candidate.to === move.to);
  if (!legal) throw new Error("Illegal Chinese checkers move");

  const board = [...state.board];
  const piece = board[move.from];
  if (!piece) throw new Error("No marble at the move origin");

  board[move.from] = null;
  board[move.to] = piece;

  const isJump = Math.abs(legal.to - legal.from) !== 0
    && !CHINESE_NEIGHBORS[legal.from].includes(legal.to);
  const followUpState: ChineseCheckersState = {
    type: "chinese-checkers",
    board,
    playerCount: state.playerCount,
    players: state.players,
    turn: piece,
    continuation: legal.to,
    lastMove: legal,
  };
  const followUpJumps = isJump ? singleJumpsFrom(followUpState, legal.to) : [];

  const traceFrom = state.continuation !== undefined && state.continuation === legal.from && state.lastMove
    ? state.lastMove.from
    : legal.from;
  const tracePath = [
    ...(state.continuation !== undefined && state.continuation === legal.from ? state.lastMove?.path ?? [] : []),
    ...legal.path,
  ];

  const nextState: ChineseCheckersState = {
    type: "chinese-checkers",
    board,
    playerCount: state.playerCount,
    players: [...state.players],
    turn: piece,
    lastMove: { from: traceFrom, to: legal.to, path: tracePath },
  };

  if (followUpJumps.length > 0) {
    nextState.continuation = legal.to;
  } else {
    nextState.turn = state.players[(state.players.indexOf(piece) + 1) % state.players.length];
  }

  const targetArm = getChineseCheckersPlayers(state.playerCount)
    .find((setup) => setup.color === piece)?.targetArm;
  if (targetArm === undefined) throw new Error("Unknown Chinese checkers player");
  const completed = CHINESE_HOLES.every(
    (hole) => hole.arm !== targetArm || board[hole.id] === piece,
  );
  if (completed) nextState.winner = piece;

  return nextState;
}
