import cron from "node-cron";
import { Contact, Message } from "../models/WhatsApp.js";

function cutoff(days, now) {
  if (!days) return null;
  if (!/^[1-9][0-9]{0,4}$/.test(days)) throw new Error("Invalid WhatsApp retention days");
  return new Date(now - Number(days) * 86_400_000);
}

// Measure local retention from ingestion, including for imported history.
export async function cleanWhatsAppData(env = process.env, now = Date.now()) {
  const messages = cutoff(env.WHATSAPP_MESSAGE_RETENTION_DAYS, now);
  const contacts = cutoff(env.WHATSAPP_CONTACT_RETENTION_DAYS, now);
  if (messages) await Message.deleteMany({ createdAt: { $lt: messages } });
  if (!contacts) return;
  // Keep consent evidence, opt-outs and contacts with an existing thread.
  const eligible = { updatedAt: { $lt: contacts }, consent: "unknown", handoff: false };
  for await (const contact of Contact.find(eligible).select("studioId recipient").lean().cursor()) {
    if (!await Message.exists({ studioId: contact.studioId, recipient: contact.recipient })) {
      await Contact.deleteOne({ _id: contact._id, ...eligible });
    }
  }
}

export function startWhatsAppRetention() {
  if (!process.env.WHATSAPP_MESSAGE_RETENTION_DAYS && !process.env.WHATSAPP_CONTACT_RETENTION_DAYS) return;
  cron.schedule("15 3 * * *", async () => {
    try {
      await cleanWhatsAppData();
    } catch {
      console.error("WhatsApp retention cleanup failed. Check retention settings and database access.");
    }
  }, { timezone: "Asia/Kolkata" });
}
