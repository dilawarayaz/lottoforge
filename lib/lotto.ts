export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}
export function randomSeed(): string {
  const a = new Uint8Array(16); crypto.getRandomValues(a);
  return Array.from(a).map(b => b.toString(16).padStart(2, "0")).join("");
}
export async function commitHash(seed: string, roundId: number): Promise<string> {
  return sha256(`lottoforge:commit:${roundId}:${seed}`);
}
export async function winningIndex(seed: string, roundId: number, totalTickets: number): Promise<number> {
  if (totalTickets <= 0) return -1;
  const h = await sha256(`lottoforge:draw:${roundId}:${seed}`);
  return Number(BigInt("0x" + h.slice(0, 13)) % BigInt(totalTickets));
}
export async function verifyRound(seed: string, roundId: number, expectedCommit: string, totalTickets: number, expectedIndex: number) {
  const commit = await commitHash(seed, roundId);
  const index = await winningIndex(seed, roundId, totalTickets);
  return { commit, index, commitMatch: commit === expectedCommit, indexMatch: index === expectedIndex, ok: commit === expectedCommit && index === expectedIndex };
}
export function payout(pool: number, houseFeePct: number) {
  const fee = Math.floor(pool * houseFeePct / 100);
  return { fee, prize: pool - fee };
}
export function winProbability(myTickets: number, totalTickets: number): number {
  if (totalTickets <= 0) return 0;
  return Math.min(100, myTickets / totalTickets * 100);
}
export const BOT_NAMES = ["Ayesha", "Bilal", "Chen", "Dana", "Emeka", "Fatima", "Goran", "Hana"];
