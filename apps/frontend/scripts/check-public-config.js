import { loadEnv } from "vite";

const env = loadEnv("production", process.cwd(), "VITE_");
const required = [
  "VITE_POLICY_OPERATOR_NAME", "VITE_POLICY_CONTACT_EMAIL",
  "VITE_HOSTING_PROVIDER", "VITE_DATABASE_PROVIDER", "VITE_EMAIL_PROVIDER",
  "VITE_RETENTION_NOTICE",
];
const missing = required.filter(key => !env[key]?.trim());
if (missing.length) {
  console.error("Missing public information for review:", missing.join(", "));
  process.exitCode = 1;
}
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(env.VITE_POLICY_CONTACT_EMAIL || "")) {
  console.error("Set a monitored VITE_POLICY_CONTACT_EMAIL.");
  process.exitCode = 1;
}
if (!process.exitCode) console.log("Review fields present. Verify published values and test mailbox delivery.");
