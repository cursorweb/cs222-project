import { CHINESE_HOLES, type ChineseCheckersMove, type ChineseCheckersState, type ChinesePlayerColor } from "@arcade/games";
import { playerName } from "../shared";

interface ChineseBoardProps {
  game: ChineseCheckersState;
  selected: number | null;
  targets: ChineseCheckersMove[];
  onHole: (id: number) => void;
}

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

const MARBLE_STYLES: Record<ChinesePlayerColor, string> = {
  dark: "fill-[url(#dark-marble)] stroke-[#7f303b]",
  light: "fill-[url(#light-marble)] stroke-[#ffe6e0]",
  red: "fill-[url(#red-marble)] stroke-[#ff9ca7]",
  blue: "fill-[url(#blue-marble)] stroke-[#a4dbfa]",
  green: "fill-[url(#green-marble)] stroke-[#a7edc5]",
  yellow: "fill-[url(#yellow-marble)] stroke-[#fff0a9]",
};

export function ChineseBoard({ game, selected, targets, onHole }: ChineseBoardProps) {
  const targetIds = new Set(targets.map((move) => move.to));

  return (
    <svg
      className="block h-auto w-full overflow-visible filter-(--board-filter)"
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
            className="group/hole cursor-pointer outline-none"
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
            <circle
              className="fill-[url(#hole-shade)] stroke-hole-stroke stroke-[0.035] transition-[stroke] duration-150 ease-out group-hover/hole:stroke-hole-hover-stroke motion-reduce:transition-none"
              cx={point.x}
              cy={point.y}
              r={0.48}
            />
            {isTarget && (
              <circle
                className="animate-target-pulse fill-none stroke-accent-bright stroke-[0.08] motion-reduce:animate-none"
                cx={point.x}
                cy={point.y}
                r={0.5}
              />
            )}
            {piece && (
              <circle
                className={`stroke-[0.035] transition-[filter] duration-150 ease-out group-hover/hole:brightness-[1.15] motion-reduce:transition-none ${MARBLE_STYLES[piece]}${!game.winner && piece === game.turn ? " animate-turn-pulse motion-reduce:animate-none" : ""}`}
                cx={point.x}
                cy={point.y}
                r={0.4}
              />
            )}
            {isSelected && <circle className="fill-none stroke-accent-bright stroke-[0.09]" cx={point.x} cy={point.y} r={0.52} />}
          </g>
        );
      })}
    </svg>
  );
}
