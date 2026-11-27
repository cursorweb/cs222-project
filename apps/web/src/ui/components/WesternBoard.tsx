import type { CheckersMove, Position, WesternCheckersState } from "@arcade/games";
import { Crown } from "lucide-react";
import { samePosition, squareName } from "../shared";

interface WesternBoardProps {
  game: WesternCheckersState;
  selected: Position | null;
  targets: CheckersMove[];
  onSquare: (position: Position) => void;
}

const PIECE_STYLES = {
  black: "border-[#84343f] bg-[radial-gradient(circle_at_34%_28%,#8b3541,#2a0e13_48%,#080405_100%)] shadow-[inset_0_3px_4px_rgba(255,255,255,0.16),inset_0_-7px_10px_rgba(0,0,0,0.75),0_5px_8px_rgba(0,0,0,0.5)]",
  white: "border-[#ffe7e1] bg-[radial-gradient(circle_at_34%_28%,#fffaf7,#e8c4bf_48%,#ad6266_100%)] shadow-[inset_0_3px_4px_rgba(255,255,255,0.85),inset_0_-7px_10px_rgba(118,46,52,0.35),0_5px_8px_rgba(0,0,0,0.45)]",
} as const;



export function WesternBoard({ game, selected, targets, onSquare }: WesternBoardProps) {
  return (
    <div className="w-full rounded-[22px] bg-(image:--board-frame-surface) p-3 shadow-board-frame max-[560px]:rounded-2xl max-[560px]:p-2">
      <div className="grid aspect-square w-full grid-cols-8 grid-rows-8 overflow-hidden rounded-xl" role="grid" aria-label="Western checkers board">
        {game.board.flatMap((row, r) =>
          row.map((piece, c) => {
            const position = { row: r, col: c };
            const isSelected = selected !== null && samePosition(selected, position);
            const isTarget = targets.some((move) => samePosition(move.to, position));
            const lastMove = selected === null ? game.lastMove : undefined;
            const isLastMoveSource = lastMove !== undefined && samePosition(lastMove.from, position);
            const isLastMoveStep = lastMove !== undefined && !isLastMoveSource
              && lastMove.path.some((step) => samePosition(step, position));
            const isKing = piece === "D" || piece === "L";
            const isWhite = piece !== "d" && piece !== "D";
            const toMove = !game.winner && (isWhite ? "light" : "dark") === game.turn;
            const label = piece
              ? `${isWhite ? "Light" : "Dark"}${isKing ? " king" : " piece"}, ${squareName(position)}`
              : `Empty, ${squareName(position)}`;

            return (
              <button
                key={`${r}-${c}`}
                type="button"
                role="gridcell"
                aria-label={label}
                aria-selected={isSelected}
                className={`group relative grid min-h-0 min-w-0 cursor-pointer place-items-center border-0 p-0 ${(r + c) % 2
                  ? "bg-(image:--cell-dark) hover:bg-(image:--cell-dark-hover)"
                  : "bg-(image:--cell-light) hover:bg-(image:--cell-light-hover)"
                  }${isSelected ? " shadow-cell-selected" : ""}${isLastMoveSource ? " after:absolute after:inset-0 after:bg-accent/22 after:content-['']" : ""}${isLastMoveStep ? " after:absolute after:inset-0 after:bg-accent-bright/10 after:content-['']" : ""}${isTarget
                    ? " before:absolute before:z-1 before:size-[24%] before:rounded-full before:bg-accent-bright before:opacity-95 before:shadow-target-dot before:content-[''] hover:before:scale-[1.15] has-[>span]:before:size-[86%] has-[>span]:before:border-4 has-[>span]:before:border-accent-bright has-[>span]:before:bg-transparent has-[>span]:before:shadow-target-ring"
                    : ""
                  }`}
                onClick={() => onSquare(position)}
              >
                {piece && (
                  <span
                    className={`relative z-2 inline-grid aspect-square size-[70%] place-items-center rounded-full border-2 transition-[transform,filter] duration-160 ease-out group-hover:-translate-y-px group-hover:scale-[1.04] motion-reduce:transition-none ${PIECE_STYLES[isWhite ? "white" : "black"]}`}
                  >
                    {isKing && (
                      <Crown
                        className={`size-[46%] ${isWhite ? "text-king-text" : "text-accent-bright"}`}
                        strokeWidth={2.4}
                        aria-hidden="true"
                      />
                    )}
                  </span>
                )}
              </button>
            );
          }),
        )}
      </div>
    </div>
  );
}
