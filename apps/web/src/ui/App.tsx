import { useEffect, useState, type ReactNode } from "react";
import { CircleDot, Moon, RotateCcw, Star, Sun } from "lucide-react";
import {
  CHINESE_HOLES,
  CHINESE_PLAYER_COUNTS,
  applyCheckersMove,
  applyChineseCheckersMove,
  createChineseCheckersGame,
  createWesternCheckersGame,
  getChineseCheckersLegalMoves,
  getLegalMoves,
  type CheckersMove,
  type ChineseCheckersMove,
  type ChineseCheckersState,
  type ChinesePlayerColor,
  type ChinesePlayerCount,
  type GameType,
  type PlayerColor,
  type Position,
  type WesternCheckersState,
} from "@arcade/games";

const GAME_OPTIONS: { id: GameType; label: string }[] = [
  { id: "western-checkers", label: "Western Checkers" },
  { id: "chinese-checkers", label: "Chinese Checkers" },
];

const WESTERN_PLAYERS: PlayerColor[] = ["light", "dark"];
type DisplayPlayerColor = PlayerColor | ChinesePlayerColor;

const playerName = (color: DisplayPlayerColor) => color.charAt(0).toUpperCase() + color.slice(1);

const samePosition = (a: Position, b: Position) => a.row === b.row && a.col === b.col;

const squareName = ({ row, col }: Position) => `${String.fromCharCode(97 + col)}${8 - row}`;

const SQRT3 = Math.sqrt(3);
const CHINESE_POINTS = CHINESE_HOLES.map((hole) => ({
  x: SQRT3 * (hole.x + hole.z / 2),
  y: 1.5 * hole.z,
}));

