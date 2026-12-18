# ProvablyFairLottery.sol — simple explanation

> Educational demo only. Not audited. Never deploy with real funds without a professional audit and legal advice (lotteries are regulated in most countries).

## The big idea
A normal lottery asks you to trust the organizer. A provably fair lottery removes trust:
the winner is chosen by randomness that anyone can verify afterwards.

Two common ways:
1. **Commit–reveal** (what the LottoForge website demonstrates): before tickets close,
   the organizer publishes `SHA-256(secret seed)`. After closing, they reveal the seed.
   Anyone can hash it and check it matches — so the seed was fixed before the draw,
   and the winner index is `hash(seed + round) mod totalTickets`.
2. **Chainlink VRF** (what this contract uses): an oracle network generates randomness
   with a cryptographic proof. The contract only accepts the result from the VRF
   coordinator address, so even the owner cannot fake it.

## Line by line (key parts)
- `ticketPrice` — every ticket costs the same. Fair and simple.
- `houseFeeBps` — house fee in basis points. `500` = 5%. The winner gets the rest.
- `players[]` — one entry per ticket. Buy 3 tickets, your address appears 3 times,
  so your win chance is exactly 3 / totalTickets.
- `enter()` — `payable` means it receives ETH. It checks the round is open and the
  amount is exactly the ticket price, then records the player and emits an event.
- `prizePool()` — tickets × price. No hidden money.
- `draw()` — `onlyOwner`: only the owner can start the draw. It closes entries first,
  then requests randomness from Chainlink VRF. Nobody knows the result yet.
- `fulfillRandomWords()` — Chainlink calls this back. It checks the caller really is
  the coordinator, picks `randomWords[0] % players.length`, pays the winner and the fee,
  clears the players and opens the next round.
- Events (`Entered`, `DrawRequested`, `Winner`) — public log anyone can audit on Etherscan.

## What you would add for production
- Reentrancy guard, pull-payments instead of push, minimum players / refund if too few,
  draw timeout, pause switch, full test suite (Foundry/Hardhat), audit, legal licence.
