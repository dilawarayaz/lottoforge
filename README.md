# LottoForge — Provably Fair Lottery Lab

An advanced **provably fair** lottery you can run and audit in your browser.
Demo coins only — no real money, no gambling. Educational project.

**Live demo:** https://lottoforge-dilawars-projects-825d5766.vercel.app/

## How fairness works (commit–reveal)
1. A round starts and a secret seed is generated.
2. `SHA-256(seed)` is published **before** tickets close — the seed is now locked,
   but nobody can see it.
3. Players buy tickets into a prize pool.
4. The draw reveals the seed. Winning ticket = `hash(seed + round) mod totalTickets`.
5. Anyone can paste the seed into the **Verify fairness** tab and recompute both the
   commit hash and the winner. If they match, the draw could not have been rigged.

## Features
- Demo wallets (you + bot players buying tickets live), add your own player
- Ticket price, max tickets, house fee %, auto-draw timer, animated draw
- Prize pool, payout calculation, win-probability calculator, stats
- Round history with commit hash + revealed seed + one-click verify
- Fairness verifier anyone can use
- Learn panel: commit–reveal, Chainlink VRF, real odds
- Real Solidity contract in [`contracts/ProvablyFairLottery.sol`](contracts/ProvablyFairLottery.sol)
  (Chainlink VRF style) with a [line-by-line guide](contracts/README.md)

## Tech stack
Next.js (App Router) · TypeScript · Tailwind CSS · WebCrypto SHA-256 · 100% client-side, no API keys

## Run locally
```bash
npm install
npm run dev
```
Tests: `npx tsx test-lib.mts`
