"use strict";

const { LESSON_CATALOG, initializeUserLessonRows } = require("../db");

function safeParseArray(jsonStr) {
  try {
    const parsed = JSON.parse(jsonStr || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function getUserProgressSummary(db, userId) {
  initializeUserLessonRows(db, userId);

  const rows = db
    .prepare(
      `SELECT lesson_id, status, current_step, completed_steps_json,
              practice_completed, progress_percent, completed_at, last_activity_at
       FROM lesson_progress
       WHERE user_id = ?
       ORDER BY lesson_id ASC`
    )
    .all(userId);

  const completedLessons = [];
  const lessonsMap = {};
  let latestActivityRow = null;

  for (const row of rows) {
    const completedSteps = safeParseArray(row.completed_steps_json);
    if (row.status === "completed") {
      completedLessons.push(row.lesson_id);
    }
    lessonsMap[row.lesson_id] = {
      lessonId: row.lesson_id,
      status: row.status,
      currentStep: row.current_step,
      completedSteps,
      practiceCompleted: Boolean(row.practice_completed),
      progressPercent: row.progress_percent,
      completedAt: row.completed_at,
      lastActivityAt: row.last_activity_at
    };
    if (
      row.status !== "not_started" &&
      (!latestActivityRow || row.last_activity_at > latestActivityRow.last_activity_at)
    ) {
      latestActivityRow = row;
    }
  }

  let nextLessonId = 1;
  let nextStepIndex = 0;
  for (const l of LESSON_CATALOG) {
    const entry = lessonsMap[l.id];
    if (!entry || entry.status !== "completed") {
      nextLessonId = l.id;
      nextStepIndex = entry ? entry.currentStep : 0;
      break;
    }
  }

  const lastPosition = latestActivityRow
    ? { lessonId: latestActivityRow.lesson_id, stepIndex: latestActivityRow.current_step }
    : { lessonId: nextLessonId, stepIndex: nextStepIndex };

  const lastQuizRow = db
    .prepare(
      `SELECT score, total, created_at
       FROM quiz_attempts
       WHERE user_id = ?
       ORDER BY id DESC
       LIMIT 1`
    )
    .get(userId);

  const completedCount = completedLessons.length;
  const overallProgress = Math.round((completedCount / LESSON_CATALOG.length) * 100);

  return {
    completedLessons,
    completedCount,
    totalLessons: LESSON_CATALOG.length,
    overallProgress,
    lessons: LESSON_CATALOG.map((item) => ({
      ...lessonsMap[item.id],
      key: item.key,
      title: item.title
    })),
    lastPosition,
    nextRecommended: {
      lessonId: nextLessonId,
      stepIndex: nextStepIndex
    },
    quizLast: lastQuizRow
      ? {
          score: lastQuizRow.score,
          total: lastQuizRow.total,
          date: lastQuizRow.created_at
        }
      : null
  };
}

module.exports = {
  safeParseArray,
  getUserProgressSummary
};
