import { v } from "convex/values";
import { query } from "./_generated/server";
import { toolCategory } from "./lib/validators";

const PUBLIC_LIST_LIMIT = 50;

// The only tool query open to signed-out visitors. It returns name and
// category and nothing else: no ID, owner, description or dates. Hiding a
// field in the UI would not protect it, so we never send it.
export const listPublicAvailable = query({
  args: {},
  returns: v.array(v.object({ name: v.string(), category: toolCategory })),
  handler: async (ctx) => {
    // "Available" means active for now. Loan-based availability comes in M2.2.
    const tools = await ctx.db
      .query("tools")
      .withIndex("by_status", (q) => q.eq("status", "active"))
      .order("desc")
      .take(PUBLIC_LIST_LIMIT);
    return tools.map((tool) => ({ name: tool.name, category: tool.category }));
  },
});
