// Placeholder. The Backend lane replaces this file.
import type { Env } from "./env";

export default {
  async fetch(_request: Request, _env: Env): Promise<Response> {
    return new Response("HELD backend: not built yet", { status: 503 });
  },
};
