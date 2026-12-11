"use strict";

const express = require("express");
const { getDb } = require("../db");
const { requireAuth } = require("../middleware/auth");

const router = express.Router();

const VALID_RATINGS = new Set(["easy", "just_right", "difficult"]);

router.get("/", (req, res) => {
  const db = getDb();
  if (req.user) {
    const rows = db
      .prepare(
        `SELECT id, lesson_key, rating, comments, created_at
         FROM feedback_entries
         WHERE user_id = ?
         ORDER BY id DESC
         LIMIT 50`
      )
      .all(req.user.id);
    return res.json({ entries: rows });
  }
  return res.json({ entries: [] });
});

router.post("/", requireAuth, (req, res) => {
  const lessonKey = typeof req.body?.lessonKey === "string" ? req.body.lessonKey.slice(0, 40) : "general";
  const rating = typeof req.body?.rating === "string" ? req.body.rating : "";
  const comments = typeof req.body?.comments === "string" ? req.body.comments.trim().slice(0, 400) : "";

  if (!VALID_RATINGS.has(rating)) {
    return res.status(400).json({ error: "Please select Easy, Just Right, or Difficult." });
  }

  const db = getDb();
  const now = new Date().toISOString();
  const result = db
    .prepare(
      `INSERT INTO feedback_entries (user_id, user_name, lesson_key, rating, comments, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .run(req.user.id, req.user.name, lessonKey, rating, comments, now);

  return res.status(201).json({
    entry: {
      id: Number(result.lastInsertRowid),
      lesson_key: lessonKey,
      rating,
      comments,
      created_at: now
    }
  });
});

module.exports = router;
