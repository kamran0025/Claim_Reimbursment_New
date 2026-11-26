// In-process scheduled jobs. Started from server.ts only (never app.ts), so
// tests that build the app don't start timers.
import { Cron } from "croner";
import "dotenv/config";
import { runApprovalReminderJob } from "./approvalReminderJob.ts";
import { logger } from "../lib/logger.ts";

export function startScheduler(): void {
  if (process.env.REMINDERS_ENABLED !== "true") {
    logger.info(
      "[scheduler] approval reminders disabled (REMINDERS_ENABLED=false)",
    );
    return;
  }
  // `protect` skips a tick while the previous run is still going.
  const job = new Cron(
    process.env.REMINDER_CRON!, // 1. WHEN to run
    {
      name: "approval-reminders", // 2. a label, for logs
      timezone: process.env.REMINDER_TIMEZONE!, // 3. which clock "10 AM" means
      protect: true, // 4. don't overlap runs
    },
    runApprovalReminderJob, // 5. WHAT to run
  );
  logger.info(
    `[scheduler] approval reminders scheduled "${process.env.REMINDERS_CRON!}" (${process.env.REMINDER_TIMEZONE}), next run ${job.nextRun()?.toISOString()}`,
  );
}

// protect: true. If a run is still going when the next one is due, the new one is skipped, so two runs never overlap and send the same reminder twice.
