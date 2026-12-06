import type { Env } from "./env";
import type { Market } from "./market";
import type { Runtime } from "./runtime";

export function marketStub(env: Env): DurableObjectStub<Market> {
  return env.MARKET.get(env.MARKET.idFromName("market")) as unknown as DurableObjectStub<Market>;
}

export function runtimeStub(env: Env, id: string): DurableObjectStub<Runtime> {
  return env.RUNTIME.get(env.RUNTIME.idFromName(id)) as unknown as DurableObjectStub<Runtime>;
}

export const DEMO_RUNTIME_ID = "demo";
