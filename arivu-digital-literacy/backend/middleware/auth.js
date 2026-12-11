"use strict";

const { getDb } = require("../db");
const { parseCookies, verifyToken } = require("../utils/security");

const AUTH_COOKIE_NAME = "arivu_token";

function extractToken(req) {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const cookies = parseCookies(req.headers.cookie);
  return cookies[AUTH_COOKIE_NAME] || null;
}

function attachUser(req, _res, next) {
  const token = extractToken(req);
  if (!token) {
    req.user = null;
    return next();
  }

  const decoded = verifyToken(token);
  if (!decoded || !decoded.sub) {
    req.user = null;
    return next();
  }

  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, name, email, role, preferred_language, created_at, last_login_at, last_activity_at
       FROM users
       WHERE id = ?`
    )
    .get(decoded.sub);

  req.user = user || null;
  return next();
}

function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Authentication required. Please sign in." });
  }
  return next();
}

function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({ error: "Administrator authentication required." });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({ error: "Access denied. Administrator role is required." });
  }
  return next();
}

module.exports = {
  AUTH_COOKIE_NAME,
  attachUser,
  requireAuth,
  requireAdmin
};
