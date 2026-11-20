
export function startReviewClock(now: Date = new Date()) {
  return { assignedAt: now, lastRemindedAt: null, reminderCount: 0 };
}
