// The Worker's bindings. Frozen in shared/api.md; ask the main session before changing.
export interface Env {
  RUNTIME: DurableObjectNamespace;
  MARKET: DurableObjectNamespace;
  ASSETS: Fetcher;

  /** Secret. Never logged. */
  ANTHROPIC_API_KEY: string;
  /** Secret. Testnet-only mnemonic; keys are derived by index, see shared/constants.json. */
  DEMO_MNEMONIC: string;

  /** The parent ENS name. The only name in configuration. */
  PARENT_NAME: string;
  /** The task log's Hedera Consensus Service topic id, e.g. "0.0.1234567". */
  LOG_TOPIC_ID: string;
  /** "1" runs with a simulated chain, fixture helpers and an in-memory log, for local development. */
  SIMULATE: string;
}

export type Rail = "sepolia" | "hedera";
