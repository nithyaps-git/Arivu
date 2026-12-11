"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { DatabaseSync } = require("node:sqlite");
const config = require("./config");
const { hashPassword } = require("./utils/security");

let dbInstance = null;

const LESSON_CATALOG = [
  { id: 1, key: "smartphone", title: "Know Your Smartphone", requiredSteps: 3 },
  { id: 2, key: "calls", title: "Make a Phone Call", requiredSteps: 3 },
  { id: 3, key: "messages", title: "Send a Message", requiredSteps: 3 },
  { id: 4, key: "internet", title: "Using the Internet", requiredSteps: 3 },
  { id: 5, key: "upi", title: "UPI Payment Safety", requiredSteps: 3 },
  { id: 6, key: "scams", title: "Recognise Online Scams", requiredSteps: 3 }
];

function getDb() {
  if (dbInstance) return dbInstance;
  const dir = path.dirname(config.dbPath);
  fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(config.dbPath);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  initSchema(db);
  seedAdminUser(db);
  dbInstance = db;
  return dbInstance;
}

function initSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL CHECK(role IN ('user', 'admin')) DEFAULT 'user',
      preferred_language TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL,
      last_login_at TEXT,
      last_activity_at TEXT
    );

    CREATE TABLE IF NOT EXISTS lesson_progress (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      lesson_id INTEGER NOT NULL CHECK(lesson_id BETWEEN 1 AND 6),
      status TEXT NOT NULL CHECK(status IN ('not_started', 'in_progress', 'completed')) DEFAULT 'not_started',
      current_step INTEGER NOT NULL DEFAULT 0,
      completed_steps_json TEXT NOT NULL DEFAULT '[]',
      practice_completed INTEGER NOT NULL DEFAULT 0,
      progress_percent INTEGER NOT NULL DEFAULT 0,
      completed_at TEXT,
      last_activity_at TEXT NOT NULL,
      UNIQUE(user_id, lesson_id)
    );

    CREATE TABLE IF NOT EXISTS quiz_attempts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      score INTEGER NOT NULL,
      total INTEGER NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS feedback_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      user_name TEXT,
      lesson_key TEXT NOT NULL,
      rating TEXT NOT NULL,
      comments TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );
  `);
}

function seedAdminUser(db) {
  const existingAdmin = db
    .prepare("SELECT id FROM users WHERE role = 'admin' LIMIT 1")
    .get();
  if (existingAdmin) return;

  const now = new Date().toISOString();
  const passwordHash = hashPassword(config.adminSeed.password);
  db.prepare(
    `INSERT INTO users (name, email, password_hash, role, preferred_language, created_at, last_activity_at)
     VALUES (?, ?, ?, 'admin', 'en', ?, ?)`
  ).run(config.adminSeed.name, config.adminSeed.email, passwordHash, now, now);
}

function initializeUserLessonRows(db, userId) {
  const now = new Date().toISOString();
  const insert = db.prepare(
    `INSERT OR IGNORE INTO lesson_progress
     (user_id, lesson_id, status, current_step, completed_steps_json, practice_completed, progress_percent, last_activity_at)
     VALUES (?, ?, 'not_started', 0, '[]', 0, 0, ?)`
  );
  for (const lesson of LESSON_CATALOG) {
    insert.run(userId, lesson.id, now);
  }
}

function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}

module.exports = {
  LESSON_CATALOG,
  getDb,
  initializeUserLessonRows,
  closeDb
};
