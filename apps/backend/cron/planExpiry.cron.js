import cron from "node-cron";
import Plan from "../models/Plan.js";
import User from "../models/User.js";
import { sendPlanExpired, sendPlanExpiryReminder } from "../services/email.service.js";

function toISTDateStr(date = new Date()) {
  const ist = new Date(new Date(date).getTime() + 5.5 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

async function runPlanExpiryJob() {
  console.log("[planExpiry] Checking for expired plans…");
  const now = new Date();

  const expired = await Plan.find({
    status: "active",
    adminOverride: { $ne: true },
    currentPeriodEnd: { $lt: now },
    tier: { $in: ["studio", "agency"] },
  });

  if (!expired.length) {
    console.log("[planExpiry] No expired plans found.");
    return;
  }

  await Promise.all(
    expired.map(async (plan) => {
      try {
        plan.status = "expired";
        await plan.save();

        const user = await User.findById(plan.userId).select("email name");
        if (user?.email) {
          await sendPlanExpired({ toEmail: user.email, name: user.name });
        }
        console.log(`[planExpiry] Expired plan for user ${plan.userId}`);
      } catch (err) {
        console.error(`[planExpiry] Failed for plan ${plan._id}:`, err.message);
      }
    }),
  );

  console.log(`[planExpiry] Processed ${expired.length} expired plan(s).`);
}

async function runExpiryReminderJob() {
  console.log("[planExpiry] Checking for plans expiring soon…");
  const now = new Date();
  const in4Days = new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000);
  const todayStr = toISTDateStr(now);

  const expiringSoon = await Plan.find({
    status: "active",
    adminOverride: { $ne: true },
    tier: { $in: ["studio", "agency"] },
    currentPeriodEnd: { $gte: now, $lte: in4Days },
  });

  let sent = 0;
  await Promise.all(
    expiringSoon.map(async (plan) => {
      try {
        // Skip if already sent a reminder today
        if (plan.lastReminderAt && toISTDateStr(plan.lastReminderAt) === todayStr) return;

        const user = await User.findById(plan.userId).select("email name");
        if (!user?.email) return;

        const msLeft = new Date(plan.currentPeriodEnd).getTime() - now.getTime();
        const daysLeft = Math.max(1, Math.ceil(msLeft / (24 * 60 * 60 * 1000)));

        await sendPlanExpiryReminder({
          toEmail: user.email,
          name: user.name,
          daysLeft,
          periodEnd: plan.currentPeriodEnd,
        });

        plan.lastReminderAt = now;
        await plan.save();
        sent++;
      } catch (err) {
        console.error(`[planExpiry] Reminder failed for plan ${plan._id}:`, err.message);
      }
    }),
  );

  console.log(`[planExpiry] Sent ${sent} reminder(s).`);
}

export function startPlanExpiryCron() {
  // Mark expired plans at 00:05 IST daily
  cron.schedule("5 0 * * *", runPlanExpiryJob, { timezone: "Asia/Kolkata" });
  // Send expiry reminder emails at 09:00 IST daily
  cron.schedule("0 9 * * *", runExpiryReminderJob, { timezone: "Asia/Kolkata" });
  console.log("[planExpiry] Scheduled: expiry at 00:05 IST, reminders at 09:00 IST");
}
