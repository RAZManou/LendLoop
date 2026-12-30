import type { AuthConfig } from "convex/server";
import { env } from "./_generated/server";

// Convex accepts only JWTs issued by our Clerk instance for the "convex"
// audience. Set the value with: npx convex env set CLERK_FRONTEND_API_URL <url>
export default {
  providers: [
    {
      domain: env.CLERK_FRONTEND_API_URL,
      applicationID: "convex",
    },
  ],
} satisfies AuthConfig;
