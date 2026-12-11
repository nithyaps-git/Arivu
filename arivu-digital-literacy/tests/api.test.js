"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

async function runTests() {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "arivu-test-"));
  process.env.DB_PATH = path.join(tempDir, "test-arivu.db");
  process.env.ADMIN_EMAIL = "admin-test@arivu.org";
  process.env.ADMIN_PASSWORD = "AdminSecretPassword!99";

  const { createApp } = require("../server");
  const { closeDb } = require("../backend/db");

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, "127.0.0.1", () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  async function api(route, { method = "GET", body, token } = {}) {
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(baseUrl + route, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
    const text = await res.text();
    let json = null;
    try {
      json = JSON.parse(text);
    } catch {
      json = text;
    }
    return { status: res.status, json, headers: res.headers };
  }

  try {
    // 1. Health check & static screenshots check
    const health = await api("/api/health");
    assert.equal(health.status, 200);
    assert.equal(health.json.status, "ok");

    const homeHtml = await fetch(baseUrl + "/");
    assert.equal(homeHtml.status, 200);

    const screenshots = [
      "home-screen.jpg",
      "phone-dialer.jpg",
      "contacts-list.jpg",
      "new-contact.jpg",
      "messages-inbox.jpg",
      "chrome-home.jpg",
      "phonepe-unlock.jpg",
      "phonepe-home.jpg",
      "scam-beta-emergency.jpg",
      "scam-prize-otp.jpg",
      "scam-otp-uncle.jpg"
    ];
    for (const file of screenshots) {
      const imgRes = await fetch(`${baseUrl}/assets/screenshots/${file}`);
      assert.equal(imgRes.status, 200, `Screenshot ${file} should be served cleanly`);
    }

    // 2. Public registration always creates role 'user' (even if role='admin' is injected)
    const regRes = await api("/api/auth/register", {
      method: "POST",
      body: {
        name: "Lakshmi Devi",
        email: "lakshmi@example.com",
        password: "password123",
        role: "admin",
        language: "kn"
      }
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.json.user.role, "user");
    assert.equal(regRes.json.user.password_hash, undefined);
    assert.equal(regRes.json.progress.overallProgress, 0);
    const learnerToken = regRes.json.token;
    assert.ok(learnerToken);

    // Register a second learner who has not started
    const reg2Res = await api("/api/auth/register", {
      method: "POST",
      body: {
        name: "Ramesh Rao",
        email: "ramesh@example.com",
        password: "password456"
      }
    });
    assert.equal(reg2Res.status, 201);

    // Duplicate registration should return 409
    const dupRes = await api("/api/auth/register", {
      method: "POST",
      body: { name: "Dup", email: "lakshmi@example.com", password: "password123" }
    });
    assert.equal(dupRes.status, 409);

    // 3. Learner cannot access Admin endpoint or Admin login
    const forbiddenAdminOverview = await api("/api/admin/overview", { token: learnerToken });
    assert.equal(forbiddenAdminOverview.status, 403);

    const userAtAdminLogin = await api("/api/auth/admin-login", {
      method: "POST",
      body: { email: "lakshmi@example.com", password: "password123" }
    });
    assert.equal(userAtAdminLogin.status, 403);

    // 4. Opening a lesson step marks 'in_progress', not 'completed'
    const stepOpen = await api("/api/progress/step", {
      method: "POST",
      token: learnerToken,
      body: { lessonId: 1, stepIndex: 0 }
    });
    assert.equal(stepOpen.status, 200);
    assert.equal(stepOpen.json.completedCount, 0);

    // Completing lesson without completing practice/steps is rejected (400)
    const prematureComplete = await api("/api/progress/complete", {
      method: "POST",
      token: learnerToken,
      body: { lessonId: 2 }
    });
    assert.equal(prematureComplete.status, 400);

    // Record practice on lesson 1, 2, 3 and complete them (3/6 = 50%)
    for (const lid of [1, 2, 3]) {
      await api("/api/progress/step", {
        method: "POST",
        token: learnerToken,
        body: { lessonId: lid, stepIndex: 4, completedStep: 4, practiceDone: true }
      });
      const compRes = await api("/api/progress/complete", {
        method: "POST",
        token: learnerToken,
        body: { lessonId: lid, completedSteps: [0, 1, 2, 3, 4], practiceCompleted: true }
      });
      assert.equal(compRes.status, 200);
    }

    // Re-login and verify persistence in database
    const loginAgain = await api("/api/auth/login", {
      method: "POST",
      body: { email: "lakshmi@example.com", password: "password123" }
    });
    assert.equal(loginAgain.status, 200);
    assert.equal(loginAgain.json.progress.completedCount, 3);
    assert.equal(loginAgain.json.progress.overallProgress, 50);

    // Quiz & feedback submission
    const quizRes = await api("/api/progress/quiz", {
      method: "POST",
      token: learnerToken,
      body: { score: 3, total: 3 }
    });
    assert.equal(quizRes.status, 200);
    assert.equal(quizRes.json.quizLast.score, 3);

    const fbRes = await api("/api/feedback", {
      method: "POST",
      token: learnerToken,
      body: { lessonKey: "lesson_1", rating: "easy", comments: "Very clear instructions!" }
    });
    assert.equal(fbRes.status, 201);

    // 5. Admin cannot log in via Learner login tab
    const adminAtUserLogin = await api("/api/auth/login", {
      method: "POST",
      body: { email: "admin-test@arivu.org", password: "AdminSecretPassword!99" }
    });
    assert.equal(adminAtUserLogin.status, 403);

    // 6. Admin login & live DB overview
    const adminLogin = await api("/api/auth/admin-login", {
      method: "POST",
      body: { email: "admin-test@arivu.org", password: "AdminSecretPassword!99" }
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.json.user.role, "admin");
    const adminToken = adminLogin.json.token;

    const overview = await api("/api/admin/overview", { token: adminToken });
    assert.equal(overview.status, 200);
    assert.equal(overview.json.stats.totalUsers, 2);
    assert.equal(overview.json.stats.currentlyLearningUsers, 1);
    assert.equal(overview.json.stats.notStartedUsers, 1);
    assert.equal(overview.json.stats.completedAllUsers, 0);

    const lakshmiRow = overview.json.users.find((u) => u.email === "lakshmi@example.com");
    assert.ok(lakshmiRow);
    assert.equal(lakshmiRow.overallProgress, 50);
    assert.equal(lakshmiRow.completedCount, 3);

    // Search & status filtering
    const filteredSearch = await api("/api/admin/overview?search=lakshmi&status=in_progress", {
      token: adminToken
    });
    assert.equal(filteredSearch.status, 200);
    assert.equal(filteredSearch.json.users.length, 1);
    assert.equal(filteredSearch.json.users[0].name, "Lakshmi Devi");

    console.log("ALL ARIVU FULL-STACK TESTS PASSED (Auth, RBAC, DB Progress, Admin Overview, Assets)");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    closeDb();
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

runTests().catch((err) => {
  console.error("TEST FAILED:", err);
  process.exit(1);
});
