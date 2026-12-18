import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "LottoForge — Provably Fair Lottery Lab",
  description: "An advanced provably-fair lottery in your browser: commit-reveal fairness with SHA-256, demo wallets, bots, animated draw, winner verification anyone can recompute, and a Solidity Chainlink VRF contract explained. Demo coins only, no real money.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body className="bg-[#0a0714] text-slate-100 antialiased">{children}</body></html>);
}
