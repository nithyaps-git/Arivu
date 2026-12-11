"use strict";

const express = require("express");
const { getDb, LESSON_CATALOG, initializeUserLessonRows } = require("../db");
const { requireAuth } = require("../middleware/auth");
const { safeParseArray, getUserProgressSummary } = require("../utils/progressHelper");

const router = express.Router();

router.use(requireAuth);

function validateLessonId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id < 1 || id > LESSON_CATALOG.length) {
    return null;
  }
  return id;
}

router.get("/", (req, res) => {
  const db = getDb();
  return res.json(getUserProgressSummary(db, req.user.id));
});

// Records step progress without marking a lesson complete merely for opening it.
router.post("/step", (req, res) => {
  const lessonId = validateLessonId(req.body?.lessonId);
  if (!lessonId) {
    return res.status(400).json({ error: "Invalid lesson ID (must be 1 to 6)." });
  }

  const stepIndex = Number(req.body?.stepIndex);
  if (!Number.isInteger(stepIndex) || stepIndex < 0 || stepIndex > 9) {
    return res.status(400).json({ error: "Invalid step index." });
  }

  const completedStep =
    req.body?.completedStep !== undefined && req.body?.completedStep !== null
      ? Number(req.body.completedStep)
      : null;
  const practiceDone = Boolean(req.body?.practiceDone);

  const db = getDb();
  initializeUserLessonRows(db, req.user.id);

  const existing = db
    .prepare("SELECT * FROM lesson_progress WHERE user_id = ? AND lesson_id = ?")
    .get(req.user.id, lessonId);

  const stepsSet = new Set(safeParseArray(existing?.completed_steps_json));
  if (completedStep !== null && Number.isInteger(completedStep) && completedStep >= 0 && completedStep <= 9) {
    stepsSet.add(completedStep);
  }
  const mergedSteps = Array.from(stepsSet).sort((a, b) => a - b);

  const practiceCompleted = existing?.practice_completed || practiceDone ? 1 : 0;
  const isAlreadyCompleted = existing?.status === "completed";
  const nextStatus = isAlreadyCompleted
    ? "completed"
    : mergedSteps.length > 0 || practiceCompleted || stepIndex > 0
      ? "in_progress"
      : existing?.status || "in_progress";

  const requiredCount = LESSON_CATALOG[lessonId - 1].requiredSteps;
  const computedPct = isAlreadyCompleted
    ? 100
    : Math.min(95, Math.round(((mergedSteps.length + (practiceCompleted ? 0.5 : 0)) / requiredCount) * 90));

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE lesson_progress
     SET status = ?, current_step = ?, completed_steps_json = ?,
         practice_completed = ?, progress_percent = ?, last_activity_at = ?
     WHERE user_id = ? AND lesson_id = ?`
  ).run(
    nextStatus,
    stepIndex,
    JSON.stringify(mergedSteps),
    practiceCompleted,
    computedPct,
    now,
    req.user.id,
    lessonId
  );

  db.prepare("UPDATE users SET last_activity_at = ? WHERE id = ?").run(now, req.user.id);

  return res.json(getUserProgressSummary(db, req.user.id));
});

// Marks a lesson completed only after interactive steps / practice activity are verified.
router.post("/complete", (req, res) => {
  const lessonId = validateLessonId(req.body?.lessonId);
  if (!lessonId) {
    return res.status(400).json({ error: "Invalid lesson ID (must be 1 to 6)." });
  }

  const db = getDb();
  initializeUserLessonRows(db, req.user.id);

  const existing = db
    .prepare("SELECT * FROM lesson_progress WHERE user_id = ? AND lesson_id = ?")
    .get(req.user.id, lessonId);

  const incomingSteps = Array.isArray(req.body?.completedSteps)
    ? req.body.completedSteps.filter((n) => Number.isInteger(n) && n >= 0 && n <= 9)
    : [];
  const mergedSteps = Array.from(
    new Set([...safeParseArray(existing?.completed_steps_json), ...incomingSteps])
  ).sort((a, b) => a - b);

  const practiceCompleted = existing?.practice_completed || req.body?.practiceCompleted ? 1 : 0;
  const requiredCount = LESSON_CATALOG[lessonId - 1].requiredSteps;

  if (mergedSteps.length < requiredCount && !practiceCompleted) {
    return res.status(400).json({
      error: "Please complete the interactive steps and practice activity before marking this lesson complete."
    });
  }

  const now = new Date().toISOString();
  db.prepare(
    `UPDATE lesson_progress
     SET status = 'completed',
         current_step = ?,
         completed_steps_json = ?,
         practice_completed = 1,
         progress_percent = 100,
         completed_at = COALESCE(completed_at, ?),
         last_activity_at = ?
     WHERE user_id = ? AND lesson_id = ?`
  ).run(
    requiredCount - 1,
    JSON.stringify(mergedSteps.length ? mergedSteps : [0, 1, 2]),
    now,
    now,
    req.user.id,
    lessonId
  );

  db.prepare("UPDATE users SET last_activity_at = ? WHERE id = ?").run(now, req.user.id);

  return res.json(getUserProgressSummary(db, req.user.id));
});

router.post("/quiz", (req, res) => {
  const score = Number(req.body?.score);
  const total = Number(req.body?.total);
  if (!Number.isInteger(score) || !Number.isInteger(total) || total <= 0 || score < 0 || score > total) {
    return res.status(400).json({ error: "Invalid quiz score payload." });
  }

  const db = getDb();
  const now = new Date().toISOString();
  db.prepare("INSERT INTO quiz_attempts (user_id, score, total, created_at) VALUES (?, ?, ?, ?)").run(
    req.user.id,
    score,
    total,
    now
  );
  db.prepare("UPDATE users SET last_activity_at = ? WHERE id = ?").run(now, req.user.id);

  return res.json(getUserProgressSummary(db, req.user.id));
});

router.post("/reset", (req, res) => {
  const db = getDb();
  const now = new Date().toISOString();
  db.prepare(
    `UPDATE lesson_progress
     SET status = 'not_started', current_step = 0, completed_steps_json = '[]',
         practice_completed = 0, progress_percent = 0, completed_at = NULL, last_activity_at = ?
     WHERE user_id = ?`
  ).run(now, req.user.id);
  db.prepare("DELETE FROM quiz_attempts WHERE user_id = ?").run(req.user.id);
  db.prepare("UPDATE users SET last_activity_at = ? WHERE id = ?").run(now, req.user.id);

  return res.json(getUserProgressSummary(db, req.user.id));
});

module.exports = router;
