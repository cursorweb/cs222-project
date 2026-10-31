import { useState } from "react";
import { createWesternCheckersGame, type GameType } from "@arcade/games";
const games: { id: GameType; label: string }[] = [{ id: "western-checkers", label: "Checkers" }, { id: "chinese-checkers", label: "Chinese Checkers" }];
export function App() {
  const [selected, setSelected] = useState<GameType>("western-checkers");
  const game = createWesternCheckersGame();
  return <main className="shell">
    <header><a className="brand" href="#home"><b>A</b> arcade<span>.io</span></a><nav><a className="active" href="#games">Games</a><a href="#ranked">Ranked</a><a href="#community">Community</a></nav><button className="guest">Guest ?</button></header>
    <section className="intro"><div><small>THE ARCADE FOR YOUR NEXT MOVE</small><h1>Good games.<br/><span>Great rivalries.</span></h1><p>Jump into a quick match, find your rhythm, and climb the ranks.</p></div><label className="online">? MATCHMAKING ONLINE</label></section>
    <section className="layout"><aside><label className="kicker">PICK YOUR GAME <span>02</span></label>{games.map((g,i)=><button key={g.id} onClick={()=>setSelected(g.id)} className={`game ${selected===g.id?"chosen":""}`}><i>{i?"?":"?"}</i><span><b>{g.label}</b><small>{i?"Coming soon · 2–6 players":"Classic strategy · 2 players"}</small></span><em>?</em></button>)}<div className="rank"><small>YOUR RANK</small><h2>— <span>unranked</span></h2><hr/><p>Play your first match to get placed.</p></div></aside>
    <article><div className="title"><div><small>QUICK PLAY</small><h2>{selected==="western-checkers"?"Checkers":"Chinese Checkers"}</h2></div><label>CASUAL</label></div>{selected==="western-checkers"?<div className="board" aria-label="Checkers starting board">{game.board.flatMap((row,r)=>row.map((piece,c)=><div key={`${r}-${c}`} className={`cell ${(r+c)%2?"dark":"light"}`}>{piece&&<span className={`piece ${piece.toLowerCase()==="d"?"black":"white"}`}/>}</div>))}</div>:<div className="soon"><strong>?</strong><h2>Chinese Checkers</h2><p>The star board is being prepared. Check back soon.</p></div>}<div className="play"><small>? READY TO PLAY</small><button disabled={selected!=="western-checkers"}>Find a match ?</button></div></article></section>
    <footer>ARCADE.IO · PLAY WELL <span>BUILT FOR THE NEXT MOVE</span></footer>
  </main>;
}
