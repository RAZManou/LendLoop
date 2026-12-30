import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Expired nonces cannot pass the freshness check any more, so this only keeps
// the table small.
crons.interval("purge expired service nonces", { minutes: 30 }, internal.automation.purgeExpiredNonces, {});

// Re-schedules outbox rows whose delivery job crashed or was lost (contract §4).
crons.interval("recover stuck outbox events", { minutes: 5 }, internal.outbox.recoverOutbox, {});

export default crons;
