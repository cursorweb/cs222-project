import { CHINESE_HOLES, getChineseCheckersPlayers, type ChineseCheckersMove, type ChineseCheckersState, type ChinesePlayerColor } from "@arcade/games";
import { Check } from "lucide-react";
import { playerName } from "../shared";
import { PIECE_FILL } from "../pieces";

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

const PADDING = 0.9;
const VIEW_MIN_X = CHINESE_BOUNDS.minX - PADDING;
const VIEW_MIN_Y = CHINESE_BOUNDS.minY - PADDING;
const VIEW_W = CHINESE_BOUNDS.maxX - CHINESE_BOUNDS.minX + PADDING * 2;
const VIEW_H = CHINESE_BOUNDS.maxY - CHINESE_BOUNDS.minY + PADDING * 2;
const HOLE_R = 0.48;
const HOME_R = 0.52;

function toPercent(point: { x: number; y: number }) {
  return {
    left: ((point.x - VIEW_MIN_X) / VIEW_W) * 100,
    top: ((point.y - VIEW_MIN_Y) / VIEW_H) * 100,
    size: ((HOLE_R * 2) / VIEW_W) * 100,
    homeSize: ((HOME_R * 2) / VIEW_W) * 100,
  };
}

/** Marbles use the shared, themed piece colors (holes supply the depth, so no shadow). */
const MARBLE_STYLES: Record<ChinesePlayerColor, string> = PIECE_FILL;

const HOME_STYLES: Record<ChinesePlayerColor, string> = {
  dark: "bg-[#5a171f]/72",
  light: "bg-[#f3ddd7]/72",
  red: "bg-[#d6455d]/62",
  blue: "bg-[#3d96d8]/60",
  green: "bg-[#42b874]/58",
  yellow: "bg-[#e2b23d]/58",
};

interface HoleProps {
  id: number;
  point: { x: number; y: number };
  piece: ChinesePlayerColor | null;
  isSelected: boolean;
  isTarget: boolean;
  isLastMoveSource: boolean;
  isLastMoveStep: boolean;
  canEndContinuation: boolean;
  turn: ChinesePlayerColor;
  onHole: (id: number) => void;
  homeColor: ChinesePlayerColor | null;
  arm: number | null;
}

function ChineseHole({
  id,
  point,
  piece,
  isSelected,
  isTarget,
  isLastMoveSource,
  isLastMoveStep,
  canEndContinuation,
  turn,
  onHole,
  homeColor,
  arm,
}: HoleProps) {
  const { left, top, size } = toPercent(point);
  const label = canEndContinuation
    ? `${playerName(piece ?? turn)} marble, hole ${id + 1}. Click to end turn`
    : piece
      ? `${playerName(piece)} marble, hole ${id + 1}`
      : `Empty hole ${id + 1}`;

  return (
    <button
      type="button"
      role="gridcell"
      aria-label={label}
      aria-selected={isSelected}
      tabIndex={0}
      className="group/hole absolute grid -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full border-0 bg-transparent p-0 outline-none cursor-pointer"
      style={{ left: `${left}%`, top: `${top}%`, width: `${size}%`, aspectRatio: "1" }}
      onClick={() => onHole(id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onHole(id);
        }
      }}
    >
      <span
        className={`absolute inset-0 rounded-full border border-hole-stroke transition-[border-color] duration-150 ease-out group-hover/hole:border-hole-hover-stroke motion-reduce:transition-none ${
          homeColor
            ? HOME_STYLES[homeColor]
            : arm === null
              ? "bg-(--chinese-hole-center-bg)"
              : "bg-(--chinese-hole-bg)"
        }`}
        aria-hidden="true"
      />

      {isLastMoveSource && (
        <span className="pointer-events-none absolute inset-0 rounded-full bg-accent/20 ring-1 ring-accent/55" aria-hidden="true" />
      )}
      {isLastMoveStep && (
        <span className="pointer-events-none absolute inset-0 rounded-full bg-accent-bright/10 ring-1 ring-accent-bright/28" aria-hidden="true" />
      )}

      {isTarget && (
        <span className="pointer-events-none absolute inset-[-4%] rounded-full border-[3px] border-accent-bright animate-target-pulse motion-reduce:animate-none" aria-hidden="true" />
      )}

      {piece && (
        <span
          className={`relative z-1 block size-[83%] rounded-full border-[1.5px] transition-[filter] duration-150 ease-out group-hover/hole:brightness-[1.15] motion-reduce:transition-none ${MARBLE_STYLES[piece]}`}
          aria-hidden="true"
        />
      )}

      {isSelected && <span className="pointer-events-none absolute inset-[-8%] rounded-full border-[3px] border-accent-bright" aria-hidden="true" />}

      {canEndContinuation && (
        <span className="pointer-events-none absolute inset-0 z-2 grid place-items-center" aria-hidden="true" title="End turn">
          <Check className="size-[55%] stroke-black/75 [stroke-linecap:round] [stroke-linejoin:round]" strokeWidth={5.2} aria-hidden="true" />
          <Check className="absolute size-[55%] stroke-accent-bright [stroke-linecap:round] [stroke-linejoin:round]" strokeWidth={3.2} aria-hidden="true" />
        </span>
      )}
    </button>
  );
}

export function ChineseBoard({ game, selected, targets, onHole }: ChineseBoardProps) {
  const targetIds = new Set(targets.map((move) => move.to));
  const homeByHole = new Map<number, ChinesePlayerColor>();
  for (const setup of getChineseCheckersPlayers(game.playerCount)) {
    for (const hole of CHINESE_HOLES) {
      if (hole.arm === setup.startArm) homeByHole.set(hole.id, setup.color);
    }
  }

  return (
    <div
      className="relative block w-full overflow-visible filter-(--board-filter)"
      style={{ aspectRatio: `${VIEW_W} / ${VIEW_H}` }}
      role="grid"
      aria-label="Chinese checkers board"
    >
      {CHINESE_HOLES.map((hole) => {
        const point = CHINESE_POINTS[hole.id];
        const piece = game.board[hole.id];
        const lastMove = selected === null ? game.lastMove : undefined;
        const isLastMoveSource = lastMove !== undefined && hole.id === lastMove.from;
        const isLastMoveStep = lastMove !== undefined && hole.id !== lastMove.from && lastMove.path.includes(hole.id);
        const canEndContinuation = game.continuation !== undefined && hole.id === game.continuation;

        return (
          <ChineseHole
            key={hole.id}
            id={hole.id}
            point={point}
            piece={piece}
            isSelected={selected === hole.id}
            isTarget={targetIds.has(hole.id)}
            isLastMoveSource={isLastMoveSource}
            isLastMoveStep={isLastMoveStep}
            canEndContinuation={canEndContinuation}
            turn={game.turn}
            onHole={onHole}
            homeColor={homeByHole.get(hole.id) ?? null}
            arm={hole.arm}
          />
        );
      })}
    </div>
  );
}
