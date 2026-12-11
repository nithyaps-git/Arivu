(function () {
  var searchTimer = null;

  function t(key, vars) {
    return window.ArivuI18nService.t(key, vars);
  }

  function formatDate(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  }

  function formatShortDate(iso) {
    if (!iso) return "—";
    try {
      return new Date(iso).toLocaleDateString();
    } catch {
      return iso;
    }
  }

  function renderLessonBadge(status) {
    var span = document.createElement("span");
    if (status === "completed") {
      span.className = "status-pill-done";
      span.textContent = "✓";
      span.title = t("common.completed");
    } else if (status === "in_progress") {
      span.className = "status-pill-progress";
      span.textContent = t("admin.statusInProgressShort");
      span.title = t("common.inProgress");
    } else {
      span.className = "status-pill-pending";
      span.textContent = t("admin.statusPending");
      span.title = t("common.notStarted");
    }
    return span;
  }

  function renderChart(lessonStats) {
    var container = document.getElementById("admin-lesson-chart");
    if (!container) return;
    container.innerHTML = "";

    var trLessons = t("lessons");
    (lessonStats || []).forEach(function (stat) {
      var tr = trLessons[stat.lessonId - 1];
      var row = document.createElement("div");
      row.className = "admin-chart-row";

      var label = document.createElement("div");
      label.className = "admin-chart-label";
      label.textContent = stat.lessonId + ". " + (tr ? tr.title : stat.title);

      var track = document.createElement("div");
      track.className = "progress-bar-track";
      track.style.margin = "0";
      var fill = document.createElement("div");
      fill.className = "progress-bar-fill";
      fill.style.width = stat.completionRate + "%";
      track.appendChild(fill);

      var pctText = document.createElement("div");
      pctText.className = "helper-text";
      pctText.style.margin = "0";
      pctText.style.fontWeight = "800";
      pctText.textContent = stat.completionRate + "% (" + stat.completedCount + ")";

      row.appendChild(label);
      row.appendChild(track);
      row.appendChild(pctText);
      container.appendChild(row);
    });
  }

  async function openUserDetail(userId) {
    var card = document.getElementById("admin-user-detail-card");
    var body = document.getElementById("admin-user-detail-body");
    if (!card || !body) return;

    body.innerHTML = "";
    body.textContent = t("common.loading");
    card.classList.remove("hidden");

    try {
      var data = await window.ArivuApi.getAdminUserDetail(userId);
      body.innerHTML = "";

      var metaP = document.createElement("p");
      metaP.innerHTML = "";
      metaP.textContent =
        data.user.name +
        " (" +
        data.user.email +
        ") • " +
        t("admin.colRegDate") +
        ": " +
        formatDate(data.user.created_at) +
        " • " +
        t("admin.colLastLogin") +
        ": " +
        formatDate(data.user.last_login_at);
      body.appendChild(metaP);

      var trLessons = t("lessons");
      var list = document.createElement("div");
      list.style.display = "grid";
      list.style.gap = "8px";
      (data.lessons || []).forEach(function (l) {
        var row = document.createElement("div");
        row.className = "info-box info-box-calm";
        row.style.marginTop = "0";
        var tr = trLessons[l.lesson_id - 1];
        row.textContent =
          "Lesson " +
          l.lesson_id +
          " (" +
          (tr ? tr.title : "") +
          "): " +
          l.status.toUpperCase() +
          " • " +
          l.progress_percent +
          "%" +
          (l.completed_at ? " • Completed: " + formatDate(l.completed_at) : "");
        list.appendChild(row);
      });
      body.appendChild(list);

      if (data.quizzes && data.quizzes.length) {
        var qTitle = document.createElement("h3");
        qTitle.style.marginTop = "16px";
        qTitle.textContent = t("admin.recentQuizzesTitle");
        body.appendChild(qTitle);

        data.quizzes.forEach(function (q) {
          var qRow = document.createElement("p");
          qRow.className = "helper-text";
          qRow.textContent = q.score + " / " + q.total + " — " + formatDate(q.created_at);
          body.appendChild(qRow);
        });
      }
      card.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch (err) {
      body.textContent = err.message;
    }
  }

  function renderTable(users) {
    var tbody = document.getElementById("admin-users-tbody");
    var emptyEl = document.getElementById("admin-empty-users");
    if (!tbody) return;
    tbody.innerHTML = "";

    if (!users || !users.length) {
      if (emptyEl) emptyEl.classList.remove("hidden");
      return;
    }
    if (emptyEl) emptyEl.classList.add("hidden");

    users.forEach(function (u) {
      var tr = document.createElement("tr");

      var tdId = document.createElement("td");
      tdId.textContent = "#" + u.id;
      tr.appendChild(tdId);

      var tdName = document.createElement("td");
      tdName.style.fontWeight = "800";
      tdName.textContent = u.name;
      tr.appendChild(tdName);

      var tdEmail = document.createElement("td");
      tdEmail.textContent = u.email;
      tr.appendChild(tdEmail);

      var tdReg = document.createElement("td");
      tdReg.textContent = formatShortDate(u.registrationDate);
      tr.appendChild(tdReg);

      var tdLogin = document.createElement("td");
      tdLogin.textContent = formatShortDate(u.lastLoginAt);
      tr.appendChild(tdLogin);

      (u.lessons || []).forEach(function (lesson) {
        var tdL = document.createElement("td");
        tdL.appendChild(renderLessonBadge(lesson.status));
        tr.appendChild(tdL);
      });

      var tdProg = document.createElement("td");
      tdProg.style.fontWeight = "800";
      tdProg.textContent = u.overallProgress + "%";
      tr.appendChild(tdProg);

      var tdAct = document.createElement("td");
      tdAct.textContent = formatShortDate(u.lastActivityAt);
      tr.appendChild(tdAct);

      var tdAction = document.createElement("td");
      var detailBtn = document.createElement("button");
      detailBtn.type = "button";
      detailBtn.className = "btn btn-outline btn-compact";
      detailBtn.textContent = t("admin.viewBtn");
      detailBtn.addEventListener("click", function () {
        openUserDetail(u.id);
      });
      tdAction.appendChild(detailBtn);
      tr.appendChild(tdAction);

      tbody.appendChild(tr);
    });
  }

  async function loadDashboard() {
    var loadingEl = document.getElementById("admin-loading-banner");
    var errorEl = document.getElementById("admin-error-banner");
    var searchEl = document.getElementById("admin-search-input");
    var statusEl = document.getElementById("admin-status-filter");

    if (errorEl) errorEl.classList.add("hidden");
    if (loadingEl) loadingEl.classList.remove("hidden");

    try {
      var searchVal = searchEl ? searchEl.value.trim() : "";
      var statusVal = statusEl ? statusEl.value : "all";
      var data = await window.ArivuApi.getAdminOverview(searchVal, statusVal);

      document.getElementById("kpi-total-users").textContent = String(data.stats.totalUsers);
      document.getElementById("kpi-completed-all").textContent = String(data.stats.completedAllUsers);
      document.getElementById("kpi-currently-learning").textContent = String(data.stats.currentlyLearningUsers);
      document.getElementById("kpi-not-started").textContent = String(data.stats.notStartedUsers);
      document.getElementById("kpi-avg-progress").textContent = data.stats.averageProgressPercent + "%";

      renderChart(data.lessonStats);
      renderTable(data.users);
    } catch (err) {
      if (errorEl) {
        errorEl.textContent = err.message;
        errorEl.classList.remove("hidden");
      }
    } finally {
      if (loadingEl) loadingEl.classList.add("hidden");
    }
  }

  function bindAdminEvents() {
    var refreshBtn = document.getElementById("btn-admin-refresh");
    if (refreshBtn) {
      refreshBtn.addEventListener("click", loadDashboard);
    }
    var searchEl = document.getElementById("admin-search-input");
    if (searchEl) {
      searchEl.addEventListener("input", function () {
        window.clearTimeout(searchTimer);
        searchTimer = window.setTimeout(loadDashboard, 250);
      });
    }
    var statusEl = document.getElementById("admin-status-filter");
    if (statusEl) {
      statusEl.addEventListener("change", loadDashboard);
    }
    var closeBtn = document.getElementById("btn-admin-close-detail");
    if (closeBtn) {
      closeBtn.addEventListener("click", function () {
        document.getElementById("admin-user-detail-card").classList.add("hidden");
      });
    }
  }

  window.ArivuAdmin = {
    loadDashboard: loadDashboard,
    bindAdminEvents: bindAdminEvents
  };
})();
