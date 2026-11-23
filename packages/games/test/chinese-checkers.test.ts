import {
  CHINESE_HOLES,
  CHINESE_PLAYER_COUNTS,
  applyChineseCheckersMove,
  createChineseCheckersGame,
  getChineseCheckersLegalMoves,
  type ChineseCheckersState,
} from "../src/index.js";

describe("Chinese Checkers board", () => {
  test("has 121 holes: a 61-hole centre and six 10-hole arms", () => {
    expect(CHINESE_HOLES).toHaveLength(121);
    expect(CHINESE_HOLES.filter((hole) => hole.arm === null)).toHaveLength(61);
    for (let arm = 0; arm < 6; arm += 1) {
      expect(CHINESE_HOLES.filter((hole) => hole.arm === arm)).toHaveLength(10);
    }
  });

  test("starts with ten marbles per player in opposite arms", () => {
    const game = createChineseCheckersGame();
    expect(game.board.filter((piece) => piece === "dark")).toHaveLength(10);
    expect(game.board.filter((piece) => piece === "light")).toHaveLength(10);
    expect(game.turn).toBe("light");
  });

  test.each(CHINESE_PLAYER_COUNTS)("sets up %i players with ten marbles each", (playerCount) => {
    const game = createChineseCheckersGame(playerCount);

    expect(game.players).toHaveLength(playerCount);
    expect(game.turn).toBe(game.players[0]);
    game.players.forEach((player) => {
      expect(game.board.filter((piece) => piece === player)).toHaveLength(10);
    });
  });
});

describe("Chinese Checkers moves", () => {
  test("light has legal opening moves", () => {
    const game = createChineseCheckersGame();
    const moves = getChineseCheckersLegalMoves(game);
    expect(moves.length).toBeGreaterThan(0);
    moves.forEach((move) => expect(game.board[move.from]).toBe("light"));
  });

  test("applying a move fills the destination, clears the origin, and swaps turns", () => {
    const game = createChineseCheckersGame();
    const move = getChineseCheckersLegalMoves(game)[0];
    const next = applyChineseCheckersMove(game, move);

    expect(next.board[move.from]).toBeNull();
    expect(next.board[move.to]).toBe("light");
    expect(next.turn).toBe("dark");
    expect(game.board[move.from]).toBe("light");
  });

  test("rejects an illegal move", () => {
    const game = createChineseCheckersGame();
    expect(() => applyChineseCheckersMove(game, { from: 0, to: 120, path: [] })).toThrow(
      "Illegal Chinese checkers move",
    );
  });

  test("chains multiple jumps into a single move", () => {
    const board: ChineseCheckersState["board"] = Array(CHINESE_HOLES.length).fill(null);
    board[0] = "light";
    board[6] = "dark";
    board[21] = "dark";

    const moves = getChineseCheckersLegalMoves({
      type: "chinese-checkers",
      board,
      playerCount: 2,
      players: ["light", "dark"],
      turn: "light",
    }, 0);
    const chain = moves.find((move) => move.to === 30);

    expect(chain?.path).toEqual([13, 30]);
  });

  test("wins by filling the target triangle", () => {
    const targetIds = CHINESE_HOLES.filter((hole) => hole.arm === 5).map((hole) => hole.id);
    const board: ChineseCheckersState["board"] = Array(CHINESE_HOLES.length).fill(null);
    targetIds.forEach((id) => {
      board[id] = "light";
    });
    board[111] = null;
    board[50] = "light";

    const state: ChineseCheckersState = {
      type: "chinese-checkers",
      board,
      playerCount: 2,
      players: ["light", "dark"],
      turn: "light",
    };
    expect(getChineseCheckersLegalMoves(state, 50).some((move) => move.to === 111)).toBe(true);

    const next = applyChineseCheckersMove(state, { from: 50, to: 111, path: [111] });
    expect(next.winner).toBe("light");
  });

  test("advances through every player in a multiplayer game", () => {
    const game = createChineseCheckersGame(3);
    const firstMove = getChineseCheckersLegalMoves(game)[0];
    const afterFirstMove = applyChineseCheckersMove(game, firstMove);
    const secondMove = getChineseCheckersLegalMoves(afterFirstMove)[0];
    const afterSecondMove = applyChineseCheckersMove(afterFirstMove, secondMove);

    expect(afterFirstMove.turn).toBe(game.players[1]);
    expect(afterSecondMove.turn).toBe(game.players[2]);
  });
});
