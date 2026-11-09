import { useMemo, useState } from "react";
import {
  applyCheckersMove,
  createWesternCheckersGame,
  getLegalMoves,
  type GameType,
  type Position,
  type WesternCheckersState,
} from "@arcade/games";

const games: { id: GameType; label: string }[] = [
  { id: "western-checkers", label: "Checkers" },
  { id: "chinese-checkers", label: "Chinese Checkers" },
];
const samePosition = (a: Position, b: Position) => a.row === b.row && a.col === b.col;
const squareName = ({ row, col }: Position) => `${String.fromCharCode(97 + col)}${8 - row}`;

export function App() {
  const [selected, setSelected] = useState<GameType>("western-checkers");
  const [game, setGame] = useState<WesternCheckersState>(createWesternCheckersGame);
  const [selectedSquare, setSelectedSquare] = useState<Position | null>(null);
  const legalMoves = useMemo(() => getLegalMoves(game), [game]);
  const selectedMoves = selectedSquare ? getLegalMoves(game, selectedSquare) : [];

  function handleSquareClick(position: Position) {
    const chosenMove = selectedMoves.find((move) => samePosition(move.to, position));
    if (chosenMove) {
      const nextGame = applyCheckersMove(game, chosenMove);
      setGame(nextGame);
      setSelectedSquare(nextGame.continuation ?? null);
      return;
    }

    const piece = game.board[position.row][position.col];
    const belongsToCurrentPlayer = game.turn === "dark"
      ? piece === "d" || piece === "D"
      : piece === "l" || piece === "L";
    if (belongsToCurrentPlayer && getLegalMoves(game, position).length > 0) {
      setSelectedSquare(position);
    } else {
      setSelectedSquare(null);
    }
  }

  function startNewGame() {
    setGame(createWesternCheckersGame());
    setSelectedSquare(null);
  }

  const status = game.winner
    ? `${game.winner === "dark" ? "Dark" : "Light"} wins!`
    : `${game.turn === "dark" ? "Dark" : "Light"} to move${game.continuation ? " - continue the capture" : ""}`;

  return <main className="shell">
    <header><a className="brand" href="#home"><b>A</b> arcade<span>.io</span></a><nav><a className="active" href="#games">Games</a><a href="#ranked">Ranked</a><a href="#community">Community</a></nav><button className="guest">Guest</button></header>
    <section className="intro"><div><small>THE ARCADE FOR YOUR NEXT MOVE</small><h1>Good games.<br/><span>Great rivalries.</span></h1><p>Jump into a quick match, find your rhythm, and climb the ranks.</p></div><label className="online">MATCHMAKING ONLINE</label></section>
    <section className="layout"><aside><label className="kicker">PICK YOUR GAME <span>02</span></label>{games.map((g,i)=><button key={g.id} onClick={()=>setSelected(g.id)} className={`game ${selected===g.id?"chosen":""}`}><i>{i ? "C" : "D"}</i><span><b>{g.label}</b><small>{i?"Coming soon - 2-6 players":"Classic strategy - 2 players"}</small></span><em>+</em></button>)}<div className="rank"><small>YOUR RANK</small><h2>- <span>unranked</span></h2><hr/><p>Play your first match to get placed.</p></div></aside>
    <article><div className="title"><div><small>QUICK PLAY</small><h2>{selected==="western-checkers"?"Checkers":"Chinese Checkers"}</h2></div><label>LOCAL GAME</label></div>
      {selected==="western-checkers" ? <>
        <p className="turn-status" aria-live="polite">{status}</p>
        <div className="board" role="grid" aria-label="Interactive Checkers board">{game.board.flatMap((row,r)=>row.map((piece,c)=>{
          const position = { row: r, col: c };
          const isSelected = selectedSquare !== null && samePosition(selectedSquare, position);
          const isTarget = selectedMoves.some((move) => samePosition(move.to, position));
          const label = piece
            ? `${piece === "d" || piece === "D" ? "Dark" : "Light"}${piece === "D" || piece === "L" ? " king" : " piece"}, ${squareName(position)}`
            : `Empty, ${squareName(position)}`;
          return <button key={`${r}-${c}`} type="button" role="gridcell" aria-label={label} aria-selected={isSelected} className={`cell ${(r+c)%2?"dark":"light"} ${isSelected?"selected":""} ${isTarget?"target":""}`} onClick={()=>handleSquareClick(position)}>
            {piece && <span className={`piece ${piece.toLowerCase()==="d"?"black":"white"} ${piece === "D" || piece === "L" ? "king" : ""}`}>{piece === "D" || piece === "L" ? "K" : ""}</span>}
          </button>;
        }))}</div>
        <div className="play"><small>{legalMoves.length} LEGAL MOVE{legalMoves.length===1?"":"S"}</small><button onClick={startNewGame}>New game</button></div>
      </> : <div className="soon"><strong>C</strong><h2>Chinese Checkers</h2><p>The star board is being prepared. Check back soon.</p></div>}
    </article></section>
    <footer>ARCADE.IO - PLAY WELL <span>BUILT FOR THE NEXT MOVE</span></footer>
  </main>;
}
