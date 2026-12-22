/**
 * Seed script for the Admin collection.
 *
 * Creates one (or more) admin accounts, or updates them (name/password) if
 * the email already exists.
 *
 * Usage:
 *   node apps/backend/scripts/seedAdmin.js
 *
 * Override credentials via env vars:
 *   ADMIN_NAME="Super Admin" ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD=secret node apps/backend/scripts/seedAdmin.js
 *
 * Required env: MONGO_URI
 */

import dotenv from "dotenv";
import path from "path";
import { fileURLToPath } from "url";
import mongoose from "mongoose";

import connectDB from "../config/db.js";
import Admin from "../models/Admin.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, "../.env") });

// ─── Admin accounts to seed ───────────────────────────────────────────────────
// Password is plain-text here; the Admin model's pre-save hook hashes it.

const SEED_ADMINS = [
  {
    name:     process.env.ADMIN_NAME?.trim() || "Super Admin",
    email:    process.env.ADMIN_EMAIL?.trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD,
    role:     "admin",
  },
];

// ─── Main ─────────────────────────────────────────────────────────────────────

async function main() {
  console.log("\n🌱  Agentic Bot Admin Seed");
  console.log("─".repeat(50));

  if (!process.env.ADMIN_EMAIL?.trim() || !process.env.ADMIN_PASSWORD || process.env.ADMIN_PASSWORD.length < 12) {
    throw new Error("Set ADMIN_EMAIL and an ADMIN_PASSWORD of at least 12 characters");
  }
  await connectDB();

  for (const def of SEED_ADMINS) {
    const existing = await Admin.findOne({ email: def.email });

    if (existing) {
      existing.name = def.name;
      existing.password = def.password;
      existing.role = def.role;
      existing.refreshToken = undefined;
      await existing.save();
      console.log(`  ✅  Updated  ${def.email}  (role: ${def.role})`);
      continue;
    }

    await Admin.create(def);
    console.log(`  ✅  Created  ${def.email}  (role: ${def.role})`);
  }

  console.log("\n✅  Admin seed complete.\n");
  await mongoose.disconnect();
  process.exit(0);
}

main().catch((err) => {
  console.error("\n❌  Admin seed failed:", err.message);
  process.exit(1);
});
