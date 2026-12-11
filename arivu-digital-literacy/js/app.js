(function () {
  var FONT_SCALES = [0.9, 1.0, 1.15, 1.3, 1.45];

  var appState = null;
  var activeView = "login";
  var currentLessonId = 1;
  var currentStepIndex = 0;
  var completedStepsInSession = {}; // { lessonId: Set/Array of step indices practiced }

  var quizState = {
    round: 0,
    indices: [0, 1, 2],
    currentPos: 0,
    score: 0,
    answered: false,
    selectedIndex: null,
    finished: false
  };

  var scamState = {
    currentPos: 0,
    score: 0,
    answered: false,
    chosenCategory: null,
    finished: false
  };

  function t(key, vars) {
    return window.ArivuI18nService.t(key, vars);
  }

  function announce(msg) {
    var el = document.getElementById("sr-announcer");
    if (el) {
      el.textContent = "";
      window.setTimeout(function () {
        el.textContent = msg;
      }, 30);
    }
  }

  function showGlobalBanner(msg, type) {
    var banner = document.getElementById("global-banner");
    if (!banner) return;
    if (!msg) {
      banner.classList.add("hidden");
      banner.textContent = "";
      return;
    }
    banner.className = "alert-banner " + (type === "error" ? "alert-error" : type === "info" ? "alert-info" : "alert-success");
    banner.textContent = msg;
    banner.classList.remove("hidden");
  }

  function applyProgressFromServer(progressData) {
    if (!progressData) return;
    appState.completedLessons = Array.isArray(progressData.completedLessons) ? progressData.completedLessons.slice() : [];
    appState.lessonsProgress = {};
    if (Array.isArray(progressData.lessons)) {
      progressData.lessons.forEach(function (l) {
        appState.lessonsProgress[l.lessonId] = l;
      });
    }
    if (progressData.lastPosition) {
      appState.lastPosition = progressData.lastPosition;
    }
    appState.quizLast = progressData.quizLast || null;
  }

  function applyA11ySettings() {
    var root = document.documentElement;
    var a11y = appState.a11y;
    root.style.setProperty("--font-scale", String(a11y.fontScale));
    root.setAttribute("data-contrast", a11y.highContrast ? "high" : "normal");
    root.setAttribute("data-motion", a11y.reduceMotion ? "off" : "on");

    var pct = Math.round(a11y.fontScale * 100);
    var badge = document.getElementById("text-size-indicator");
    if (badge) badge.textContent = pct + "%";

    var decBtn = document.getElementById("btn-text-decrease");
    var incBtn = document.getElementById("btn-text-increase");
    if (decBtn) decBtn.disabled = a11y.fontScale <= FONT_SCALES[0];
    if (incBtn) incBtn.disabled = a11y.fontScale >= FONT_SCALES[FONT_SCALES.length - 1];

    var contrastBtn = document.getElementById("btn-contrast-toggle");
    if (contrastBtn) contrastBtn.setAttribute("aria-pressed", String(a11y.highContrast));

    var motionBtn = document.getElementById("btn-motion-toggle");
    if (motionBtn) motionBtn.setAttribute("aria-pressed", String(a11y.reduceMotion));
  }

  function setReadingMode(enabled) {
    document.documentElement.setAttribute("data-reading-mode", enabled ? "on" : "off");
    var btn = document.getElementById("btn-reading-mode");
    if (btn) {
      btn.setAttribute("aria-pressed", String(enabled));
      var span = btn.querySelector("span:last-child");
      if (span) {
        span.textContent = t(enabled ? "lesson.readingModeExit" : "lesson.readingMode");
      }
    }
  }

  function updateHeaderNavVisibility() {
    var nav = document.getElementById("main-nav");
    var userNav = document.getElementById("user-nav-list");
    var adminNav = document.getElementById("admin-nav-list");
    var pill = document.getElementById("header-user-pill");
    if (!nav || !pill) return;

    if (!appState.user.signedIn) {
      nav.classList.add("hidden");
      pill.textContent = "";
      return;
    }

    nav.classList.remove("hidden");
    var isAdmin = appState.user.role === "admin";
    if (userNav) userNav.classList.toggle("hidden", isAdmin);
    if (adminNav) adminNav.classList.toggle("hidden", !isAdmin);

    pill.textContent = isAdmin
      ? t("nav.adminAs", { name: appState.user.name || "Admin" })
      : t("nav.signedInAs", { name: appState.user.name || "Learner" });

    var navBtns = document.querySelectorAll(".nav-btn[data-nav]");
    for (var i = 0; i < navBtns.length; i += 1) {
      var target = navBtns[i].getAttribute("data-nav");
      if (target === activeView) {
        navBtns[i].setAttribute("aria-current", "page");
      } else {
        navBtns[i].removeAttribute("aria-current");
      }
    }
  }

  function navigateTo(viewName) {
    window.ArivuSpeech.stop();
    window.ArivuPhoneSim.stopDemo();
    if (viewName !== "lesson") {
      setReadingMode(false);
    }

    // Strict UI route guards matching backend RBAC
    if (!appState.user.signedIn && viewName !== "login") {
      viewName = "login";
    } else if (appState.user.signedIn && appState.user.role !== "admin" && viewName === "admin") {
      showGlobalBanner(t("admin.accessDenied"), "error");
      viewName = "dashboard";
    } else if (appState.user.signedIn && appState.user.role === "admin" && viewName === "login") {
      viewName = "admin";
    } else if (appState.user.signedIn && appState.user.role === "user" && viewName === "login") {
      viewName = "dashboard";
    }

    activeView = viewName;
    var views = document.querySelectorAll(".view-section");
    for (var i = 0; i < views.length; i += 1) {
      views[i].classList.add("hidden");
    }

    var target = document.getElementById("view-" + viewName);
    if (target) {
      target.classList.remove("hidden");
    }

    updateHeaderNavVisibility();
    renderActiveView();

    var main = document.getElementById("main-content");
    if (main) main.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: appState.a11y.reduceMotion ? "auto" : "smooth" });
  }

  function renderActiveView() {
    if (activeView === "dashboard") {
      renderDashboard();
    } else if (activeView === "lesson") {
      renderLesson();
    } else if (activeView === "quiz") {
      renderQuiz();
    } else if (activeView === "scam") {
      renderScam();
    } else if (activeView === "feedback") {
      loadAndRenderFeedback();
    } else if (activeView === "help") {
      renderHelp();
    } else if (activeView === "admin") {
      window.ArivuAdmin.loadDashboard();
    }
  }

  /* ==================== AUTH TABS & ACTIONS ==================== */
  function switchAuthTab(tabName) {
    var tabs = document.querySelectorAll(".auth-tab");
    for (var i = 0; i < tabs.length; i += 1) {
      var active = tabs[i].getAttribute("data-auth-tab") === tabName;
      tabs[i].classList.toggle("active", active);
      tabs[i].setAttribute("aria-selected", String(active));
    }

    document.getElementById("form-user-login").classList.toggle("hidden", tabName !== "user-login");
    document.getElementById("form-user-register").classList.toggle("hidden", tabName !== "user-register");
    document.getElementById("form-admin-login").classList.toggle("hidden", tabName !== "admin-login");
  }

  function showAuthError(elId, msg) {
    var el = document.getElementById(elId);
    if (!el) return;
    if (!msg) {
      el.classList.add("hidden");
      el.textContent = "";
    } else {
      el.textContent = msg;
      el.classList.remove("hidden");
    }
  }

  /* ==================== DASHBOARD ==================== */
  function getNextLessonTarget() {
    for (var i = 1; i <= 6; i += 1) {
      if (appState.completedLessons.indexOf(i) === -1) {
        var lp = appState.lessonsProgress[i];
        return {
          lessonId: i,
          stepIndex: lp && typeof lp.currentStep === "number" ? lp.currentStep : 0
        };
      }
    }
    return { lessonId: 1, stepIndex: 0 };
  }

  function renderDashboard() {
    var heading = document.getElementById("dashboard-heading");
    if (heading) {
      heading.textContent = t("dashboard.welcomeNamed", { name: appState.user.name || "Learner" });
    }

    var hintCard = document.getElementById("first-visit-hint");
    if (hintCard) {
      hintCard.classList.toggle("hidden", Boolean(appState.hintDismissed));
    }

    var doneCount = appState.completedLessons.length;
    var pendingCount = Math.max(0, 6 - doneCount);
    var pct = Math.round((doneCount / 6) * 100);

    var fractionEl = document.getElementById("progress-fraction-text");
    if (fractionEl) {
      fractionEl.textContent = pct + "% (" + t("dashboard.progressFraction", { done: doneCount }) + ")";
    }

    var countsEl = document.getElementById("dashboard-progress-counts");
    if (countsEl) {
      countsEl.textContent =
        t("dashboard.completedCountLabel", { count: doneCount }) +
        "  •  " +
        t("dashboard.pendingCountLabel", { count: pendingCount });
    }

    var bar = document.getElementById("dashboard-progress-bar");
    var fill = document.getElementById("dashboard-progress-fill");
    if (bar && fill) {
      bar.setAttribute("aria-valuenow", String(pct));
      fill.style.width = pct + "%";
    }

    var quizSummary = document.getElementById("dashboard-quiz-summary");
    if (quizSummary) {
      quizSummary.textContent = appState.quizLast
        ? t("dashboard.quizLastScore", { score: appState.quizLast.score, total: appState.quizLast.total })
        : t("dashboard.quizNoScore");
    }

    var certBanner = document.getElementById("dashboard-certificate-banner");
    if (certBanner) {
      certBanner.classList.toggle("hidden", doneCount < 6);
      var recipientLine = document.getElementById("cert-recipient-line");
      if (recipientLine && doneCount === 6) {
        recipientLine.textContent = t("certificate.awardedTo", { name: appState.user.name });
      }
    }

    var startLabel = document.getElementById("start-continue-label");
    var nextTarget = getNextLessonTarget();
    if (startLabel) {
      if (doneCount === 0 && (!appState.lessonsProgress[1] || appState.lessonsProgress[1].status === "not_started")) {
        startLabel.textContent = t("dashboard.startLearning");
      } else {
        startLabel.textContent = t("dashboard.continueLearning", { num: nextTarget.lessonId });
      }
    }

    // Render 6 Lesson Cards (using exact Chrome & PhonePe SVGs for Lessons 4 and 5)
    var grid = document.getElementById("lessons-grid");
    if (!grid) return;
    grid.innerHTML = "";

    var translatedLessons = t("lessons");
    var metaLessons = window.ArivuData.LESSONS;

    for (var i = 0; i < metaLessons.length; i += 1) {
      (function (idx) {
        var meta = metaLessons[idx];
        var tr = translatedLessons[idx];
        var serverRec = appState.lessonsProgress[meta.id];
        var isCompleted = appState.completedLessons.indexOf(meta.id) !== -1;
        var isCurrent = !isCompleted && serverRec && serverRec.status === "in_progress";

        var card = document.createElement("article");
        card.className = "card lesson-card";

        var topRow = document.createElement("div");
        topRow.className = "lesson-card-top";

        var iconWrap = document.createElement("div");
        iconWrap.className = "lesson-icon-circle";
        iconWrap.setAttribute("aria-hidden", "true");
        if (meta.iconHtml) {
          iconWrap.innerHTML = meta.iconHtml;
        } else {
          iconWrap.textContent = meta.icon;
        }

        var statusBadge = document.createElement("span");
        if (isCompleted) {
          statusBadge.className = "badge badge-success";
          statusBadge.textContent = "✔ " + t("common.completed");
        } else if (isCurrent) {
          statusBadge.className = "badge badge-teal";
          statusBadge.textContent = t("common.inProgress") + " (" + serverRec.progressPercent + "%)";
        } else {
          statusBadge.className = "badge badge-neutral";
          statusBadge.textContent = t("common.pendingStatus");
        }

        topRow.appendChild(iconWrap);
        topRow.appendChild(statusBadge);

        var bodyWrap = document.createElement("div");
        var labelSmall = document.createElement("div");
        labelSmall.className = "helper-text";
        labelSmall.style.marginBottom = "4px";
        labelSmall.style.fontWeight = "700";
        labelSmall.textContent = t("common.lessonLabel", { num: meta.id });

        var titleEl = document.createElement("h3");
        titleEl.className = "card-title";
        titleEl.textContent = tr.title;

        var descEl = document.createElement("p");
        descEl.textContent = tr.shortDesc;

        bodyWrap.appendChild(labelSmall);
        bodyWrap.appendChild(titleEl);
        bodyWrap.appendChild(descEl);

        var openBtn = document.createElement("button");
        openBtn.type = "button";
        openBtn.className = isCompleted ? "btn btn-secondary" : "btn btn-primary";
        openBtn.textContent = isCompleted
          ? t("dashboard.reviewLesson")
          : isCurrent
            ? t("dashboard.continueLesson")
            : t("dashboard.openLesson");
        openBtn.addEventListener("click", function () {
          openLesson(meta.id, isCurrent && typeof serverRec.currentStep === "number" ? serverRec.currentStep : 0);
        });

        card.appendChild(topRow);
        card.appendChild(bodyWrap);
        card.appendChild(openBtn);
        grid.appendChild(card);
      })(i);
    }
  }

  function syncStepToBackend(lessonId, stepIndex, completedStep, practiceDone) {
    if (!appState.user.signedIn || appState.user.role !== "user") return;
    window.ArivuApi.saveStepProgress({
      lessonId: lessonId,
      stepIndex: stepIndex,
      completedStep: completedStep,
      practiceDone: Boolean(practiceDone)
    })
      .then(function (updated) {
        applyProgressFromServer(updated);
      })
      .catch(function () {
        // Silent background sync fallback
      });
  }

  function openLesson(lessonId, stepIdx) {
    currentLessonId = lessonId;
    currentStepIndex = typeof stepIdx === "number" ? stepIdx : 0;
    if (!completedStepsInSession[currentLessonId]) {
      var existingSteps = appState.lessonsProgress[currentLessonId]?.completedSteps || [];
      completedStepsInSession[currentLessonId] = existingSteps.slice();
    }

    var completePanel = document.getElementById("lesson-complete-panel");
    if (completePanel) completePanel.classList.add("hidden");

    // Record step view as 'in_progress' (never marks lesson complete just for opening!)
    syncStepToBackend(currentLessonId, currentStepIndex, null, false);
    navigateTo("lesson");
  }

  /* ==================== LESSON MODULE ==================== */
  function updateSpeechControlsUI(speechInfo) {
    var pauseBtn = document.getElementById("btn-speech-pause");
    var resumeBtn = document.getElementById("btn-speech-resume");
    var stopBtn = document.getElementById("btn-speech-stop");
    var statusMsg = document.getElementById("speech-status-msg");

    if (pauseBtn) pauseBtn.disabled = !(speechInfo.isSpeaking && !speechInfo.isPaused);
    if (resumeBtn) resumeBtn.disabled = !(speechInfo.isSpeaking && speechInfo.isPaused);
    if (stopBtn) stopBtn.disabled = !speechInfo.isSpeaking;
    if (statusMsg && speechInfo.message !== undefined) statusMsg.textContent = speechInfo.message;
  }

  function markCurrentStepPracticed() {
    if (!completedStepsInSession[currentLessonId]) {
      completedStepsInSession[currentLessonId] = [];
    }
    if (completedStepsInSession[currentLessonId].indexOf(currentStepIndex) === -1) {
      completedStepsInSession[currentLessonId].push(currentStepIndex);
    }
    syncStepToBackend(currentLessonId, currentStepIndex, currentStepIndex, true);
  }

  function renderLesson() {
    var lessonMeta = window.ArivuData.LESSONS[currentLessonId - 1];
    var totalSteps = lessonMeta.steps.length;
    if (currentStepIndex >= totalSteps) currentStepIndex = totalSteps - 1;

    var translatedLessons = t("lessons");
    var trLesson = translatedLessons[currentLessonId - 1];
    var trStep = trLesson.steps[currentStepIndex];
    var stepMeta = lessonMeta.steps[currentStepIndex];

    var isCompleted = appState.completedLessons.indexOf(currentLessonId) !== -1;

    document.getElementById("lesson-badge-number").textContent = t("common.lessonLabel", { num: currentLessonId });
    document.getElementById("lesson-badge-completed").classList.toggle("hidden", !isCompleted);
    document.getElementById("lesson-title").textContent = trLesson.title;

    document.getElementById("lesson-step-indicator").textContent = t("common.stepOf", {
      current: currentStepIndex + 1,
      total: totalSteps
    });

    var dotsWrap = document.getElementById("lesson-step-dots");
    if (dotsWrap) {
      dotsWrap.innerHTML = "";
      var practicedList = completedStepsInSession[currentLessonId] || [];
      for (var d = 0; d < totalSteps; d += 1) {
        var dot = document.createElement("span");
        dot.className = "step-dot" + (d === currentStepIndex ? " current" : practicedList.indexOf(d) !== -1 ? " done" : "");
        dotsWrap.appendChild(dot);
      }
    }

    var bar = document.getElementById("lesson-progress-bar");
    var fill = document.getElementById("lesson-progress-fill");
    if (bar && fill) {
      bar.setAttribute("aria-valuemax", String(totalSteps));
      bar.setAttribute("aria-valuenow", String(currentStepIndex + 1));
      fill.style.width = ((currentStepIndex + 1) / totalSteps) * 100 + "%";
    }

    document.getElementById("lesson-step-heading").textContent = trStep.heading;
    document.getElementById("lesson-step-body").textContent = trStep.body;
    document.getElementById("lesson-try-it-prompt").textContent = trStep.tryItPrompt;
    document.getElementById("lesson-written-alt").textContent = trStep.writtenAlt;

    var prevBtn = document.getElementById("btn-lesson-prev");
    var nextBtn = document.getElementById("btn-lesson-next");
    var finishBtn = document.getElementById("btn-lesson-finish");

    prevBtn.disabled = currentStepIndex === 0;
    nextBtn.classList.toggle("hidden", currentStepIndex === totalSteps - 1);
    finishBtn.classList.toggle("hidden", currentStepIndex !== totalSteps - 1);

    var speechMsgEl = document.getElementById("speech-status-msg");
    if (speechMsgEl) {
      speechMsgEl.textContent = window.ArivuSpeech.isSupported() ? "" : t("speech.unsupportedMsg");
    }
    updateSpeechControlsUI({ isSpeaking: false, isPaused: false });

    window.ArivuPhoneSim.renderScene(stepMeta, trStep, function (successText) {
      markCurrentStepPracticed();
      announce(successText);
    });
  }

  async function finishCurrentLesson() {
    window.ArivuSpeech.stop();
    var practicedList = completedStepsInSession[currentLessonId] || [];
    var totalSteps = window.ArivuData.LESSONS[currentLessonId - 1].steps.length;

    // Require engaging in the interactive practice / steps before marking complete
    var practicedEnough = practicedList.length >= 1 || appState.completedLessons.indexOf(currentLessonId) !== -1;
    if (!practicedEnough) {
      var fb = document.getElementById("lesson-try-it-feedback");
      if (fb) {
        fb.className = "alert-banner alert-info";
        fb.textContent = "ℹ " + t("lesson.completePracticeFirst");
        fb.classList.remove("hidden");
      }
      window.ArivuPhoneSim.focusPracticeTarget();
      return;
    }

    try {
      var updated = await window.ArivuApi.completeLesson({
        lessonId: currentLessonId,
        completedSteps: [0, 1, 2, 3, 4].slice(0, totalSteps),
        practiceCompleted: true
      });
      applyProgressFromServer(updated);
    } catch (err) {
      showGlobalBanner(err.message, "error");
      return;
    }

    document.getElementById("lesson-badge-completed").classList.remove("hidden");

    var translatedLessons = t("lessons");
    var trLesson = translatedLessons[currentLessonId - 1];
    var completePanel = document.getElementById("lesson-complete-panel");
    var msgEl = document.getElementById("lesson-complete-message");
    var prevLessonBtn = document.getElementById("btn-complete-prev-lesson");
    var prevLessonLabel = document.getElementById("btn-complete-prev-label");
    var nextLessonBtn = document.getElementById("btn-complete-next-lesson");
    var nextLessonLabel = document.getElementById("btn-complete-next-label");

    if (appState.completedLessons.length === 6 && currentLessonId === 6) {
      msgEl.textContent = t("lesson.allLessonsDone");
    } else {
      msgEl.textContent = t("lesson.completeMessage", { num: currentLessonId, title: trLesson.title });
    }

    if (prevLessonBtn && prevLessonLabel) {
      prevLessonBtn.classList.toggle("hidden", currentLessonId <= 1);
      if (currentLessonId > 1) {
        prevLessonLabel.textContent = t("lesson.prevLessonNamed", {
          title: translatedLessons[currentLessonId - 2].title
        });
      }
    }

    if (nextLessonBtn && nextLessonLabel) {
      nextLessonBtn.classList.toggle("hidden", currentLessonId >= 6);
      if (currentLessonId < 6) {
        nextLessonLabel.textContent = t("lesson.nextLessonNamed", {
          title: translatedLessons[currentLessonId].title
        });
      }
    }

    if (completePanel) {
      completePanel.classList.remove("hidden");
      completePanel.scrollIntoView({ behavior: appState.a11y.reduceMotion ? "auto" : "smooth", block: "center" });
    }
    announce(t("lesson.completeTitle"));
  }

  /* ==================== QUIZ ==================== */
  function startNewQuizRound() {
    quizState.indices = window.ArivuData.pickQuizIndices(quizState.round);
    quizState.currentPos = 0;
    quizState.score = 0;
    quizState.answered = false;
    quizState.selectedIndex = null;
    quizState.finished = false;
    renderQuiz();
  }

  function renderQuiz() {
    var activeArea = document.getElementById("quiz-active-area");
    var resultArea = document.getElementById("quiz-result-area");
    var questionsPool = t("quiz.questions");

    if (quizState.finished) {
      activeArea.classList.add("hidden");
      resultArea.classList.remove("hidden");
      document.getElementById("quiz-final-score-text").textContent = t("quiz.finalScoreText", {
        score: quizState.score,
        total: 3
      });
      document.getElementById("quiz-final-encouragement").textContent =
        quizState.score >= 2 ? t("quiz.encouragementHigh") : t("quiz.encouragementLow");
      return;
    }

    activeArea.classList.remove("hidden");
    resultArea.classList.add("hidden");

    var qIdx = quizState.indices[quizState.currentPos];
    var qObj = questionsPool[qIdx];

    document.getElementById("quiz-question-number").textContent = t("quiz.questionNumber", {
      current: quizState.currentPos + 1,
      total: 3
    });
    document.getElementById("quiz-score-live").textContent = t("quiz.scoreLive", { score: quizState.score });
    document.getElementById("quiz-question-text").textContent = qObj.q;

    var optionsList = document.getElementById("quiz-options-list");
    optionsList.innerHTML = "";

    var feedbackBox = document.getElementById("quiz-feedback-box");
    var nextBtn = document.getElementById("btn-quiz-next");
    var nextLabel = document.getElementById("btn-quiz-next-label");
    nextLabel.textContent = quizState.currentPos === 2 ? t("quiz.finishQuiz") : t("quiz.nextQuestion");

    for (var i = 0; i < qObj.options.length; i += 1) {
      (function (optIdx) {
        var btn = document.createElement("button");
        btn.type = "button";
        btn.className = "btn quiz-option-btn";

        var prefix = "";
        if (quizState.answered) {
          btn.disabled = true;
          if (optIdx === qObj.answerIndex) {
            btn.classList.add("quiz-option-correct");
            prefix = "✔ ";
          } else if (optIdx === quizState.selectedIndex) {
            btn.classList.add("quiz-option-wrong");
            prefix = "✖ ";
          }
        }

        btn.textContent = prefix + qObj.options[optIdx];
        btn.addEventListener("click", function () {
          if (quizState.answered) return;
          quizState.answered = true;
          quizState.selectedIndex = optIdx;
          if (optIdx === qObj.answerIndex) quizState.score += 1;
          renderQuiz();
        });
        optionsList.appendChild(btn);
      })(i);
    }

    if (quizState.answered) {
      var isRight = quizState.selectedIndex === qObj.answerIndex;
      feedbackBox.className = "alert-banner " + (isRight ? "alert-success" : "alert-info");
      feedbackBox.textContent = (isRight ? t("quiz.correctPrefix") : t("quiz.wrongPrefix")) + " " + qObj.explanation;
      feedbackBox.classList.remove("hidden");
      nextBtn.classList.remove("hidden");
    } else {
      feedbackBox.classList.add("hidden");
      nextBtn.classList.add("hidden");
    }
  }

  /* ==================== SPOT THE SCAM (Safe / Suspicious / A Scam) ==================== */
  function startScamActivity() {
    scamState.currentPos = 0;
    scamState.score = 0;
    scamState.answered = false;
    scamState.chosenCategory = null;
    scamState.finished = false;
    renderScam();
  }

  function renderScam() {
    var examples = window.ArivuData.getScamExamples();
    var total = examples.length;
    var activeArea = document.getElementById("scam-active-area");
    var resultArea = document.getElementById("scam-result-area");

    if (scamState.finished) {
      activeArea.classList.add("hidden");
      resultArea.classList.remove("hidden");
      document.getElementById("scam-final-score-text").textContent = t("scam.finalScoreText", {
        score: scamState.score,
        total: total
      });
      return;
    }

    activeArea.classList.remove("hidden");
    resultArea.classList.add("hidden");

    var ex = examples[scamState.currentPos];
    document.getElementById("scam-progress-badge").textContent = t("scam.exampleNumber", {
      current: scamState.currentPos + 1,
      total: total
    });
    document.getElementById("scam-score-live").textContent = t("scam.scoreLive", { score: scamState.score });
    document.getElementById("scam-sender-label").textContent = ex.sender;
    document.getElementById("scam-channel-label").textContent = ex.channel;
    document.getElementById("scam-message-text").textContent = ex.message;

    var shotWrap = document.getElementById("scam-screenshot-wrap");
    var shotImg = document.getElementById("scam-screenshot-img");
    if (shotWrap && shotImg) {
      if (ex.screenshot) {
        shotImg.src = ex.screenshot;
        shotWrap.classList.remove("hidden");
      } else {
        shotWrap.classList.add("hidden");
      }
    }

    document.getElementById("btn-scam-safe").disabled = scamState.answered;
    document.getElementById("btn-scam-suspicious-choice").disabled = scamState.answered;
    document.getElementById("btn-scam-scam").disabled = scamState.answered;

    var feedbackPanel = document.getElementById("scam-feedback-box");
    var nextBtn = document.getElementById("btn-scam-next");
    var nextLabel = document.getElementById("btn-scam-next-label");
    nextLabel.textContent = scamState.currentPos === total - 1 ? t("scam.finishActivity") : t("scam.nextExample");

    if (scamState.answered) {
      var expectedCat = ex.category || (ex.isScam ? "scam" : "safe");
      var correctChoice =
        scamState.chosenCategory === expectedCat ||
        (expectedCat === "suspicious" && scamState.chosenCategory === "scam") ||
        (expectedCat === "scam" && scamState.chosenCategory === "suspicious");
      feedbackPanel.className = "scam-feedback-panel " + (correctChoice ? "alert-success" : "alert-info");
      document.getElementById("scam-feedback-verdict").textContent = correctChoice
        ? t("scam.verdictCorrect")
        : t("scam.verdictWrong");
      document.getElementById("scam-feedback-explanation").textContent = ex.explanation;
      document.getElementById("scam-feedback-signs").textContent = ex.warningSigns;
      document.getElementById("scam-feedback-safestep").textContent = ex.safeStep;
      feedbackPanel.classList.remove("hidden");
      nextBtn.classList.remove("hidden");
    } else {
      feedbackPanel.classList.add("hidden");
      nextBtn.classList.add("hidden");
    }
  }

  function handleScamChoice(category) {
    if (scamState.answered) return;
    var examples = window.ArivuData.getScamExamples();
    var ex = examples[scamState.currentPos];
    var expectedCat = ex.category || (ex.isScam ? "scam" : "safe");
    scamState.answered = true;
    scamState.chosenCategory = category;
    if (
      category === expectedCat ||
      (expectedCat === "suspicious" && category === "scam") ||
      (expectedCat === "scam" && category === "suspicious")
    ) {
      scamState.score += 1;
    }
    renderScam();
  }

  /* ==================== FEEDBACK ==================== */
  async function loadAndRenderFeedback() {
    try {
      var res = await window.ArivuApi.getFeedback();
      appState.feedback = (res.entries || []).map(function (e) {
        return {
          id: e.id,
          lessonKey: e.lesson_key,
          rating: e.rating,
          comments: e.comments,
          createdAt: e.created_at
        };
      });
    } catch {
      // Keep current list on error
    }
    renderFeedback();
  }

  function renderFeedback() {
    var select = document.getElementById("feedback-lesson");
    if (select) {
      var currentVal = select.value || "general";
      select.innerHTML = "";

      var genOpt = document.createElement("option");
      genOpt.value = "general";
      genOpt.textContent = t("feedback.generalOption");
      select.appendChild(genOpt);

      var trLessons = t("lessons");
      for (var i = 0; i < trLessons.length; i += 1) {
        var opt = document.createElement("option");
        opt.value = "lesson_" + (i + 1);
        opt.textContent = t("common.lessonLabel", { num: i + 1 }) + ": " + trLessons[i].title;
        select.appendChild(opt);
      }
      select.value = currentVal;
    }

    var container = document.getElementById("feedback-list-container");
    if (!container) return;
    container.innerHTML = "";

    if (!appState.feedback.length) {
      var empty = document.createElement("p");
      empty.className = "helper-text";
      empty.textContent = t("feedback.emptyHistory");
      container.appendChild(empty);
      return;
    }

    var trLessonsList = t("lessons");
    var ratingMap = t("feedback.ratingMap");

    for (var j = 0; j < appState.feedback.length; j += 1) {
      var item = appState.feedback[j];
      var card = document.createElement("div");
      card.className = "feedback-entry";

      var meta = document.createElement("div");
      meta.className = "feedback-entry-meta";

      var topicSpan = document.createElement("span");
      if (item.lessonKey.indexOf("lesson_") === 0) {
        var num = Number(item.lessonKey.replace("lesson_", ""));
        var lTitle = trLessonsList[num - 1] ? trLessonsList[num - 1].title : "";
        topicSpan.textContent = t("common.lessonLabel", { num: num }) + (lTitle ? ": " + lTitle : "");
      } else {
        topicSpan.textContent = t("feedback.generalOption");
      }

      var rateBadge = document.createElement("span");
      rateBadge.className = "badge badge-teal";
      rateBadge.textContent = ratingMap[item.rating] || item.rating;

      meta.appendChild(topicSpan);
      meta.appendChild(rateBadge);
      card.appendChild(meta);

      if (item.comments) {
        var commentP = document.createElement("p");
        commentP.style.marginBottom = "4px";
        commentP.textContent = item.comments;
        card.appendChild(commentP);
      }

      if (item.createdAt) {
        var dateP = document.createElement("p");
        dateP.className = "helper-text";
        dateP.style.marginBottom = "0";
        dateP.textContent = new Date(item.createdAt).toLocaleString();
        card.appendChild(dateP);
      }

      container.appendChild(card);
    }
  }

  /* ==================== HELP PAGE ==================== */
  function renderHelp() {
    var grid = document.getElementById("help-grid");
    if (!grid) return;
    grid.innerHTML = "";

    var items = t("help.items");
    if (!Array.isArray(items)) return;

    for (var i = 0; i < items.length; i += 1) {
      var item = items[i];
      var card = document.createElement("article");
      card.className = "card help-card";

      var icon = document.createElement("div");
      icon.className = "help-icon";
      icon.setAttribute("aria-hidden", "true");
      icon.textContent = item.icon;

      var textWrap = document.createElement("div");
      var title = document.createElement("h2");
      title.className = "card-title";
      title.textContent = item.title;
      var body = document.createElement("p");
      body.style.marginBottom = "0";
      body.textContent = item.body;

      textWrap.appendChild(title);
      textWrap.appendChild(body);
      card.appendChild(icon);
      card.appendChild(textWrap);
      grid.appendChild(card);
    }
  }

  /* ==================== EVENT BINDINGS ==================== */
  function bindEvents() {
    window.ArivuAdmin.bindAdminEvents();

    // Language switcher
    var langSelect = document.getElementById("language-select");
    langSelect.addEventListener("change", function () {
      window.ArivuSpeech.stop();
      appState.language = window.ArivuI18nService.setLanguage(langSelect.value);
      window.ArivuStorage.saveState(appState);
      window.ArivuI18nService.applyStaticTranslations();
      updateHeaderNavVisibility();
      renderActiveView();
      if (appState.user.signedIn) {
        window.ArivuApi.saveLanguagePreference(appState.language).catch(function () {});
      }
    });

    // Accessibility buttons
    document.getElementById("btn-text-decrease").addEventListener("click", function () {
      var idx = FONT_SCALES.indexOf(appState.a11y.fontScale);
      if (idx === -1) idx = 1;
      if (idx > 0) {
        appState.a11y.fontScale = FONT_SCALES[idx - 1];
        window.ArivuStorage.saveState(appState);
        applyA11ySettings();
        announce(t("a11y.textSizeAnnounce", { pct: Math.round(appState.a11y.fontScale * 100) }));
      }
    });

    document.getElementById("btn-text-increase").addEventListener("click", function () {
      var idx = FONT_SCALES.indexOf(appState.a11y.fontScale);
      if (idx === -1) idx = 1;
      if (idx < FONT_SCALES.length - 1) {
        appState.a11y.fontScale = FONT_SCALES[idx + 1];
        window.ArivuStorage.saveState(appState);
        applyA11ySettings();
        announce(t("a11y.textSizeAnnounce", { pct: Math.round(appState.a11y.fontScale * 100) }));
      }
    });

    document.getElementById("btn-contrast-toggle").addEventListener("click", function () {
      appState.a11y.highContrast = !appState.a11y.highContrast;
      window.ArivuStorage.saveState(appState);
      applyA11ySettings();
      announce(t(appState.a11y.highContrast ? "a11y.contrastOn" : "a11y.contrastOff"));
    });

    document.getElementById("btn-motion-toggle").addEventListener("click", function () {
      appState.a11y.reduceMotion = !appState.a11y.reduceMotion;
      window.ArivuStorage.saveState(appState);
      applyA11ySettings();
      announce(t(appState.a11y.reduceMotion ? "a11y.motionOff" : "a11y.motionOn"));
    });

    document.getElementById("brand-home-btn").addEventListener("click", function () {
      if (!appState.user.signedIn) {
        navigateTo("login");
      } else {
        navigateTo(appState.user.role === "admin" ? "admin" : "dashboard");
      }
    });

    // Global [data-nav] delegation
    document.addEventListener("click", function (ev) {
      var tabBtn = ev.target.closest("[data-auth-tab]");
      if (tabBtn) {
        switchAuthTab(tabBtn.getAttribute("data-auth-tab"));
        return;
      }
      var switchBtn = ev.target.closest("[data-switch-tab]");
      if (switchBtn) {
        switchAuthTab(switchBtn.getAttribute("data-switch-tab"));
        return;
      }

      var btn = ev.target.closest("[data-nav]");
      if (!btn) return;
      var targetView = btn.getAttribute("data-nav");
      if (targetView === "quiz") startNewQuizRound();
      else if (targetView === "scam") startScamActivity();
      navigateTo(targetView);
    });

    // Logout
    document.getElementById("btn-logout").addEventListener("click", async function () {
      await window.ArivuApi.logout();
      appState.user = { id: null, name: "", email: "", role: "user", signedIn: false };
      window.ArivuStorage.resetLearningProgress(appState);
      completedStepsInSession = {};
      showGlobalBanner("", "");
      navigateTo("login");
    });

    // Learner Login Form
    document.getElementById("form-user-login").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      showAuthError("user-login-error", "");
      var email = document.getElementById("user-login-email").value.trim();
      var password = document.getElementById("user-login-password").value;
      var submitBtn = document.getElementById("btn-user-login-submit");

      if (!email || !password) {
        showAuthError("user-login-error", t("auth.errEmailPassword"));
        return;
      }

      submitBtn.disabled = true;
      try {
        var res = await window.ArivuApi.loginUser({ email: email, password: password });
        document.getElementById("user-login-password").value = "";
        appState.user = Object.assign({}, res.user, { signedIn: true });
        applyProgressFromServer(res.progress);
        showGlobalBanner("", "");
        navigateTo("dashboard");
      } catch (err) {
        showAuthError("user-login-error", err.message);
      } finally {
        submitBtn.disabled = false;
      }
    });

    // Learner Registration Form
    document.getElementById("form-user-register").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      showAuthError("user-register-error", "");
      var name = document.getElementById("register-name").value.trim();
      var email = document.getElementById("register-email").value.trim();
      var password = document.getElementById("register-password").value;
      var confirm = document.getElementById("register-confirm").value;
      var submitBtn = document.getElementById("btn-user-register-submit");

      if (name.length < 2) {
        showAuthError("user-register-error", t("auth.errNameRequired"));
        return;
      }
      if (!email || email.indexOf("@") === -1) {
        showAuthError("user-register-error", t("auth.errEmailRequired"));
        return;
      }
      if (password.length < 6) {
        showAuthError("user-register-error", t("auth.errPasswordLength"));
        return;
      }
      if (password !== confirm) {
        showAuthError("user-register-error", t("auth.errPasswordMismatch"));
        return;
      }

      submitBtn.disabled = true;
      try {
        var res = await window.ArivuApi.register({
          name: name,
          email: email,
          password: password,
          language: appState.language
        });
        document.getElementById("register-password").value = "";
        document.getElementById("register-confirm").value = "";
        appState.user = Object.assign({}, res.user, { signedIn: true });
        applyProgressFromServer(res.progress);
        showGlobalBanner("", "");
        navigateTo("dashboard");
      } catch (err) {
        showAuthError("user-register-error", err.message);
      } finally {
        submitBtn.disabled = false;
      }
    });

    // Admin Login Form
    document.getElementById("form-admin-login").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      showAuthError("admin-login-error", "");
      var email = document.getElementById("admin-login-email").value.trim();
      var password = document.getElementById("admin-login-password").value;
      var submitBtn = document.getElementById("btn-admin-login-submit");

      if (!email || !password) {
        showAuthError("admin-login-error", t("auth.errEmailPassword"));
        return;
      }

      submitBtn.disabled = true;
      try {
        var res = await window.ArivuApi.loginAdmin({ email: email, password: password });
        document.getElementById("admin-login-password").value = "";
        appState.user = Object.assign({}, res.user, { signedIn: true });
        showGlobalBanner("", "");
        navigateTo("admin");
      } catch (err) {
        showAuthError("admin-login-error", err.message);
      } finally {
        submitBtn.disabled = false;
      }
    });

    // Dashboard controls
    document.getElementById("btn-dismiss-hint").addEventListener("click", function () {
      appState.hintDismissed = true;
      window.ArivuStorage.saveState(appState);
      document.getElementById("first-visit-hint").classList.add("hidden");
    });

    document.getElementById("btn-start-continue-learning").addEventListener("click", function () {
      var target = getNextLessonTarget();
      openLesson(target.lessonId, target.stepIndex);
    });

    document.getElementById("btn-dashboard-help").addEventListener("click", function () {
      navigateTo("help");
    });

    document.getElementById("btn-reset-progress-open").addEventListener("click", function () {
      document.getElementById("reset-confirm-box").classList.remove("hidden");
    });

    document.getElementById("btn-reset-confirm-no").addEventListener("click", function () {
      document.getElementById("reset-confirm-box").classList.add("hidden");
    });

    document.getElementById("btn-reset-confirm-yes").addEventListener("click", async function () {
      try {
        var updated = await window.ArivuApi.resetProgress();
        applyProgressFromServer(updated);
        completedStepsInSession = {};
        document.getElementById("reset-confirm-box").classList.add("hidden");
        renderDashboard();
        showGlobalBanner(t("dashboard.resetDoneMsg"), "success");
        announce(t("dashboard.resetDoneMsg"));
      } catch (err) {
        showGlobalBanner(err.message, "error");
      }
    });

    // Lesson Controls
    document.getElementById("btn-lesson-back-home").addEventListener("click", function () {
      navigateTo("dashboard");
    });

    document.getElementById("btn-lesson-restart").addEventListener("click", function () {
      openLesson(currentLessonId, 0);
    });

    document.getElementById("btn-reading-mode").addEventListener("click", function () {
      var isOn = document.documentElement.getAttribute("data-reading-mode") === "on";
      setReadingMode(!isOn);
    });

    document.getElementById("btn-demo-show").addEventListener("click", function () {
      window.ArivuPhoneSim.startShowMe(false);
    });

    document.getElementById("btn-demo-replay").addEventListener("click", function () {
      window.ArivuPhoneSim.startShowMe(true);
    });

    document.getElementById("btn-demo-pause").addEventListener("click", function () {
      window.ArivuPhoneSim.pauseDemo();
    });

    document.getElementById("btn-demo-stop").addEventListener("click", function () {
      window.ArivuPhoneSim.stopDemo();
    });

    document.getElementById("btn-try-it-focus").addEventListener("click", function () {
      window.ArivuPhoneSim.focusPracticeTarget();
    });

    // Speech Guidance Controls
    window.ArivuSpeech.setStatusCallback(updateSpeechControlsUI);

    function speakCurrentStep() {
      var trLesson = t("lessons")[currentLessonId - 1];
      var trStep = trLesson.steps[currentStepIndex];
      var speechText = trStep.heading + ". " + trStep.body + " " + trStep.tryItPrompt;
      window.ArivuSpeech.speak(speechText, appState.language);
    }

    document.getElementById("btn-read-aloud").addEventListener("click", speakCurrentStep);
    document.getElementById("btn-repeat-instruction").addEventListener("click", speakCurrentStep);

    document.getElementById("btn-speech-pause").addEventListener("click", function () {
      window.ArivuSpeech.pause();
    });

    document.getElementById("btn-speech-resume").addEventListener("click", function () {
      window.ArivuSpeech.resume();
    });

    document.getElementById("btn-speech-stop").addEventListener("click", function () {
      window.ArivuSpeech.stop();
    });

    // Step Navigation
    document.getElementById("btn-lesson-prev").addEventListener("click", function () {
      if (currentStepIndex > 0) {
        window.ArivuSpeech.stop();
        currentStepIndex -= 1;
        syncStepToBackend(currentLessonId, currentStepIndex, null, false);
        document.getElementById("lesson-complete-panel").classList.add("hidden");
        renderLesson();
      }
    });

    document.getElementById("btn-lesson-next").addEventListener("click", function () {
      var totalSteps = window.ArivuData.LESSONS[currentLessonId - 1].steps.length;
      if (currentStepIndex < totalSteps - 1) {
        window.ArivuSpeech.stop();
        currentStepIndex += 1;
        syncStepToBackend(currentLessonId, currentStepIndex, null, false);
        renderLesson();
      }
    });

    document.getElementById("btn-lesson-finish").addEventListener("click", finishCurrentLesson);

    document.getElementById("btn-complete-prev-lesson").addEventListener("click", function () {
      if (currentLessonId > 1) openLesson(currentLessonId - 1, 0);
    });

    document.getElementById("btn-complete-next-lesson").addEventListener("click", function () {
      if (currentLessonId < 6) openLesson(currentLessonId + 1, 0);
    });

    document.getElementById("btn-complete-repeat-lesson").addEventListener("click", function () {
      openLesson(currentLessonId, 0);
    });

    document.getElementById("btn-complete-dashboard").addEventListener("click", function () {
      navigateTo("dashboard");
    });

    // Quiz Navigation
    document.getElementById("btn-quiz-next").addEventListener("click", async function () {
      if (quizState.currentPos < 2) {
        quizState.currentPos += 1;
        quizState.answered = false;
        quizState.selectedIndex = null;
        renderQuiz();
      } else {
        quizState.finished = true;
        try {
          var updated = await window.ArivuApi.saveQuizScore(quizState.score, 3);
          applyProgressFromServer(updated);
        } catch {
          // Non-fatal UI fallback
        }
        renderQuiz();
      }
    });

    document.getElementById("btn-quiz-retry").addEventListener("click", function () {
      quizState.round += 1;
      startNewQuizRound();
    });

    // Spot the Scam Navigation
    document.getElementById("btn-scam-safe").addEventListener("click", function () {
      handleScamChoice("safe");
    });
    document.getElementById("btn-scam-suspicious-choice").addEventListener("click", function () {
      handleScamChoice("suspicious");
    });
    document.getElementById("btn-scam-scam").addEventListener("click", function () {
      handleScamChoice("scam");
    });

    document.getElementById("btn-scam-next").addEventListener("click", function () {
      var total = window.ArivuData.getScamExamples().length;
      if (scamState.currentPos < total - 1) {
        scamState.currentPos += 1;
        scamState.answered = false;
        scamState.chosenCategory = null;
        renderScam();
      } else {
        scamState.finished = true;
        renderScam();
      }
    });

    document.getElementById("btn-scam-retry").addEventListener("click", startScamActivity);

    // Feedback Form
    document.getElementById("feedback-form").addEventListener("submit", async function (ev) {
      ev.preventDefault();
      var ratingInput = document.querySelector('input[name="feedback-rating"]:checked');
      var ratingErr = document.getElementById("feedback-rating-error");
      var statusMsg = document.getElementById("feedback-status-msg");

      ratingErr.classList.add("hidden");
      statusMsg.classList.add("hidden");

      if (!ratingInput) {
        ratingErr.textContent = t("feedback.errNoRating");
        ratingErr.classList.remove("hidden");
        return;
      }

      var lessonKey = document.getElementById("feedback-lesson").value || "general";
      var comments = document.getElementById("feedback-comments").value.trim();

      try {
        await window.ArivuApi.submitFeedback({
          lessonKey: lessonKey,
          rating: ratingInput.value,
          comments: comments
        });
        document.getElementById("feedback-form").reset();
        statusMsg.className = "alert-banner alert-success";
        statusMsg.textContent = t("feedback.successSaved");
        statusMsg.classList.remove("hidden");
        await loadAndRenderFeedback();
        announce(t("feedback.successSaved"));
      } catch (err) {
        statusMsg.className = "alert-banner alert-error";
        statusMsg.textContent = err.message;
        statusMsg.classList.remove("hidden");
      }
    });
  }

  async function init() {
    var loaded = window.ArivuStorage.loadState();
    appState = loaded.state;

    window.ArivuI18nService.setLanguage(appState.language);
    var langSelect = document.getElementById("language-select");
    if (langSelect) langSelect.value = appState.language;

    applyA11ySettings();
    window.ArivuI18nService.applyStaticTranslations();
    bindEvents();

    if (loaded.hadCorruption) {
      showGlobalBanner(t("storage.corruptRecovered"), "info");
    }

    try {
      var session = await window.ArivuApi.getSession();
      if (session.authenticated && session.user) {
        appState.user = Object.assign({}, session.user, { signedIn: true });
        if (session.user.preferredLanguage) {
          appState.language = window.ArivuI18nService.setLanguage(session.user.preferredLanguage);
          if (langSelect) langSelect.value = appState.language;
          window.ArivuI18nService.applyStaticTranslations();
        }
        if (session.progress) {
          applyProgressFromServer(session.progress);
        }
        navigateTo(session.user.role === "admin" ? "admin" : "dashboard");
        return;
      }
    } catch {
      // Unauthenticated fallback to login view
    }

    navigateTo("login");
  }

  document.addEventListener("DOMContentLoaded", init);
})();
