// Read-only probe of the real chain client: vault wallets, a shortfall quote on each rail, escrow lookups.
//   set -a; . ../.env; set +a; bun scripts/real-probe.ts
import { RealChain } from "../src/chain/real";
import { deployments } from "../src/chain/deployments";
import type { Env } from "../src/env";
import { fromUnits, formatFixed } from "../src/money";

const env = { DEMO_MNEMONIC: process.env.DEMO_MNEMONIC ?? "", SIMULATE: "0" } as unknown as Env;
const chain = new RealChain(env);

for (const rail of ["sepolia", "hedera"] as const) {
  const d = deployments[rail]!;
  for (const which of ["phone", "board"] as const) {
    const v = d.vaults[which];
    try {
      const w = await chain.wallet(rail, v);
      console.log(
        `${rail} ${which} ${v}: usdc ${fromUnits(w.usdc)} native ${formatFixed(w.native, rail === "sepolia" ? 18 : 8)} nonce ${w.nonce}`,
        `caps phone ${fromUnits(w.caps.phone.perTask)}/${fromUnits(w.caps.phone.perDay)}/${fromUnits(w.caps.phone.perWeek)}`,
        `server ${fromUnits(w.caps.server.perTask)}/${fromUnits(w.caps.server.perDay)}/${fromUnits(w.caps.server.perWeek)} maxFee ${fromUnits(w.caps.maxFee)}`,
        `spent ${fromUnits(w.spent.day)}/${fromUnits(w.spent.week)}/${fromUnits(w.spent.serverDay)}/${fromUnits(w.spent.serverWeek)}`,
      );
    } catch (err) {
      console.log(`${rail} ${which}: ${err instanceof Error ? err.message.slice(0, 200) : err}`);
    }
  }
  try {
    const q = await chain.quote(rail, 30_200_000n);
    console.log(`${rail} quote for 30.20 USDC: ${formatFixed(q, rail === "sepolia" ? 18 : 8)} ${rail === "sepolia" ? "WETH" : "HBAR"}`);
  } catch (err) {
    console.log(`${rail} quote: ${err instanceof Error ? err.message.slice(0, 200) : err}`);
  }
  console.log(`${rail} getTask(0x01..):`, await chain.getTask(rail, `0x${"01".repeat(32)}`).catch((e) => String(e).slice(0, 120)));
}
