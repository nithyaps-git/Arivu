"use strict";

const express = require("express");
const config = require("../config");
const { getDb, initializeUserLessonRows } = require("../db");
const { hashPassword, verifyPassword, signToken } = require("../utils/security");
const { getUserProgressSummary } = require("../utils/progressHelper");
const { AUTH_COOKIE_NAME, requireAuth } = require("../middleware/auth");

const router = express.Router();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const VALID_LANGS = new Set(["en", "hi", "kn", "te", "sa"]);

function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: config.nodeEnv === "production" && process.env.ALLOW_INSECURE_COOKIE !== "true",
    maxAge: config.tokenExpiryHours * 3600 * 1000,
    path: "/"
  });
}

function formatPublicUser(row) {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    preferredLanguage: row.preferred_language || "en",
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
    lastActivityAt: row.last_activity_at
  };
}

router.post("/register", (req, res) => {
  const rawName = typeof req.body?.name === "string" ? req.body.name.trim() : "";
  const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawPassword = typeof req.body?.password === "string" ? req.body.password : "";
  const rawLang = typeof req.body?.language === "string" && VALID_LANGS.has(req.body.language) ? req.body.language : "en";

  if (rawName.length < 2 || rawName.length > 60) {
    return res.status(400).json({ error: "Please enter your full name (2 to 60 characters)." });
  }
  if (!EMAIL_RE.test(rawEmail) || rawEmail.length > 120) {
    return res.status(400).json({ error: "Please enter a valid email address." });
  }
  if (rawPassword.length < 6 || rawPassword.length > 100) {
    return res.status(400).json({ error: "Password must be at least 6 characters long." });
  }

  const db = getDb();
  const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(rawEmail);
  if (existing) {
    return res.status(409).json({ error: "An account with this email already exists. Please sign in instead." });
  }

  const now = new Date().toISOString();
  const passwordHash = hashPassword(rawPassword);

  // Public registration always creates a normal 'user' role (never admin).
  const result = db
    .prepare(
      `INSERT INTO users (name, email, password_hash, role, preferred_language, created_at, last_login_at, last_activity_at)
       VALUES (?, ?, ?, 'user', ?, ?, ?, ?)`
    )
    .run(rawName, rawEmail, passwordHash, rawLang, now, now, now);

  const userId = Number(result.lastInsertRowid);
  initializeUserLessonRows(db, userId);

  const createdUser = db
    .prepare(
      `SELECT id, name, email, role, preferred_language, created_at, last_login_at, last_activity_at
       FROM users WHERE id = ?`
    )
    .get(userId);

  const token = signToken({ sub: createdUser.id, role: createdUser.role, email: createdUser.email });
  setAuthCookie(res, token);

  return res.status(201).json({
    user: formatPublicUser(createdUser),
    token,
    progress: getUserProgressSummary(db, userId)
  });
});

router.post("/login", (req, res) => {
  const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawPassword = typeof req.body?.password === "string" ? req.body.password : "";

  if (!EMAIL_RE.test(rawEmail) || !rawPassword) {
    return res.status(400).json({ error: "Please enter a valid email address and password." });
  }

  const db = getDb();
  const userRow = db.prepare("SELECT * FROM users WHERE email = ?").get(rawEmail);
  if (!userRow || !verifyPassword(rawPassword, userRow.password_hash)) {
    return res.status(401).json({ error: "Invalid email address or password." });
  }

  if (userRow.role === "admin") {
    return res.status(403).json({ error: "Administrator accounts must sign in using the Admin Login tab." });
  }

  const now = new Date().toISOString();
  db.prepare("UPDATE users SET last_login_at = ?, last_activity_at = ? WHERE id = ?").run(now, now, userRow.id);
  userRow.last_login_at = now;
  userRow.last_activity_at = now;

  const token = signToken({ sub: userRow.id, role: userRow.role, email: userRow.email });
  setAuthCookie(res, token);

  return res.json({
    user: formatPublicUser(userRow),
    token,
    progress: getUserProgressSummary(db, userRow.id)
  });
});

router.post("/admin-login", (req, res) => {
  const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const rawPassword = typeof req.body?.password === "string" ? req.body.password : "";

  if (!EMAIL_RE.test(rawEmail) || !rawPassword) {
    return res.status(400).json({ error: "Please enter the administrator email and password." });
  }

  const db = getDb();
  const userRow = db.prepare("SELECT * FROM users WHERE email = ?").get(rawEmail);
  if (!userRow || !verifyPassword(rawPassword, userRow.password_hash)) {
    return res.status(401).json({ error: "Invalid administrator credentials." });
  }

  if (userRow.role !== "admin") {
    return res.status(403).json({ error: "This login is restricted to administrators only." });
  }

  const now = new Date().toISOString();
  db.prepare("UPDATE users SET last_login_at = ?, last_activity_at = ? WHERE id = ?").run(now, now, userRow.id);
  userRow.last_login_at = now;
  userRow.last_activity_at = now;

  const token = signToken({ sub: userRow.id, role: userRow.role, email: userRow.email });
  setAuthCookie(res, token);

  return res.json({
    user: formatPublicUser(userRow),
    token
  });
});

router.post("/logout", (_req, res) => {
  res.clearCookie(AUTH_COOKIE_NAME, { path: "/" });
  return res.json({ ok: true });
});

router.get("/session", (req, res) => {
  if (!req.user) {
    return res.json({ authenticated: false, user: null, progress: null });
  }
  const db = getDb();
  const progress = req.user.role === "user" ? getUserProgressSummary(db, req.user.id) : null;
  return res.json({
    authenticated: true,
    user: formatPublicUser(req.user),
    progress
  });
});

router.patch("/preferences", requireAuth, (req, res) => {
  const lang = typeof req.body?.language === "string" ? req.body.language : "";
  if (!VALID_LANGS.has(lang)) {
    return res.status(400).json({ error: "Unsupported language code." });
  }
  const db = getDb();
  db.prepare("UPDATE users SET preferred_language = ? WHERE id = ?").run(lang, req.user.id);
  return res.json({ ok: true, preferredLanguage: lang });
});

module.exports = router;
