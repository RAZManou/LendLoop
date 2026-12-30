import { internalMutation, type MutationCtx } from "./_generated/server";
import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { addDays, todayUtc } from "./lib/loanRules";

// Fictional neighbors for the demo. The `seed|` prefix cannot collide with a
// real Clerk identity (those start with the issuer URL), so seeded people never
// become anyone who can sign in. The demo users you create in Clerk are
// separate; see "Local setup" in the README.
const SEED_USERS = [
  { key: "ada", displayName: "Ada Lovelace", isTrustedLender: true },
  { key: "bob", displayName: "Bob Builder", isTrustedLender: false },
  { key: "cara", displayName: "Cara Gardner", isTrustedLender: false },
] as const;

type ToolSeed = Pick<Doc<"tools">, "name" | "category" | "condition" | "description"> & {
  owner: (typeof SEED_USERS)[number]["key"];
};

const SEED_TOOLS: readonly ToolSeed[] = [
  { owner: "ada", name: "Cordless drill", category: "power_tools", condition: "good", description: "18V, two batteries and a bit set." },
  { owner: "ada", name: "Extension ladder", category: "hand_tools", condition: "fair", description: "Three metres, folds in half." },
  { owner: "bob", name: "Lawn mower", category: "garden", condition: "good", description: "Electric, with a 40 L grass box." },
  { owner: "bob", name: "Hedge trimmer", category: "garden", condition: "like_new", description: "Light, 60 cm blade." },
  { owner: "cara", name: "Four-person tent", category: "camping", condition: "good", description: "Two rooms, easy to pitch." },
  { owner: "cara", name: "Pressure washer", category: "cleaning", condition: "good", description: "Good for patios and bikes." },
  { owner: "cara", name: "Stand mixer", category: "kitchen", condition: "like_new", description: "Bowl and three attachments." },
];

type LoanSeed = {
  tool: string;
  borrower: (typeof SEED_USERS)[number]["key"];
  status: Doc<"loans">["status"];
  // Offsets from today, so the demo always has one current, one overdue and
  // one upcoming loan whichever day the seed runs.
  from: number;
  to: number;
};

const SEED_LOANS: readonly LoanSeed[] = [
  { tool: "Cordless drill", borrower: "bob", status: "approved", from: -3, to: 4 },
  { tool: "Extension ladder", borrower: "cara", status: "approved", from: -10, to: -2 },
  { tool: "Lawn mower", borrower: "cara", status: "pending", from: 3, to: 5 },
  { tool: "Four-person tent", borrower: "bob", status: "returned", from: -20, to: -15 },
  { tool: "Pressure washer", borrower: "ada", status: "declined", from: 6, to: 8 },
];

async function findOrCreateUser(ctx: MutationCtx, seed: (typeof SEED_USERS)[number], now: number) {
  const tokenIdentifier = `seed|${seed.key}`;
  const existing = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", tokenIdentifier))
    .unique();
  if (existing !== null) {
    return { id: existing._id, created: false };
  }
  const id = await ctx.db.insert("users", {
    tokenIdentifier,
    displayName: seed.displayName,
    role: "user",
    isTrustedLender: seed.isTrustedLender,
    ...(seed.isTrustedLender && { trustedAt: now }),
    createdAt: now,
    updatedAt: now,
  });
  return { id, created: true };
}

// Safe to run twice: users are matched by their seed identifier and tools by
// owner and name. Loans are inserted only together with a newly created tool,
// so a second run changes nothing. Loans are written directly, without outbox
// rows, on purpose: seeded history must not trigger notifications.
//   npx convex run seed:run
export const run = internalMutation({
  args: {},
  returns: v.object({ users: v.number(), tools: v.number(), loans: v.number() }),
  handler: async (ctx) => {
    const now = Date.now();
    const today = todayUtc(now);
    const counts = { users: 0, tools: 0, loans: 0 };

    const userIds = new Map<string, Id<"users">>();
    for (const seed of SEED_USERS) {
      const { id, created } = await findOrCreateUser(ctx, seed, now);
      userIds.set(seed.key, id);
      counts.users += created ? 1 : 0;
    }

    const createdTools = new Map<string, Id<"tools">>();
    for (const seed of SEED_TOOLS) {
      const ownerId = userIds.get(seed.owner)!;
      const mine = await ctx.db
        .query("tools")
        .withIndex("by_owner", (q) => q.eq("ownerId", ownerId))
        .take(100);
      if (mine.some((tool) => tool.name === seed.name)) {
        continue;
      }
      const id = await ctx.db.insert("tools", {
        name: seed.name,
        category: seed.category,
        condition: seed.condition,
        description: seed.description,
        ownerId,
        status: "active",
        createdAt: now,
        updatedAt: now,
      });
      createdTools.set(seed.name, id);
      counts.tools += 1;
    }

    for (const seed of SEED_LOANS) {
      const toolId = createdTools.get(seed.tool);
      if (toolId === undefined) {
        continue;
      }
      const tool = SEED_TOOLS.find((candidate) => candidate.name === seed.tool)!;
      await ctx.db.insert("loans", {
        toolId,
        borrowerId: userIds.get(seed.borrower)!,
        lenderId: userIds.get(tool.owner)!,
        startDate: addDays(today, seed.from),
        endDate: addDays(today, seed.to),
        status: seed.status,
        ...(seed.status === "declined" && { declineReason: "lender" as const }),
        ...(seed.status !== "pending" && { decidedAt: now }),
        ...(seed.status === "returned" && { returnedAt: now }),
        createdAt: now,
        updatedAt: now,
      });
      counts.loans += 1;
    }
    return counts;
  },
});
