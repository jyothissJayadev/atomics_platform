/**
 * Boot-time environment validation.
 *
 * Called once from server.js before the HTTP server starts. In production a
 * missing REQUIRED var aborts the process immediately (fail fast, loud) so a
 * misconfigured deploy never serves traffic with, say, a default JWT secret
 * or no database. Outside production it only warns, to keep local dev and
 * tests frictionless.
 */

// No safe default — their absence is a security or core-functionality hole.
const REQUIRED = [
  "MONGO_URI",
  "JWT_ACCESS_SECRET",
  "JWT_REFRESH_SECRET",
  "ADMIN_ACCESS_SECRET",
  "ADMIN_REFRESH_SECRET",
];

// Degrades a feature if missing but the app still boots — warn, don't abort.
const RECOMMENDED = [
  "CORS_ORIGIN",
  "CORS_ADMIN_ORIGIN",
  "R2_ACCESS_KEY_ID",
  "R2_SECRET_ACCESS_KEY",
  "R2_BUCKET_NAME",
  "R2_ENDPOINT",
  "RAZORPAY_KEY_ID",
  "RAZORPAY_KEY_SECRET",
  "RAZORPAY_WEBHOOK_SECRET",
  "RESEND_API_KEY",
  "METAWHATSAPP_API_KEY",
  "WHATSAPP_PHONE_NUMBER_ID",
];

const WEAK_SECRET = /^(changeme|secret|test|dev|password|placeholder|default)/i;

export function validateEnv({ exitOnError = true } = {}) {
  const isProd = process.env.NODE_ENV === "production";
  const missingRequired = REQUIRED.filter((k) => !process.env[k]?.trim());
  const missingRecommended = RECOMMENDED.filter((k) => !process.env[k]?.trim());
  const problems = [];

  if (missingRequired.length) {
    problems.push(`Missing required env vars: ${missingRequired.join(", ")}`);
  }

  if (isProd) {
    // Weak / obviously-placeholder secrets
    for (const k of ["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "ADMIN_ACCESS_SECRET", "ADMIN_REFRESH_SECRET"]) {
      const v = process.env[k] || "";
      if (v && (v.length < 24 || WEAK_SECRET.test(v))) {
        problems.push(`${k} looks weak or placeholder — use a long random value in production`);
      }
    }
    // CORS must be locked to real origins in production
    const cors = [process.env.CORS_ORIGIN, process.env.CORS_ADMIN_ORIGIN].filter(Boolean).join(",");
    if (cors.includes("localhost") || cors.includes("127.0.0.1")) {
      problems.push("CORS_ORIGIN / CORS_ADMIN_ORIGIN contains localhost in production");
    }
    if (cors.includes("*")) {
      problems.push("CORS origin is set to '*' in production");
    }
  }

  if (missingRecommended.length) {
    console.warn(
      `⚠️  [env] recommended vars not set (features degraded): ${missingRecommended.join(", ")}`
    );
  }

  if (problems.length) {
    const banner = ["", "═══ Environment validation failed ═══", ...problems.map((p) => `  • ${p}`), ""].join("\n");
    if (isProd && exitOnError) {
      console.error(banner);
      process.exit(1);
    }
    console.warn(banner + "\n(continuing — not production)");
  } else {
    console.log("✅ [env] validation passed");
  }
}

export default validateEnv;
