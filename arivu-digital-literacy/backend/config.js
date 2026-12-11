"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let val = line.slice(eqIndex + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) {
      process.env[key] = val;
    }
  }
}

const ROOT_DIR = path.resolve(__dirname, "..");
loadEnvFile(path.join(ROOT_DIR, ".env"));

const fallbackDevSecret = crypto
  .createHash("sha256")
  .update("arivu-dev-fallback-secret-" + ROOT_DIR)
  .digest("hex");

module.exports = {
  rootDir: ROOT_DIR,
  port: Number(process.env.PORT) || 8080,
  nodeEnv: process.env.NODE_ENV || "development",
  dbPath: path.resolve(ROOT_DIR, process.env.DB_PATH || "./data/arivu.db"),
  jwtSecret: process.env.JWT_SECRET || fallbackDevSecret,
  tokenExpiryHours: Math.max(1, Number(process.env.TOKEN_EXPIRY_HOURS) || 24),
  adminSeed: {
    name: process.env.ADMIN_NAME || "ARIVU Administrator",
    email: (process.env.ADMIN_EMAIL || "admin@arivu.org").trim().toLowerCase(),
    password: process.env.ADMIN_PASSWORD || "ArivuAdmin@2026"
  }
};
