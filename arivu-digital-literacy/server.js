"use strict";

const path = require("node:path");
const express = require("express");
const config = require("./backend/config");
const { getDb } = require("./backend/db");
const { attachUser } = require("./backend/middleware/auth");
const authRoutes = require("./backend/routes/auth");
const progressRoutes = require("./backend/routes/progress");
const adminRoutes = require("./backend/routes/admin");
const feedbackRoutes = require("./backend/routes/feedback");

function createApp() {
  getDb();

  const app = express();
  app.disable("x-powered-by");

  app.use(express.json({ limit: "64kb" }));
  app.use(attachUser);

  // Security headers suitable for local & production hosting
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    res.setHeader("Referrer-Policy", "same-origin");
    next();
  });

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok", app: "ARIVU", timestamp: new Date().toISOString() });
  });

  app.use("/api/auth", authRoutes);
  app.use("/api/progress", progressRoutes);
  app.use("/api/admin", adminRoutes);
  app.use("/api/feedback", feedbackRoutes);

  // Serve static assets cleanly (allow parent folders whose names start with '.')
  const staticOpts = { dotfiles: "allow" };
  app.use("/assets", express.static(path.join(config.rootDir, "assets"), staticOpts));
  app.use("/css", express.static(path.join(config.rootDir, "css"), staticOpts));
  app.use("/js", express.static(path.join(config.rootDir, "js"), staticOpts));

  app.get("/", (_req, res) => {
    res.sendFile(path.join(config.rootDir, "index.html"), { dotfiles: "allow" });
  });

  app.use("/api", (_req, res) => {
    res.status(404).json({ error: "API endpoint not found." });
  });

  app.use((err, _req, res, _next) => {
    console.error("[ARIVU Server Error]", err);
    res.status(500).json({ error: "An unexpected server error occurred. Please try again." });
  });

  return app;
}

if (require.main === module) {
  const app = createApp();
  app.listen(config.port, () => {
    console.log(`ARIVU server running at http://localhost:${config.port}`);
  });
}

module.exports = { createApp };
