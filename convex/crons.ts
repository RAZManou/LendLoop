import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Expired nonces cannot pass the freshness check any more, so this only keeps
// the table small. The outbox recovery cron joins this file in M4.2.
crons.interval("purge expired service nonces", { minutes: 30 }, internal.automation.purgeExpiredNonces, {});

export default crons;
