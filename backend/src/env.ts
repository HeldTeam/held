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
  /** The Worker version this code belongs to. Set by Cloudflare (the version_metadata binding). */
  CF_VERSION_METADATA?: { id: string; tag: string; timestamp: string };

  // Added by the Backend lane. All optional; the demo timings in shared/api.md apply when unset.
  /** "rules" skips Claude and decides by rule (tests). Anything else calls Claude. */
  AI_MODE?: string;
  BASE_ALARM_SECONDS?: string;
  BID_WINDOW_SECONDS?: string;
  SILENT_SECONDS?: string;
  APPROVAL_TTL_SECONDS?: string;
  /** Simulated escrow only: the cool-off after a checked release proposal. */
  COOL_OFF_SECONDS?: string;
  COOL_OFF_UNCHECKED_SECONDS?: string;
  /** How long a reported task waits for the biller's confirmation before releasing unchecked. */
  CONFIRM_GRACE_SECONDS?: string;
}

export type Rail = "sepolia" | "hedera";
