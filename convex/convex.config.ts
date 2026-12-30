import { defineApp } from "convex/server";
import { v } from "convex/values";

// Declared env vars are typed in functions, and a deploy fails early if one
// is missing.
const app = defineApp({
  env: {
    CLERK_FRONTEND_API_URL: v.string(),
    // Optional so a fresh clone still deploys. Without it every signed
    // endpoint answers 401 (fail closed). Set it in `.env.convex` and run `npm run setup:convex-env`.
    N8N_TO_LENDLOOP_SECRET: v.optional(v.string()),
    // Convex → n8n half (M4.2), also optional. Without both, `deliverEvent`
    // leaves events `pending` and sends nothing, so the app works without n8n.
    LENDLOOP_TO_N8N_SECRET: v.optional(v.string()),
    N8N_REQUEST_EVENTS_WEBHOOK_URL: v.optional(v.string()),
  },
});

export default app;
