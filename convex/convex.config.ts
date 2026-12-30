import { defineApp } from "convex/server";
import { v } from "convex/values";

// Declared env vars are typed in functions, and a deploy fails early if one
// is missing.
const app = defineApp({
  env: {
    CLERK_FRONTEND_API_URL: v.string(),
  },
});

export default app;