const CHINESE_BOUNDS = CHINESE_POINTS.reduce(
  (bounds, point) => ({
    minX: Math.min(bounds.minX, point.x),
    maxX: Math.max(bounds.maxX, point.x),
    minY: Math.min(bounds.minY, point.y),
    maxY: Math.max(bounds.maxY, point.y),
  }),
  { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
);

const CHINESE_PADDING = 0.9;
const CHINESE_VIEW_BOX = [
  CHINESE_BOUNDS.minX - CHINESE_PADDING,
  CHINESE_BOUNDS.minY - CHINESE_PADDING,
  CHINESE_BOUNDS.maxX - CHINESE_BOUNDS.minX + CHINESE_PADDING * 2,
  CHINESE_BOUNDS.maxY - CHINESE_BOUNDS.minY + CHINESE_PADDING * 2,
].join(" ");

function PlayerCard({
  color,
  active,
  isWinner,
  finished,
}: {
  color: DisplayPlayerColor;
  active: boolean;
  isWinner: boolean;
  finished: boolean;
}) {
  const name = playerName(color);
  const status = isWinner ? "Winner" : finished ? "Game over" : active ? "To move" : "Waiting";
  return (
    <div className={`player-card ${color}${active ? " is-active" : ""}${isWinner ? " is-winner" : ""}`}>
      <span className="player-marble size-9.5 shrink-0 rounded-full max-[560px]:size-7.5" aria-hidden="true" />
      <div className="player-meta grid min-w-0 gap-1">
        <strong>{name}</strong>
        <small>{status}</small>
      </div>
    </div>
  );
}

function GameStage({
  players,
  turn,
  winner,
  onNewGame,
  children,
}: {
  players: readonly DisplayPlayerColor[];
  turn: DisplayPlayerColor;
  winner?: DisplayPlayerColor;
  onNewGame: () => void;
  children: ReactNode;
}) {
  const splitAt = Math.ceil(players.length / 2);
  return (
    <section className="stage">
      <div className="player-column players-left">
        {players.slice(0, splitAt).map((color) => <PlayerCard
          key={color}
          color={color}
          active={!winner && turn === color}
          isWinner={winner === color}
          finished={Boolean(winner)}
        />)}
      </div>
      <div className="playfield">
        {children}
        <button className="new-game" type="button" onClick={onNewGame}>
          <RotateCcw aria-hidden="true" />
          New game
        </button>
      </div>
      <div className="player-column players-right">
        {players.slice(splitAt).map((color) => <PlayerCard
          key={color}
          color={color}
          active={!winner && turn === color}
          isWinner={winner === color}
          finished={Boolean(winner)}
        />)}
      </div>
    </section>
  );
}

function WesternBoard({
  game,
  selected,
  targets,
  onSquare,
}: {
  game: WesternCheckersState;
  selected: Position | null;
  targets: CheckersMove[];
  onSquare: (position: Position) => void;
}) {
  return (
    <div className="board-frame">
      <div className="board western-board" role="grid" aria-label="Western checkers board">
        {game.board.flatMap((row, r) =>
          row.map((piece, c) => {
            const position = { row: r, col: c };
            const isSelected = selected !== null && samePosition(selected, position);
            const isTarget = targets.some((move) => samePosition(move.to, position));
            const isKing = piece === "D" || piece === "L";
            const label = piece
              ? `${piece === "d" || piece === "D" ? "Dark" : "Light"}${isKing ? " king" : " piece"}, ${squareName(position)}`
              : `Empty, ${squareName(position)}`;

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                role="gridcell"
                aria-label={label}
                aria-selected={isSelected}
                className={`cell ${(r + c) % 2 ? "dark" : "light"}${isSelected ? " selected" : ""}${isTarget ? " target" : ""}`}
                onClick={() => onSquare(position)}
              >
                {piece && (
                  <span
                    className={`piece ${piece.toLowerCase() === "d" ? "black" : "white"}${isKing ? " king" : ""}`}
                  />
                )}
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}

function ChineseBoard({
  game,
  selected,
  targets,
  onHole,
}: {
  game: ChineseCheckersState;
  selected: number | null;
  targets: ChineseCheckersMove[];
  onHole: (id: number) => void;
}) {
  const targetIds = new Set(targets.map((move) => move.to));

  return (
    <svg
      className="board chinese-board"
      viewBox={CHINESE_VIEW_BOX}
      role="grid"
      aria-label="Chinese checkers board"
    >
      <defs>
        <radialGradient id="hole-shade" cx="42%" cy="38%" r="72%">
          <stop offset="0%" stopColor="var(--chinese-hole-highlight)" />
          <stop offset="100%" stopColor="var(--chinese-hole-shadow)" />
        </radialGradient>
        <radialGradient id="dark-marble" cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor="var(--dark-marble-highlight)" />
          <stop offset="48%" stopColor="var(--dark-marble-middle)" />
          <stop offset="100%" stopColor="var(--dark-marble-shadow)" />
        </radialGradient>
        <radialGradient id="light-marble" cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor="var(--light-marble-highlight)" />
          <stop offset="52%" stopColor="var(--light-marble-middle)" />
          <stop offset="100%" stopColor="var(--light-marble-shadow)" />
        </radialGradient>
        <radialGradient id="red-marble" cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#ff8491" />
          <stop offset="52%" stopColor="#cb354d" />
          <stop offset="100%" stopColor="#67101e" />
        </radialGradient>
        <radialGradient id="blue-marble" cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#78c5f5" />
          <stop offset="52%" stopColor="#277fc2" />
          <stop offset="100%" stopColor="#12345e" />
        </radialGradient>
        <radialGradient id="green-marble" cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#81e5ae" />
          <stop offset="52%" stopColor="#2d9b65" />
          <stop offset="100%" stopColor="#123f2c" />
        </radialGradient>
        <radialGradient id="yellow-marble" cx="34%" cy="28%" r="74%">
          <stop offset="0%" stopColor="#ffe98a" />
          <stop offset="52%" stopColor="#d29a27" />
          <stop offset="100%" stopColor="#71430c" />
        </radialGradient>
      </defs>
      {CHINESE_HOLES.map((hole) => {
        const point = CHINESE_POINTS[hole.id];
        const piece = game.board[hole.id];
        const isSelected = selected === hole.id;
        const isTarget = targetIds.has(hole.id);
        const label = piece
          ? `${playerName(piece)} marble, hole ${hole.id + 1}`
          : `Empty hole ${hole.id + 1}`;

        return (
          <g
            key={hole.id}
            className="chinese-hole"
            role="gridcell"
            tabIndex={0}
            aria-label={label}
            aria-selected={isSelected}
            onClick={() => onHole(hole.id)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onHole(hole.id);
              }
            }}
          >
            <circle className="hole" cx={point.x} cy={point.y} r={0.48} />
            {isTarget && <circle className="target" cx={point.x} cy={point.y} r={0.5} />}
            {piece && <circle className={`marble ${piece}`} cx={point.x} cy={point.y} r={0.4} />}
            {isSelected && <circle className="selection" cx={point.x} cy={point.y} r={0.52} />}
          </g>
        );
      })}
    </svg>
  );
}

export function App() {
  const [selectedGame, setSelectedGame] = useState<GameType>("western-checkers");
  const [isLightMode, setIsLightMode] = useState(() => localStorage.getItem("arcade-theme") === "light");
  const [western, setWestern] = useState<WesternCheckersState>(createWesternCheckersGame);
  const [westernSelected, setWesternSelected] = useState<Position | null>(null);
  const [chinese, setChinese] = useState<ChineseCheckersState>(createChineseCheckersGame);
  const [chineseSelected, setChineseSelected] = useState<number | null>(null);

  const westernTargets = westernSelected ? getLegalMoves(western, westernSelected) : [];
  const chineseTargets = chineseSelected !== null
    ? getChineseCheckersLegalMoves(chinese, chineseSelected)
    : [];

  useEffect(() => {
    const theme = isLightMode ? "light" : "dark";
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("arcade-theme", theme);
  }, [isLightMode]);

  function chooseGame(id: GameType) {
    setSelectedGame(id);
    setWesternSelected(null);
    setChineseSelected(null);
  }

  function cycleChinesePlayerCount() {
    const currentIndex = CHINESE_PLAYER_COUNTS.indexOf(chinese.playerCount);
    const nextCount = CHINESE_PLAYER_COUNTS[(currentIndex + 1) % CHINESE_PLAYER_COUNTS.length] as ChinesePlayerCount;
    setChinese(createChineseCheckersGame(nextCount));
    setChineseSelected(null);
  }

  function handleWesternSquare(position: Position) {
    if (western.winner) {
      setWesternSelected(null);
      return;
    }

    const chosenMove = westernTargets.find((move) => samePosition(move.to, position));
    if (chosenMove) {
      const nextGame = applyCheckersMove(western, chosenMove);
      setWestern(nextGame);
      setWesternSelected(nextGame.continuation ?? null);
      return;
    }

    const piece = western.board[position.row][position.col];
    const owner: PlayerColor | null = piece === "d" || piece === "D"
      ? "dark"
      : piece === "l" || piece === "L"
        ? "light"
        : null;

    if (owner === western.turn && getLegalMoves(western, position).length > 0) {
      setWesternSelected(position);
    } else {
      setWesternSelected(null);
    }
  }

  function handleChineseHole(id: number) {
    if (chinese.winner) {
      setChineseSelected(null);
      return;
    }

    const chosenMove = chineseTargets.find((move) => move.to === id);
    if (chosenMove) {
      setChinese(applyChineseCheckersMove(chinese, chosenMove));
      setChineseSelected(null);
      return;
    }

    const isOwnMarble = chinese.board[id] === chinese.turn;
    if (isOwnMarble && getChineseCheckersLegalMoves(chinese, id).length > 0) {
      setChineseSelected(id);
    } else {
      setChineseSelected(null);
    }
  }

  function resetWestern() {
    setWestern(createWesternCheckersGame());
    setWesternSelected(null);
  }

  function resetChinese() {
    setChinese(createChineseCheckersGame());
    setChineseSelected(null);
  }

  return (
    <main className="app-shell mx-auto flex min-h-screen w-full max-w-[1180px] flex-col px-4 pb-6 min-[560px]:px-8 min-[560px]:pb-9">
      <header className="top-bar">
        {selectedGame === "chinese-checkers" && (
          <button
            className="player-count-toggle"
            type="button"
            onClick={cycleChinesePlayerCount}
            aria-label={`Change player count, currently ${chinese.playerCount} players`}
          >
            <span>Players</span>
            <strong>{chinese.playerCount}</strong>
          </button>
        )}
        <nav className="game-nav" aria-label="Choose a game">
          {GAME_OPTIONS.map((option) => {
            const isActive = option.id === selectedGame;
            return (
              <button
                key={option.id}
                type="button"
                className={isActive ? "is-active" : ""}
                aria-pressed={isActive}
                onClick={() => chooseGame(option.id)}
              >
                {option.id === "western-checkers" ? <CircleDot aria-hidden="true" /> : <Star aria-hidden="true" />}
                <span>{option.label}</span>
              </button>
            );
          })}
        </nav>
        <button
          className="theme-toggle"
          type="button"
          role="switch"
          aria-checked={isLightMode}
          aria-label={`Switch to ${isLightMode ? "dark" : "light"} mode`}
          onClick={() => setIsLightMode((value) => !value)}
        >
          {isLightMode ? <Moon aria-hidden="true" /> : <Sun aria-hidden="true" />}
          <span className="theme-toggle-track" aria-hidden="true"><span /></span>
          <span>{isLightMode ? "Light" : "Dark"}</span>
        </button>
      </header>

      {selectedGame === "western-checkers" ? (
        <GameStage players={WESTERN_PLAYERS} turn={western.turn} winner={western.winner} onNewGame={resetWestern}>
          <WesternBoard
            game={western}
            selected={westernSelected}
            targets={westernTargets}
            onSquare={handleWesternSquare}
          />
        </GameStage>
      ) : (
        <GameStage players={chinese.players} turn={chinese.turn} winner={chinese.winner} onNewGame={resetChinese}>
          <ChineseBoard
            game={chinese}
            selected={chineseSelected}
            targets={chineseTargets}
            onHole={handleChineseHole}
          />
        </GameStage>
      )}
    </main>
  );
}
