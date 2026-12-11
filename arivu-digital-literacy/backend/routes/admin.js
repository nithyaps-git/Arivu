"use strict";

const express = require("express");
const { getDb, LESSON_CATALOG, initializeUserLessonRows } = require("../db");
const { requireAuth, requireAdmin } = require("../middleware/auth");

const router = express.Router();

router.use(requireAuth, requireAdmin);

router.get("/overview", (req, res) => {
  const search = typeof req.query.search === "string" ? req.query.search.trim().toLowerCase() : "";
  const statusFilter = typeof req.query.status === "string" ? req.query.status.trim().toLowerCase() : "all";

  const db = getDb();
  const learnerRows = db
    .prepare(
      `SELECT id, name, email, preferred_language, created_at, last_login_at, last_activity_at
       FROM users
       WHERE role = 'user'
       ORDER BY created_at DESC`
    )
    .all();

  const progressRows = db
    .prepare(
      `SELECT user_id, lesson_id, status, progress_percent, completed_at, last_activity_at
       FROM lesson_progress`
    )
    .all();

  const quizRows = db
    .prepare(
      `SELECT user_id, score, total, created_at
       FROM quiz_attempts
       ORDER BY id DESC`
    )
    .all();

  const progressByUser = new Map();
  for (const row of progressRows) {
    if (!progressByUser.has(row.user_id)) {
      progressByUser.set(row.user_id, new Map());
    }
    progressByUser.get(row.user_id).set(row.lesson_id, row);
  }

  const latestQuizByUser = new Map();
  for (const q of quizRows) {
    if (!latestQuizByUser.has(q.user_id)) {
      latestQuizByUser.set(q.user_id, { score: q.score, total: q.total, date: q.created_at });
    }
  }

  let completedAllUsers = 0;
  let currentlyLearningUsers = 0;
  let notStartedUsers = 0;
  let progressSum = 0;

  const lessonCompletedTotals = {};
  const lessonInProgressTotals = {};
  for (const l of LESSON_CATALOG) {
    lessonCompletedTotals[l.id] = 0;
    lessonInProgressTotals[l.id] = 0;
  }

  const enrichedUsers = learnerRows.map((u) => {
    let userMap = progressByUser.get(u.id);
    if (!userMap) {
      initializeUserLessonRows(db, u.id);
      userMap = new Map();
    }

    let completedCount = 0;
    let startedCount = 0;
    let latestLessonActivity = u.last_activity_at;

    const lessons = LESSON_CATALOG.map((meta) => {
      const rec = userMap.get(meta.id);
      const status = rec ? rec.status : "not_started";
      if (status === "completed") {
        completedCount += 1;
        startedCount += 1;
        lessonCompletedTotals[meta.id] += 1;
      } else if (status === "in_progress") {
        startedCount += 1;
        lessonInProgressTotals[meta.id] += 1;
      }
      if (rec?.last_activity_at && (!latestLessonActivity || rec.last_activity_at > latestLessonActivity)) {
        latestLessonActivity = rec.last_activity_at;
      }
      return {
        lessonId: meta.id,
        key: meta.key,
        title: meta.title,
        status,
        completedAt: rec ? rec.completed_at : null,
        progressPercent: rec ? rec.progress_percent : 0
      };
    });

    const overallProgress = Math.round((completedCount / LESSON_CATALOG.length) * 100);
    progressSum += overallProgress;

    let learningStatus = "not_started";
    if (completedCount === LESSON_CATALOG.length) {
      learningStatus = "completed";
      completedAllUsers += 1;
    } else if (startedCount > 0) {
      learningStatus = "in_progress";
      currentlyLearningUsers += 1;
    } else {
      notStartedUsers += 1;
    }

    return {
      id: u.id,
      name: u.name,
      email: u.email,
      preferredLanguage: u.preferred_language,
      registrationDate: u.created_at,
      lastLoginAt: u.last_login_at,
      lastActivityAt: latestLessonActivity,
      lessons,
      completedCount,
      overallProgress,
      learningStatus,
      quizLast: latestQuizByUser.get(u.id) || null
    };
  });

  const totalUsers = enrichedUsers.length;
  const averageProgressPercent = totalUsers > 0 ? Math.round(progressSum / totalUsers) : 0;

  const lessonStats = LESSON_CATALOG.map((meta) => {
    const completed = lessonCompletedTotals[meta.id];
    const inProgress = lessonInProgressTotals[meta.id];
    return {
      lessonId: meta.id,
      key: meta.key,
      title: meta.title,
      completedCount: completed,
      inProgressCount: inProgress,
      notStartedCount: Math.max(0, totalUsers - completed - inProgress),
      completionRate: totalUsers > 0 ? Math.round((completed / totalUsers) * 100) : 0
    };
  });

  const filteredUsers = enrichedUsers.filter((u) => {
    const matchesSearch =
      !search || u.name.toLowerCase().includes(search) || u.email.toLowerCase().includes(search);
    const matchesStatus =
      statusFilter === "all" || u.learningStatus === statusFilter;
    return matchesSearch && matchesStatus;
  });

  return res.json({
    stats: {
      totalUsers,
      completedAllUsers,
      currentlyLearningUsers,
      notStartedUsers,
      averageProgressPercent
    },
    lessonStats,
    users: filteredUsers
  });
});

router.get("/users/:id", (req, res) => {
  const userId = Number(req.params.id);
  if (!Number.isInteger(userId) || userId <= 0) {
    return res.status(400).json({ error: "Invalid user ID." });
  }

  const db = getDb();
  const user = db
    .prepare(
      `SELECT id, name, email, role, preferred_language, created_at, last_login_at, last_activity_at
       FROM users WHERE id = ? AND role = 'user'`
    )
    .get(userId);

  if (!user) {
    return res.status(404).json({ error: "Learner not found." });
  }

  const lessons = db
    .prepare(
      `SELECT lesson_id, status, current_step, practice_completed, progress_percent, completed_at, last_activity_at
       FROM lesson_progress WHERE user_id = ? ORDER BY lesson_id ASC`
    )
    .all(userId);

  const quizzes = db
    .prepare("SELECT score, total, created_at FROM quiz_attempts WHERE user_id = ? ORDER BY id DESC LIMIT 10")
    .all(userId);

  return res.json({ user, lessons, quizzes });
});

module.exports = router;
