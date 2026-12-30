import type { AuthConfig } from "convex/server";
import { env } from "./_generated/server";

// Convex accepts only JWTs issued by our Clerk instance for the "convex"
// audience. Set the value in `.env.convex`, then run `npm run setup:convex-env`.
export default {
  providers: [
    {
      domain: env.CLERK_FRONTEND_API_URL,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
