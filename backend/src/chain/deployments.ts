// The contract deployments, copied from contracts/deployments/*.json (written by the Contracts and Hedera lanes).
// Imported as JSON so a redeploy is picked up at the next build.
import type { Rail } from "../env";
import type { Hex } from "./types";
import sepolia from "../../../contracts/deployments/sepolia.json";
import hedera from "../../../contracts/deployments/hedera-testnet.json";

export type Deployment = {
  chainId: number;
  escrow: Hex;
  vaults: { phone: Hex; board: Hex };
  usdc: Hex;
  deployedAt?: string;
  txs?: Record<string, string>;
};

export const deployments: Partial<Record<Rail, Deployment>> = {
  sepolia: sepolia as Deployment,
  hedera: hedera as Deployment,
};
