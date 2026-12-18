"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { commitHash, randomSeed, winningIndex, verifyRound, payout, winProbability, BOT_NAMES } from "../lib/lotto";

type Player = { name: string; balance: number; bot?: boolean };
type Ticket = { owner: string; number: number };
type History = { round: number; commit: string; seed: string; winner: string; winnerIndex: number; pool: number; prize: number; tickets: number };

const CONTRACT = `// ProvablyFairLottery.sol (short view — full code in the GitHub repo)
function enter() external payable {
  require(roundOpen, "round closed");
  require(msg.value == ticketPrice, "wrong ticket price");
  players.push(msg.sender); // 1 entry = 1 chance
}
function draw() external onlyOwner {
  roundOpen = false;
  coordinator.requestRandomWords(...); // Chainlink VRF
}
function fulfillRandomWords(uint256, uint256[] calldata randomWords) external {
  require(msg.sender == address(coordinator), "only VRF");
  uint256 winnerIndex = randomWords[0] % players.length;
  // pay winner (pool - house fee), open next round
}`;

export default function Home() {
  const [tab, setTab] = useState<"play" | "verify" | "contract" | "learn">("play");
  const [round, setRound] = useState(1);
  const [seed, setSeed] = useState("");
  const [commit, setCommit] = useState("");
  const [phase, setPhase] = useState<"open" | "drawing" | "done">("open");
  const [players, setPlayers] = useState<Player[]>([
    { name: "You", balance: 1000 },
    ...BOT_NAMES.slice(0, 5).map(n => ({ name: n, balance: 1000, bot: true })),
  ]);
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [ticketPrice, setTicketPrice] = useState(10);
  const [maxTickets, setMaxTickets] = useState(50);
  const [houseFee, setHouseFee] = useState(5);
  const [buyCount, setBuyCount] = useState(1);
  const [seconds, setSeconds] = useState(60);
  const [autoTimer, setAutoTimer] = useState(false);
  const [spinNumber, setSpinNumber] = useState<number | null>(null);
  const [winner, setWinner] = useState<History | null>(null);
  const [history, setHistory] = useState<History[]>([]);
  const [msg, setMsg] = useState("");
  const [vSeed, setVSeed] = useState(""); const [vRound, setVRound] = useState(1);
  const [vCommit, setVCommit] = useState(""); const [vTotal, setVTotal] = useState(0); const [vIndex, setVIndex] = useState(0);
  const [vResult, setVResult] = useState<string>("");
  const stateRef = useRef({ phase, tickets, players, seed, commit, round, ticketPrice, houseFee });
  stateRef.current = { phase, tickets, players, seed, commit, round, ticketPrice, houseFee };

  const pool = tickets.length * ticketPrice;
  const myTickets = tickets.filter(t => t.owner === "You").length;
  const biggest = history.reduce((m, h) => Math.max(m, h.prize), 0);

  async function startRound(r: number) {
    const s = randomSeed();
    setSeed(s); setCommit(await commitHash(s, r)); setTickets([]); setWinner(null); setSpinNumber(null); setPhase("open"); setSeconds(60);
  }
  useEffect(() => { startRound(1); }, []);

  function buy(name: string, count: number) {
    const st = stateRef.current;
    if (st.phase !== "open") return;
    setPlayers(ps => {
      const p = ps.find(x => x.name === name); if (!p) return ps;
      const afford = Math.floor(p.balance / st.ticketPrice);
      const room = maxTickets - st.tickets.length;
      const n = Math.max(0, Math.min(count, afford, room));
      if (n === 0) { if (name === "You") setMsg("Not enough demo coins, or the round is full."); return ps; }
      setTickets(ts => [...ts, ...Array.from({ length: n }, (_, i) => ({ owner: name, number: ts.length + i + 1 }))]);
      if (name === "You") setMsg(`Bought ${n} ticket(s). Good luck!`);
      return ps.map(x => x.name === name ? { ...x, balance: x.balance - n * st.ticketPrice } : x);
    });
  }

  // bots keep the pool lively
  useEffect(() => {
    const id = setInterval(() => {
      const st = stateRef.current;
      if (st.phase !== "open" || st.tickets.length >= maxTickets) return;
      const bots = st.players.filter(p => p.bot && p.balance >= st.ticketPrice);
      if (!bots.length) return;
      const b = bots[Math.floor(Math.random() * bots.length)];
      buy(b.name, 1 + Math.floor(Math.random() * 3));
    }, 2600);
    return () => clearInterval(id);
  }, [maxTickets]);

  useEffect(() => {
    if (!autoTimer || phase !== "open") return;
    if (seconds <= 0) { draw(); return; }
    const id = setTimeout(() => setSeconds(s => s - 1), 1000);
    return () => clearTimeout(id);
  }, [autoTimer, seconds, phase]);

  async function draw() {
    const st = stateRef.current;
    if (st.phase !== "open") return;
    if (st.tickets.length === 0) { setMsg("No tickets yet — buy one first, or wait for bots."); return; }
    setPhase("drawing"); setMsg("");
    const idx = await winningIndex(st.seed, st.round, st.tickets.length);
    let ticks = 0;
    const spin = setInterval(() => {
      setSpinNumber(1 + Math.floor(Math.random() * st.tickets.length));
      ticks++;
      if (ticks > 22) {
        clearInterval(spin);
        setSpinNumber(idx + 1);
        const winTicket = st.tickets[idx];
        const poolNow = st.tickets.length * st.ticketPrice;
        const { prize } = payout(poolNow, st.houseFee);
        const h: History = { round: st.round, commit: st.commit, seed: st.seed, winner: winTicket.owner, winnerIndex: idx, pool: poolNow, prize, tickets: st.tickets.length };
        setWinner(h); setHistory(prev => [h, ...prev]);
        setPlayers(ps => ps.map(p => p.name === winTicket.owner ? { ...p, balance: p.balance + prize } : p));
        setPhase("done");
      }
    }, 110);
  }

  async function runVerify() {
    const r = await verifyRound(vSeed.trim(), vRound, vCommit.trim(), vTotal, vIndex);
    setVResult(r.ok
      ? `✅ VERIFIED. Hash matches the published commit, and winning ticket index is ${r.index} (ticket #${r.index + 1}). The draw was fair.`
      : `❌ DOES NOT MATCH. Recomputed commit: ${r.commit.slice(0, 24)}… winning index: ${r.index}. Commit match: ${r.commitMatch ? "yes" : "NO"}, index match: ${r.indexMatch ? "yes" : "NO"}.`);
  }
  function loadVerify(h: History) {
    setTab("verify"); setVSeed(h.seed); setVRound(h.round); setVCommit(h.commit); setVTotal(h.tickets); setVIndex(h.winnerIndex); setVResult("");
  }
  function addWallet() {
    const name = prompt("Demo player name?"); if (!name) return;
    if (players.some(p => p.name === name)) { setMsg("That name already exists."); return; }
    setPlayers(ps => [...ps, { name, balance: 1000 }]);
  }

  const ballColors = ["bg-yellow-400 text-black", "bg-fuchsia-500", "bg-cyan-400 text-black", "bg-emerald-400 text-black", "bg-orange-500", "bg-violet-500"];
  const tabs = [["play", "🎰 Play"], ["verify", "🔍 Verify fairness"], ["contract", "📜 Solidity contract"], ["learn", "🎓 Learn"]] as const;

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="text-center fadeup">
        <div className="text-5xl">🎰</div>
        <h1 className="mt-2 text-4xl font-extrabold tracking-tight">Lotto<span className="text-yellow-400">Forge</span></h1>
        <p className="mx-auto mt-2 max-w-2xl text-slate-300">An advanced <b>provably fair</b> lottery lab. The winning seed is locked by a SHA-256 hash <i>before</i> tickets close — after the draw, anyone can verify nobody cheated.</p>
        <p className="mx-auto mt-3 max-w-2xl rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-2 text-sm text-amber-200">⚠️ Demo coins only. No real money, no gambling, nothing to win or lose. Educational project.</p>
      </header>

      <nav className="mt-6 flex flex-wrap justify-center gap-2">
        {tabs.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-full px-4 py-2 text-sm font-semibold ${tab === k ? "bg-yellow-400 text-black" : "bg-white/10 hover:bg-white/20"}`}>{label}</button>
        ))}
      </nav>

      {tab === "play" && (
        <div className="mt-6 grid gap-5 lg:grid-cols-3">
          <section className="rounded-2xl border border-white/10 bg-white/5 p-5 lg:col-span-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold">Round #{round} {phase === "open" ? "· 🟢 Open" : phase === "drawing" ? "· 🎡 Drawing…" : "· 🏁 Finished"}</h2>
              <div className="text-right">
                <div className="text-xs uppercase tracking-wide text-slate-400">Prize pool</div>
                <div className="text-3xl font-extrabold text-yellow-300">{pool} CF</div>
                <div className="text-xs text-slate-400">winner gets {payout(pool, houseFee).prize} CF after {houseFee}% house fee</div>
              </div>
            </div>

            <div className="mt-4 rounded-xl bg-black/40 p-4 text-sm">
              <div className="font-semibold text-emerald-300">🔒 Fairness commit (published before draw)</div>
              <div className="mt-1 break-all font-mono text-xs text-slate-300">SHA-256(seed) = {commit || "…"}</div>
              <div className="mt-1 text-xs text-slate-400">The secret seed itself stays hidden until the draw. Because this hash is already public, the seed cannot be changed later.</div>
              {phase === "done" && winner && <div className="mt-2 break-all font-mono text-xs text-yellow-200">Revealed seed: {winner.seed}</div>}
            </div>

            <div className="mt-5 flex flex-col items-center">
              <div className={`flex h-28 w-28 items-center justify-center rounded-full text-4xl font-extrabold ${phase === "drawing" ? "ballspin bg-fuchsia-500" : winner ? "glowpulse bg-yellow-400 text-black" : "bg-white/10"}`}>
                {spinNumber ?? "?"}
              </div>
              <div className="mt-2 text-sm text-slate-300">{phase === "drawing" ? "Drawing…" : winner ? `🏆 Ticket #${winner.winnerIndex + 1} — ${winner.winner} wins ${winner.prize} CF!` : `${tickets.length}/${maxTickets} tickets sold`}</div>
            </div>

            <div className="mt-5 flex flex-wrap gap-2">
              {tickets.length === 0 && <span className="text-sm text-slate-400">No tickets yet. Bots buy every few seconds — or buy yours now.</span>}
              {tickets.map((t, i) => (
                <span key={i} title={t.owner} className={`flex h-9 w-9 items-center justify-center rounded-full text-xs font-bold ${winner && winner.winnerIndex === i ? "bg-yellow-300 text-black ring-4 ring-yellow-500/50" : ballColors[i % ballColors.length]} ${t.owner === "You" ? "ring-2 ring-white" : ""}`}>{t.number}</span>
              ))}
            </div>
            <div className="mt-2 text-xs text-slate-400">White ring = your tickets. Hover a ball to see its owner.</div>

            <div className="mt-6 grid gap-3 sm:grid-cols-4">
              <label className="text-sm">Ticket price (CF)<input type="number" min={1} value={ticketPrice} disabled={tickets.length > 0} onChange={e => setTicketPrice(Math.max(1, Number(e.target.value) || 1))} className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2 disabled:opacity-50" /></label>
              <label className="text-sm">Max tickets<input type="number" min={2} value={maxTickets} onChange={e => setMaxTickets(Math.max(2, Number(e.target.value) || 2))} className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2" /></label>
              <label className="text-sm">House fee %<input type="number" min={0} max={50} value={houseFee} onChange={e => setHouseFee(Math.min(50, Math.max(0, Number(e.target.value) || 0)))} className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2" /></label>
              <label className="text-sm">Buy tickets<input type="number" min={1} value={buyCount} onChange={e => setBuyCount(Math.max(1, Number(e.target.value) || 1))} className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2" /></label>
            </div>
            <div className="mt-4 flex flex-wrap gap-3">
              <button onClick={() => buy("You", buyCount)} disabled={phase !== "open"} className="rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black disabled:opacity-40">🎟️ Buy {buyCount} ticket(s) · {buyCount * ticketPrice} CF</button>
              <button onClick={draw} disabled={phase !== "open"} className="rounded-xl bg-fuchsia-600 px-5 py-3 font-bold disabled:opacity-40">🎡 Close & draw now</button>
              {phase === "done" && <button onClick={() => { const r = round + 1; setRound(r); startRound(r); }} className="rounded-xl bg-emerald-500 px-5 py-3 font-bold text-black">▶ Start round #{round + 1}</button>}
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={autoTimer} onChange={e => setAutoTimer(e.target.checked)} /> Auto-draw timer {autoTimer && phase === "open" ? `(${seconds}s)` : ""}</label>
            </div>
            {msg && <p className="mt-3 text-sm text-cyan-200">{msg}</p>}
          </section>

          <aside className="space-y-5">
            <section className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <h3 className="font-bold">👛 Wallets (demo coins)</h3>
              <ul className="mt-3 space-y-2 text-sm">
                {players.map(p => (
                  <li key={p.name} className="flex justify-between rounded-lg bg-black/30 px-3 py-2">
                    <span>{p.bot ? "🤖" : "🧑"} {p.name} <span className="text-slate-400">· {tickets.filter(t => t.owner === p.name).length} tickets</span></span>
                    <b className={p.name === "You" ? "text-yellow-300" : ""}>{p.balance} CF</b>
                  </li>
                ))}
              </ul>
              <button onClick={addWallet} className="mt-3 rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/20">+ Add player wallet</button>
              <button onClick={() => setPlayers(ps => ps.map(p => p.name === "You" ? { ...p, balance: p.balance + 1000 } : p))} className="ml-2 mt-3 rounded-lg bg-white/10 px-3 py-2 text-sm font-semibold hover:bg-white/20">Top up +1000 demo CF</button>
            </section>
            <section className="rounded-2xl border border-white/10 bg-white/5 p-5 text-sm">
              <h3 className="font-bold">📊 Stats & your odds</h3>
              <div className="mt-3 space-y-1 text-slate-300">
                <div>Your tickets: <b>{myTickets}</b> / {tickets.length}</div>
                <div>Your win chance: <b className="text-yellow-300">{winProbability(myTickets, tickets.length).toFixed(1)}%</b></div>
                <div>Rounds played: <b>{history.length}</b></div>
                <div>Biggest win: <b>{biggest} CF</b></div>
              </div>
              <p className="mt-3 text-xs text-slate-400">Probability calculator: chance = your tickets ÷ total tickets. Buying more tickets raises your chance linearly — there is no lucky number.</p>
            </section>
          </aside>

          <section className="rounded-2xl border border-white/10 bg-white/5 p-5 lg:col-span-3">
            <h3 className="font-bold">🧾 Round history — every draw can be re-verified</h3>
            {history.length === 0 ? <p className="mt-2 text-sm text-slate-400">No rounds yet. Finish a draw and it will appear here with its revealed seed.</p> : (
              <div className="mt-3 overflow-x-auto"><table className="w-full text-left text-sm">
                <thead className="text-slate-400"><tr><th className="py-2 pr-3">Round</th><th className="pr-3">Winner</th><th className="pr-3">Prize</th><th className="pr-3">Tickets</th><th className="pr-3">Seed hash (commit)</th><th className="pr-3">Revealed seed</th><th></th></tr></thead>
                <tbody>{history.map(h => (
                  <tr key={h.round} className="border-t border-white/10">
                    <td className="py-2 pr-3">#{h.round}</td><td className="pr-3">🏆 {h.winner} (ticket #{h.winnerIndex + 1})</td><td className="pr-3">{h.prize} CF</td><td className="pr-3">{h.tickets}</td>
                    <td className="max-w-[160px] truncate pr-3 font-mono text-xs">{h.commit}</td><td className="max-w-[140px] truncate pr-3 font-mono text-xs">{h.seed}</td>
                    <td><button onClick={() => loadVerify(h)} className="rounded-lg bg-cyan-500/20 px-3 py-1 font-semibold text-cyan-200 hover:bg-cyan-500/30">Verify</button></td>
                  </tr>))}</tbody>
              </table></div>
            )}
          </section>
        </div>
      )}

      {tab === "verify" && (
        <section className="mx-auto mt-6 max-w-2xl rounded-2xl border border-white/10 bg-white/5 p-6 fadeup">
          <h2 className="text-xl font-bold">🔍 Fairness verifier</h2>
          <p className="mt-2 text-sm text-slate-300">Paste a revealed seed and the round details. We recompute the SHA-256 commit and the winning ticket in your browser. If both match what was published, the organizer could not have changed the result after tickets closed.</p>
          <div className="mt-4 grid gap-3">
            <label className="text-sm">Revealed seed<input value={vSeed} onChange={e => setVSeed(e.target.value)} className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2 font-mono text-xs" placeholder="e.g. 9f2c…" /></label>
            <label className="text-sm">Published commit hash<input value={vCommit} onChange={e => setVCommit(e.target.value)} className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2 font-mono text-xs" placeholder="SHA-256 shown before the draw" /></label>
            <div className="grid grid-cols-3 gap-3">
              <label className="text-sm">Round<input type="number" value={vRound} onChange={e => setVRound(Number(e.target.value))} className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2" /></label>
              <label className="text-sm">Total tickets<input type="number" value={vTotal} onChange={e => setVTotal(Number(e.target.value))} className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2" /></label>
              <label className="text-sm">Winning index (0-based)<input type="number" value={vIndex} onChange={e => setVIndex(Number(e.target.value))} className="mt-1 w-full rounded-lg bg-black/40 px-3 py-2" /></label>
            </div>
            <button onClick={runVerify} className="rounded-xl bg-yellow-400 px-5 py-3 font-bold text-black">Recompute & verify</button>
            {vResult && <p className="rounded-xl bg-black/40 p-4 text-sm">{vResult}</p>}
          </div>
        </section>
      )}

      {tab === "contract" && (
        <section className="mx-auto mt-6 max-w-3xl rounded-2xl border border-white/10 bg-white/5 p-6 fadeup">
          <h2 className="text-xl font-bold">📜 Solidity: ProvablyFairLottery.sol</h2>
          <p className="mt-2 text-sm text-slate-300">The real on-chain version lives in the GitHub repo under <code className="text-yellow-200">contracts/</code>, with a line-by-line guide. On-chain, fairness comes from <b>Chainlink VRF</b>: an oracle network returns randomness with a cryptographic proof, and the contract only accepts it from the VRF coordinator — even the owner cannot fake the result.</p>
          <pre className="mt-4 overflow-x-auto rounded-xl bg-black/50 p-4 text-xs leading-relaxed text-emerald-200">{CONTRACT}</pre>
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-slate-300">
            <li><b>enter()</b> — exact ticket price, one entry per ticket, event emitted.</li>
            <li><b>draw()</b> — owner closes entries, requests VRF randomness. Result unknown to everyone.</li>
            <li><b>fulfillRandomWords()</b> — VRF callback picks winner, pays pool minus house fee, opens next round.</li>
            <li>Educational only — not audited, lotteries are regulated. Never deploy with real funds as-is.</li>
          </ul>
        </section>
      )}

      {tab === "learn" && (
        <section className="mx-auto mt-6 max-w-3xl space-y-4 fadeup">
          {[
            ["🤔 Why can a normal online lottery cheat?", "Because the organizer picks the winner on their own server. They could quietly re-roll until a friend wins, and you would never know. Trust is the whole system."],
            ["🔒 Commit–reveal: the fix used here", "Step 1 — before tickets close, publish SHA-256(secret seed). The hash proves the seed exists but reveals nothing. Step 2 — close tickets. Step 3 — reveal the seed. Anyone hashes it: if it matches the published hash, the seed was fixed before the draw. Winner = hash(seed + round) mod total tickets — fully deterministic, anyone can recompute it in the Verify tab."],
            ["🎲 Chainlink VRF: the on-chain fix", "Smart contracts cannot generate secret randomness (everything on-chain is public). Chainlink VRF is an oracle that generates randomness off-chain with a mathematical proof, then delivers it on-chain. The contract verifies the proof, so the number is unpredictable before delivery and unchangeable after."],
            ["📐 Your real odds", "Win chance = your tickets ÷ total tickets. 5 of 50 tickets = 10%. House fee means the expected return is always below the ticket price over time — that is how every lottery makes money. Play demo coins, learn the maths, keep your real money."],
          ].map(([h, b]) => (
            <article key={h} className="rounded-2xl border border-white/10 bg-white/5 p-5">
              <h3 className="font-bold">{h}</h3><p className="mt-2 text-sm leading-relaxed text-slate-300">{b}</p>
            </article>
          ))}
        </section>
      )}

      <footer className="mt-10 text-center text-xs text-slate-500">LottoForge · Tool #55 · Built with Next.js, TypeScript, Tailwind CSS · Demo coins only — no real money, no gambling.</footer>
    </main>
  );
}
