(function () {
  var demoTimer = null;
  var callTickTimer = null;
  var demoState = "idle"; // idle | playing | paused
  var currentStepMeta = null;
  var currentTranslatedStep = null;
  var onPracticeComplete = null;

  var HOME_HOTSPOTS = [
    { id: "hs-search", key: "search", top: "30%", left: "9%", width: "82%", height: "7.5%" },
    { id: "hs-phone", key: "phone", top: "41%", left: "9%", width: "16%", height: "9.5%" },
    { id: "hs-whatsapp", key: "whatsapp", top: "41%", left: "31%", width: "16%", height: "9.5%" },
    { id: "hs-phonepe", key: "phonepe", top: "41%", left: "54%", width: "16%", height: "9.5%" },
    { id: "hs-chrome", key: "chrome", top: "41%", left: "77%", width: "16%", height: "9.5%" },
    { id: "hs-messages", key: "messages", top: "53%", left: "9%", width: "16%", height: "9.5%" },
    { id: "hs-photos", key: "photos", top: "53%", left: "31%", width: "16%", height: "9.5%" },
    { id: "hs-settings", key: "settings", top: "53%", left: "54%", width: "16%", height: "9.5%" },
    { id: "hs-findask", key: "findAsk", top: "77%", left: "35%", width: "30%", height: "5.5%" }
  ];

  var SAMPLE_CONTACTS = [
    { id: "sim-contact-akka", name: "Abhi Akka", phone: "98450 22314", relation: "Family" },
    { id: "sim-contact-nagaraj", name: "A C B Nagaraj", phone: "94481 31029", relation: "Friend" },
    { id: "sim-contact-riya", name: "Riya Sharma", phone: "99001 44512", relation: "Daughter" },
    { id: "sim-contact-doctor", name: "Dr. Rao Clinic", phone: "080 2661 4400", relation: "Doctor" }
  ];

  function t(key, vars) {
    return window.ArivuI18nService.t(key, vars);
  }

  function clearTimers() {
    if (demoTimer !== null) {
      window.clearTimeout(demoTimer);
      demoTimer = null;
    }
    if (callTickTimer !== null) {
      window.clearInterval(callTickTimer);
      callTickTimer = null;
    }
  }

  function updateDemoButtons() {
    var pauseBtn = document.getElementById("btn-demo-pause");
    var stopBtn = document.getElementById("btn-demo-stop");
    if (!pauseBtn || !stopBtn) return;
    pauseBtn.disabled = demoState !== "playing";
    stopBtn.disabled = demoState === "idle";
  }

  function setCaption(text) {
    var cap = document.getElementById("demo-caption-text");
    if (cap) cap.textContent = text;
  }

  function clearHighlights() {
    var screen = document.getElementById("phone-screen-content");
    if (!screen) return;
    var active = screen.querySelectorAll(".sim-hotspot-active, .phone-highlight-target");
    for (var i = 0; i < active.length; i += 1) {
      active[i].classList.remove("sim-hotspot-active");
      active[i].classList.remove("phone-highlight-target");
    }
    var tags = screen.querySelectorAll(".sim-finger, .sim-arrow-pill, .phone-pointer-tag");
    for (var j = 0; j < tags.length; j += 1) {
      tags[j].remove();
    }
  }

  function highlightTarget(targetId) {
    clearHighlights();
    if (!targetId) return;
    var el = document.getElementById(targetId);
    if (!el) return;

    if (el.classList.contains("sim-hotspot")) {
      el.classList.add("sim-hotspot-active");
    } else {
      el.classList.add("phone-highlight-target");
    }

    var pill = document.createElement("span");
    pill.className = "sim-arrow-pill";
    pill.setAttribute("aria-hidden", "true");
    pill.textContent = "↓ " + (t("sim.tapHere") || "Tap Here");
    el.appendChild(pill);

    var finger = document.createElement("span");
    finger.className = "sim-finger";
    finger.setAttribute("aria-hidden", "true");
    finger.textContent = "👆";
    el.appendChild(finger);
  }

  function startShowMe(isReplay) {
    if (!currentStepMeta || !currentTranslatedStep) return;
    if (demoTimer !== null) {
      window.clearTimeout(demoTimer);
      demoTimer = null;
    }
    demoState = "playing";
    updateDemoButtons();

    setCaption(currentTranslatedStep.demoCaption);
    highlightTarget(currentStepMeta.targetId);

    var motionOff = document.documentElement.getAttribute("data-motion") === "off";
    if (!motionOff) {
      demoTimer = window.setTimeout(function () {
        if (demoState === "playing") {
          demoState = "idle";
          updateDemoButtons();
        }
      }, isReplay ? 8000 : 7000);
    }
  }

  function pauseDemo() {
    if (demoState !== "playing") return;
    if (demoTimer !== null) {
      window.clearTimeout(demoTimer);
      demoTimer = null;
    }
    demoState = "paused";
    updateDemoButtons();
    setCaption(t("demo.pausedMsg"));
  }

  function stopDemo() {
    clearTimers();
    demoState = "idle";
    clearHighlights();
    updateDemoButtons();
    setCaption(t("demo.stoppedMsg"));
  }

  function triggerSuccess(feedbackEl, customMsg) {
    var msg = customMsg || (currentTranslatedStep && currentTranslatedStep.tryItSuccess) || "Great job!";
    if (feedbackEl) {
      feedbackEl.className = "alert-banner alert-success";
      feedbackEl.textContent = "✔ " + msg;
      feedbackEl.classList.remove("hidden");
    }
    if (typeof onPracticeComplete === "function") {
      onPracticeComplete(msg);
    }
  }

  function triggerInfo(feedbackEl, msg) {
    if (feedbackEl) {
      feedbackEl.className = "alert-banner alert-info";
      feedbackEl.textContent = "ℹ " + msg;
      feedbackEl.classList.remove("hidden");
    }
  }

  function triggerWarning(feedbackEl, msg) {
    if (feedbackEl) {
      feedbackEl.className = "alert-banner alert-error";
      feedbackEl.textContent = "⚠ " + msg;
      feedbackEl.classList.remove("hidden");
    }
  }

  function createEl(tag, className, text) {
    var el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined && text !== null) el.textContent = text;
    return el;
  }

  function createStageWithImage(src, altText) {
    var stage = createEl("div", "sim-stage");
    var img = document.createElement("img");
    img.src = src;
    img.alt = altText;
    img.className = "sim-bg-img";
    stage.appendChild(img);
    return stage;
  }

  function createHotspot(cfg, onClick, isHighlighted) {
    var btn = document.createElement("button");
    btn.type = "button";
    btn.id = cfg.id;
    btn.className = "sim-hotspot" + (isHighlighted ? "" : " sim-hotspot-idle-ring");
    btn.style.top = cfg.top;
    btn.style.left = cfg.left;
    btn.style.width = cfg.width;
    btn.style.height = cfg.height;
    btn.setAttribute("aria-label", cfg.label || cfg.key || cfg.id);
    btn.addEventListener("click", onClick);
    return btn;
  }

  /* ==================== LESSON 1: KNOW YOUR SMARTPHONE ==================== */
  function renderLesson1(screen, feedbackEl, scene, targetId) {
    var apps = t("sim.apps");
    var stage = createStageWithImage("assets/screenshots/home-screen.jpg", "Smartphone Home Screen");
    var callout = createEl("div", "sim-overlay-card");
    var infoTitle = createEl("strong", "", t("sim.l1TapHint"));
    var infoBody = createEl("span", "", "");
    callout.appendChild(infoTitle);
    callout.appendChild(infoBody);

    var exploredKeys = {};

    function openAppDemo(appKey) {
      var meta = apps[appKey] || apps.phone;
      exploredKeys[appKey] = true;
      setCaption(meta.desc);

      var modal = createEl("div", "sim-overlay-fullscreen");
      var topBadge = createEl("div", "badge badge-teal", meta.title);
      var descP = createEl("p", "", meta.desc);
      descP.style.fontWeight = "600";
      var previewBox = createEl("div", "phone-box", meta.preview);
      previewBox.style.backgroundColor = "#D1FAE5";

      var speakBtn = createEl("button", "btn btn-secondary btn-compact", "🔊 " + t("speech.repeatInstruction"));
      speakBtn.type = "button";
      speakBtn.addEventListener("click", function () {
        window.ArivuSpeech.speak(meta.title + ". " + meta.desc, window.ArivuI18nService.getLanguage());
      });

      var backBtn = createEl("button", "btn btn-primary", "◀ " + t("sim.backHome"));
      backBtn.type = "button";
      backBtn.addEventListener("click", function () {
        modal.remove();
        infoTitle.textContent = meta.title;
        infoBody.textContent = meta.desc;
      });

      modal.appendChild(topBadge);
      modal.appendChild(descP);
      modal.appendChild(previewBox);
      modal.appendChild(speakBtn);
      modal.appendChild(backBtn);
      stage.appendChild(modal);

      var count = Object.keys(exploredKeys).length;
      if (scene === "l1-home-explore") {
        if (count >= 2) {
          triggerSuccess(feedbackEl);
        } else {
          triggerInfo(feedbackEl, t("sim.l1ExploreMore", { count: count }));
        }
      } else if (
        (scene === "l1-home-phone" && appKey === "phone") ||
        (scene === "l1-home-msg-photos" && (appKey === "messages" || appKey === "photos")) ||
        (scene === "l1-home-chrome-phonepe" && (appKey === "chrome" || appKey === "phonepe")) ||
        (scene === "l1-home-search-settings" && (appKey === "search" || appKey === "settings" || appKey === "findAsk"))
      ) {
        triggerSuccess(feedbackEl, meta.title + ": " + meta.desc);
      }
    }

    HOME_HOTSPOTS.forEach(function (spot) {
      var label = apps[spot.key] ? apps[spot.key].title : spot.key;
      var hs = createHotspot(
        { id: spot.id, label: label, top: spot.top, left: spot.left, width: spot.width, height: spot.height },
        function () {
          openAppDemo(spot.key);
        },
        spot.id === targetId
      );
      stage.appendChild(hs);
    });

    screen.appendChild(stage);
    screen.appendChild(callout);
  }

  /* ==================== LESSON 2: MAKE A PHONE CALL ==================== */
  function renderLesson2(screen, feedbackEl, scene) {
    var dialData = t("sim.dialer");

    if (scene === "l2-dialer-intro") {
      var stage = createStageWithImage("assets/screenshots/phone-dialer.jpg", "Phone dialer screen");
      var padSpot = createHotspot(
        { id: "dialer-intro-pad", label: dialData.dialPadLabel, top: "44%", left: "12%", width: "76%", height: "35%" },
        function () {
          triggerSuccess(feedbackEl);
        },
        true
      );
      var callSpot = createHotspot(
        { id: "dialer-intro-call", label: dialData.greenCallLabel, top: "79%", left: "40%", width: "20%", height: "10%" },
        function () {
          triggerSuccess(feedbackEl, dialData.greenCallExplain);
        },
        false
      );
      stage.appendChild(padSpot);
      stage.appendChild(callSpot);

      var note = createEl("div", "sim-overlay-card", dialData.recentCallsNote);
      screen.appendChild(stage);
      screen.appendChild(note);
      return;
    }

    if (scene === "l2-dialer-input" || scene === "l2-dial-connect") {
      var container = createEl("div", "sim-overlay-fullscreen");
      container.style.position = "relative";
      container.style.flex = "1";

      var badge = createEl("div", "sim-practice-banner", t("sim.practiceOnlyBanner"));
      var dialValue = scene === "l2-dial-connect" ? "98450 12345" : "";
      var display = createEl("div", "sim-dial-display", dialValue || dialData.enterNumberPlaceholder);

      var keypad = createEl("div", "sim-keypad");
      var keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "*", "0", "#"];
      keys.forEach(function (digit) {
        var btn = createEl("button", "sim-key-btn", digit);
        btn.type = "button";
        btn.id = "sim-dial-key-" + (digit === "*" ? "star" : digit === "#" ? "hash" : digit);
        btn.addEventListener("click", function () {
          if (dialValue.replace(/\s/g, "").length < 12) {
            dialValue += digit;
            display.textContent = dialValue;
            if (scene === "l2-dialer-input" && dialValue.length >= 4) {
              triggerSuccess(feedbackEl);
            }
          }
        });
        keypad.appendChild(btn);
      });

      var actionRow = createEl("div", "phone-grid-icons");
      var sampleBtn = createEl("button", "phone-btn", dialData.fillSampleBtn);
      sampleBtn.type = "button";
      sampleBtn.addEventListener("click", function () {
        dialValue = "98450 12345";
        display.textContent = dialValue;
        if (scene === "l2-dialer-input") triggerSuccess(feedbackEl);
      });

      var backBtn = createEl("button", "phone-btn", "⌫ " + dialData.deleteBtn);
      backBtn.type = "button";
      backBtn.addEventListener("click", function () {
        dialValue = dialValue.slice(0, -1);
        display.textContent = dialValue || dialData.enterNumberPlaceholder;
      });
      actionRow.appendChild(sampleBtn);
      actionRow.appendChild(backBtn);

      var callGoBtn = createEl("button", "phone-btn phone-btn-wide phone-btn-green", "📞 " + dialData.callBtn);
      callGoBtn.type = "button";
      callGoBtn.id = "sim-call-go";
      callGoBtn.addEventListener("click", function () {
        if (!dialValue.trim()) {
          dialValue = "98450 12345";
          display.textContent = dialValue;
        }
        showActiveCallScreen(screen, feedbackEl, dialValue, dialData);
      });

      container.appendChild(badge);
      container.appendChild(display);
      container.appendChild(keypad);
      container.appendChild(actionRow);
      container.appendChild(callGoBtn);
      screen.appendChild(container);
      return;
    }

    // Steps 4 & 5: Saved Contacts screenshot + interactive search/call + New contact preview
    var contactStage = createStageWithImage("assets/screenshots/contacts-list.jpg", "Saved Contacts List");
    var cSpot = createHotspot(
      { id: "sim-contact-akka", label: "Abhi Akka", top: "68%", left: "6%", width: "78%", height: "8.5%" },
      function () {
        showActiveCallScreen(screen, feedbackEl, "Abhi Akka (98450 22314)", dialData);
      },
      scene === "l2-contacts-browse"
    );
    var addSpot = createHotspot(
      { id: "sim-new-contact-spot", label: dialData.newContactBtn, top: "76%", left: "77%", width: "17%", height: "9%" },
      function () {
        var ncModal = createEl("div", "sim-overlay-fullscreen");
        var ncImg = document.createElement("img");
        ncImg.src = "assets/screenshots/new-contact.jpg";
        ncImg.alt = "New contact example screen";
        ncImg.style.width = "100%";
        ncImg.style.borderRadius = "10px";
        var closeBtn = createEl("button", "btn btn-primary", "◀ " + dialData.backToContactsBtn);
        closeBtn.type = "button";
        closeBtn.addEventListener("click", function () {
          ncModal.remove();
        });
        ncModal.appendChild(createEl("strong", "", dialData.newContactExplain));
        ncModal.appendChild(ncImg);
        ncModal.appendChild(closeBtn);
        contactStage.appendChild(ncModal);
      },
      false
    );
    contactStage.appendChild(cSpot);
    contactStage.appendChild(addSpot);

    var footerOverlay = createEl("div", "sim-overlay-card");
    var openSearchBtn = createEl("button", "btn btn-primary btn-compact", "🔍 " + dialData.openContactsSimBtn);
    openSearchBtn.type = "button";
    openSearchBtn.id = "sim-practice-call-contact";
    openSearchBtn.addEventListener("click", function () {
      openInteractiveContactsDirectory(screen, feedbackEl, dialData);
    });
    footerOverlay.appendChild(createEl("span", "", dialData.contactsHint));
    footerOverlay.appendChild(openSearchBtn);

    screen.appendChild(contactStage);
    screen.appendChild(footerOverlay);
  }

  function showActiveCallScreen(screen, feedbackEl, targetLabel, dialData) {
    if (callTickTimer !== null) window.clearInterval(callTickTimer);
    var oldModal = screen.querySelector(".sim-call-active-modal");
    if (oldModal) oldModal.remove();

    var modal = createEl("div", "sim-overlay-fullscreen sim-call-active-modal");
    modal.style.backgroundColor = "#064E3B";
    modal.style.color = "#FFFFFF";
    modal.style.justifyContent = "space-between";
    modal.style.textAlign = "center";

    var topInfo = createEl("div", "");
    topInfo.appendChild(createEl("div", "badge badge-success", dialData.practiceCallBadge));
    var nameH = createEl("h3", "", targetLabel);
    nameH.style.color = "#FFFFFF";
    nameH.style.marginTop = "14px";
    var timerP = createEl("p", "", dialData.callingStatus + " 00:00");
    timerP.style.fontWeight = "700";
    topInfo.appendChild(nameH);
    topInfo.appendChild(timerP);

    var secs = 0;
    callTickTimer = window.setInterval(function () {
      secs += 1;
      var s = secs < 10 ? "0" + secs : String(secs);
      timerP.textContent = dialData.connectedStatus + " 00:" + s;
    }, 1000);

    var endBtn = createEl("button", "phone-btn phone-btn-wide phone-btn-red", "📵 " + dialData.endCallBtn);
    endBtn.type = "button";
    endBtn.id = "sim-active-end-call";
    endBtn.style.minHeight = "64px";
    endBtn.addEventListener("click", function () {
      if (callTickTimer !== null) {
        window.clearInterval(callTickTimer);
        callTickTimer = null;
      }
      modal.remove();
      triggerSuccess(feedbackEl, dialData.callEndedSuccess);
    });

    modal.appendChild(topInfo);
    modal.appendChild(createEl("div", "", "🔊   |   🎙   |   ⏸"));
    modal.appendChild(endBtn);
    screen.appendChild(modal);
  }

  function openInteractiveContactsDirectory(screen, feedbackEl, dialData) {
    var modal = createEl("div", "sim-overlay-fullscreen");
    modal.appendChild(createEl("div", "sim-practice-banner", t("sim.practiceOnlyBanner")));

    var searchInput = document.createElement("input");
    searchInput.type = "search";
    searchInput.placeholder = dialData.searchContactsPlaceholder;
    searchInput.className = "text-input";
    searchInput.style.minHeight = "44px";

    var listWrap = createEl("div", "");
    listWrap.style.display = "flex";
    listWrap.style.flexDirection = "column";
    listWrap.style.gap = "8px";

    function renderRows(q) {
      listWrap.innerHTML = "";
      var term = (q || "").trim().toLowerCase();
      SAMPLE_CONTACTS.filter(function (c) {
        return !term || c.name.toLowerCase().includes(term) || c.relation.toLowerCase().includes(term);
      }).forEach(function (contact) {
        var row = createEl("button", "phone-btn phone-btn-wide", "📞 " + contact.name + " (" + contact.relation + ") — " + contact.phone);
        row.type = "button";
        row.addEventListener("click", function () {
          modal.remove();
          showActiveCallScreen(screen, feedbackEl, contact.name, dialData);
        });
        listWrap.appendChild(row);
      });
    }

    searchInput.addEventListener("input", function () {
      renderRows(searchInput.value);
    });
    renderRows("");

    var closeBtn = createEl("button", "btn btn-outline btn-compact", "◀ " + dialData.backToContactsBtn);
    closeBtn.type = "button";
    closeBtn.addEventListener("click", function () {
      modal.remove();
    });

    modal.appendChild(searchInput);
    modal.appendChild(listWrap);
    modal.appendChild(closeBtn);
    screen.appendChild(modal);
  }

  /* ==================== LESSON 3: SEND A MESSAGE ==================== */
  function renderLesson3(screen, feedbackEl, scene) {
    var msgData = t("sim.messages");

    if (scene === "l3-inbox-start") {
      var stage = createStageWithImage("assets/screenshots/messages-inbox.jpg", "Google Messages inbox");
      var startSpot = createHotspot(
        { id: "msg-start-chat", label: msgData.startChatBtn, top: "82%", left: "52%", width: "42%", height: "9%" },
        function () {
          triggerSuccess(feedbackEl);
        },
        true
      );
      stage.appendChild(startSpot);
      stage.appendChild(createEl("div", "sim-overlay-card", msgData.inboxNote));
      screen.appendChild(stage);
      return;
    }

    if (scene === "l3-select-contact") {
      var picker = createEl("div", "sim-overlay-fullscreen");
      picker.style.position = "relative";
      picker.style.flex = "1";
      picker.appendChild(createEl("div", "sim-chat-header", "💬 " + msgData.newChatHeader));
      picker.appendChild(createEl("p", "", msgData.selectContactPrompt));

      [
        { id: "sim-msg-contact-asha", label: "👩 Asha (Daughter)" },
        { id: "sim-msg-contact-ramesh", label: "👨 Ramesh (Son)" },
        { id: "sim-msg-contact-clinic", label: "🏥 Dr. Rao Clinic" }
      ].forEach(function (c, idx) {
        var btn = createEl("button", "phone-btn phone-btn-wide", c.label);
        btn.type = "button";
        btn.id = c.id;
        btn.addEventListener("click", function () {
          triggerSuccess(feedbackEl, msgData.contactChosenMsg + " " + c.label);
          btn.classList.add("phone-btn-green");
        });
        if (idx === 0) btn.classList.add("phone-btn-green");
        picker.appendChild(btn);
      });
      screen.appendChild(picker);
      return;
    }

    // Steps 3, 4, 5: Realistic Chat Thread with typing, quick chips, Send & delivered ticks
    var chatWrap = createEl("div", "sim-overlay-fullscreen");
    chatWrap.style.position = "relative";
    chatWrap.style.flex = "1";

    chatWrap.appendChild(createEl("div", "sim-practice-banner", t("sim.practiceOnlyBanner")));
    chatWrap.appendChild(createEl("div", "sim-chat-header", "◀  👩 Asha (Daughter)"));

    var thread = createEl("div", "sim-chat-thread");
    thread.appendChild(createEl("div", "sim-bubble sim-bubble-in", msgData.incomingSample));
    if (scene === "l3-send-message") {
      thread.appendChild(createEl("div", "sim-bubble sim-bubble-out", msgData.quickReplies[0] + " (Draft)"));
    }

    var input = document.createElement("input");
    input.type = "text";
    input.id = "sim-msg-input";
    input.placeholder = msgData.typePlaceholder;
    if (scene === "l3-send-message") {
      input.value = msgData.quickReplies[0];
    }

    var chipsRow = createEl("div", "sim-quick-chips");
    (msgData.quickReplies || ["Namaste!", "I am doing well."]).forEach(function (text, idx) {
      var chip = createEl("button", "sim-chip-btn", text);
      chip.type = "button";
      if (idx === 0) chip.id = "sim-msg-chip-good";
      chip.addEventListener("click", function () {
        input.value = text;
        input.focus();
        if (scene === "l3-type-message") {
          triggerSuccess(feedbackEl);
        }
      });
      chipsRow.appendChild(chip);
    });

    input.addEventListener("input", function () {
      if (scene === "l3-type-message" && input.value.trim().length >= 3) {
        triggerSuccess(feedbackEl);
      }
    });

    var compose = createEl("div", "sim-chat-compose");
    var sendBtn = createEl("button", "btn btn-primary btn-compact", "➤");
    sendBtn.type = "button";
    sendBtn.id = scene === "l3-practice-chat" ? "sim-msg-practice-send" : "sim-msg-send-btn";
    sendBtn.setAttribute("aria-label", msgData.sendBtn);

    sendBtn.addEventListener("click", function () {
      var val = input.value.trim();
      if (!val) {
        val = msgData.quickReplies[0];
      }
      var sentBubble = createEl("div", "sim-bubble sim-bubble-out", val + "  ✔✔");
      thread.appendChild(sentBubble);
      input.value = "";
      window.setTimeout(function () {
        if (document.body.contains(thread)) {
          thread.appendChild(createEl("div", "sim-bubble sim-bubble-in", msgData.autoReply));
          thread.scrollTop = thread.scrollHeight;
        }
      }, 450);
      triggerSuccess(feedbackEl, msgData.sentConfirmation);
    });

    compose.appendChild(input);
    compose.appendChild(sendBtn);

    chatWrap.appendChild(thread);
    chatWrap.appendChild(chipsRow);
    chatWrap.appendChild(compose);
    screen.appendChild(chatWrap);
  }

  /* ==================== LESSON 4: USING THE INTERNET (CHROME) ==================== */
  function renderLesson4(screen, feedbackEl, scene) {
    var netData = t("sim.chrome");

    if (scene === "l4-open-chrome") {
      var hsStage = createStageWithImage("assets/screenshots/home-screen.jpg", "Home screen showing Chrome");
      var chromeSpot = createHotspot(
        { id: "hs-chrome", label: "Google Chrome", top: "41%", left: "77%", width: "16%", height: "9.5%" },
        function () {
          var modal = createEl("div", "sim-overlay-fullscreen");
          var chromeImg = document.createElement("img");
          chromeImg.src = "assets/screenshots/chrome-home.jpg";
          chromeImg.alt = "Google Chrome open screen";
          chromeImg.style.width = "100%";
          chromeImg.style.borderRadius = "10px";
          modal.appendChild(createEl("strong", "", netData.chromeOpenedMsg));
          modal.appendChild(chromeImg);
          hsStage.appendChild(modal);
          triggerSuccess(feedbackEl);
        },
        true
      );
      hsStage.appendChild(chromeSpot);
      screen.appendChild(hsStage);
      return;
    }

    if (scene === "l4-chrome-bar") {
      var chStage = createStageWithImage("assets/screenshots/chrome-home.jpg", "Google Chrome Home Page");
      var barSpot = createHotspot(
        { id: "chrome-search-hotspot", label: "Search Google", top: "18%", left: "5%", width: "90%", height: "10%" },
        function () {
          triggerSuccess(feedbackEl);
        },
        true
      );
      chStage.appendChild(barSpot);
      chStage.appendChild(createEl("div", "sim-overlay-card", netData.searchBarExplain));
      screen.appendChild(chStage);
      return;
    }

    // Steps 3, 4, 5: Interactive Chrome Search + Results + Webpage + Back Navigation + Safety
    var browser = createEl("div", "sim-overlay-fullscreen");
    browser.style.position = "relative";
    browser.style.flex = "1";

    var topBar = createEl("div", "sim-chat-header");
    var backBtn = createEl("button", "btn btn-outline btn-compact", "← " + netData.backBtn);
    backBtn.type = "button";
    topBar.appendChild(backBtn);
    topBar.appendChild(createEl("span", "", "Google Chrome"));

    var searchRow = createEl("div", "sim-chat-compose");
    var queryInput = document.createElement("input");
    queryInput.type = "text";
    queryInput.placeholder = netData.searchPlaceholder;
    queryInput.value = scene === "l4-results-back" ? netData.suggestions[0] : "";

    var goBtn = createEl("button", "btn btn-primary btn-compact", netData.searchBtn);
    goBtn.type = "button";
    goBtn.id = scene === "l4-practice-safety" ? "sim-chrome-practice-search" : "sim-chrome-go";

    searchRow.appendChild(queryInput);
    searchRow.appendChild(goBtn);

    var chips = createEl("div", "sim-quick-chips");
    (netData.suggestions || []).forEach(function (q) {
      var c = createEl("button", "sim-chip-btn", q);
      c.type = "button";
      c.addEventListener("click", function () {
        queryInput.value = q;
        showResults(q);
      });
      chips.appendChild(c);
    });

    var contentArea = createEl("div", "");
    contentArea.style.display = "flex";
    contentArea.style.flexDirection = "column";
    contentArea.style.gap = "8px";
    contentArea.style.flex = "1";

    var viewMode = scene === "l4-results-back" ? "results" : "home";

    function showResults(queryText) {
      viewMode = "results";
      contentArea.innerHTML = "";
      contentArea.appendChild(createEl("strong", "", netData.resultsFor + " \"" + queryText + "\""));

      var r1 = createEl("button", "phone-btn phone-btn-wide phone-btn-green", "🔒 " + netData.safeResultTitle + "\n" + netData.safeResultUrl);
      r1.type = "button";
      r1.id = "sim-chrome-result-1";
      r1.style.textAlign = "left";
      r1.addEventListener("click", function () {
        openArticle(queryText);
      });

      var r2 = createEl("button", "phone-btn phone-btn-wide phone-btn-red", "⚠ " + netData.unsafeResultTitle);
      r2.type = "button";
      r2.addEventListener("click", function () {
        triggerWarning(feedbackEl, netData.unsafeWarning);
      });

      contentArea.appendChild(r1);
      contentArea.appendChild(r2);

      if (scene === "l4-search-query") {
        triggerSuccess(feedbackEl);
      }
    }

    function openArticle(queryText) {
      viewMode = "article";
      contentArea.innerHTML = "";
      var card = createEl("div", "phone-box");
      card.style.backgroundColor = "#D1FAE5";
      card.appendChild(createEl("strong", "", "🔒 " + netData.safeArticleTitle));
      card.appendChild(createEl("p", "", netData.safeArticleBody + " (" + queryText + ")"));
      contentArea.appendChild(card);

      var hintBack = createEl("button", "btn btn-primary btn-compact", "← " + netData.tapBackToResults);
      hintBack.type = "button";
      hintBack.addEventListener("click", function () {
        showResults(queryText);
        triggerSuccess(feedbackEl);
      });
      contentArea.appendChild(hintBack);
    }

    backBtn.addEventListener("click", function () {
      if (viewMode === "article") {
        showResults(queryInput.value || netData.suggestions[0]);
        triggerSuccess(feedbackEl);
      } else {
        contentArea.innerHTML = "";
        contentArea.appendChild(createEl("div", "phone-box", netData.backToHomeHint));
      }
    });

    goBtn.addEventListener("click", function () {
      var q = queryInput.value.trim() || netData.suggestions[0];
      queryInput.value = q;
      showResults(q);
      if (scene === "l4-practice-safety") {
        triggerSuccess(feedbackEl);
      }
    });

    browser.appendChild(topBar);
    browser.appendChild(searchRow);
    browser.appendChild(chips);
    browser.appendChild(contentArea);

    if (scene === "l4-results-back") {
      showResults(netData.suggestions[0]);
    } else {
      contentArea.appendChild(createEl("div", "phone-box", netData.safetyTipBox));
    }

    screen.appendChild(browser);
  }

  /* ==================== LESSON 5: UPI PAYMENT SAFETY (PHONEPE) ==================== */
  function renderLesson5(screen, feedbackEl, scene) {
    var upiData = t("sim.upi");

    if (scene === "l5-open-unlock") {
      var stage = createStageWithImage("assets/screenshots/home-screen.jpg", "Home screen showing PhonePe");
      var ppSpot = createHotspot(
        { id: "hs-phonepe", label: "PhonePe", top: "41%", left: "54%", width: "16%", height: "9.5%" },
        function () {
          var unlockStage = createEl("div", "sim-overlay-fullscreen");
          unlockStage.style.padding = "0";
          var uImg = document.createElement("img");
          uImg.src = "assets/screenshots/phonepe-unlock.jpg";
          uImg.alt = "PhonePe unlock screen";
          uImg.className = "sim-bg-img";
          var fpSpot = createHotspot(
            { id: "pp-fp-unlock", label: upiData.tapFingerprint, top: "78%", left: "36%", width: "28%", height: "16%" },
            function () {
              triggerSuccess(feedbackEl, upiData.unlockedMsg);
            },
            true
          );
          unlockStage.appendChild(uImg);
          unlockStage.appendChild(fpSpot);
          unlockStage.appendChild(createEl("div", "sim-overlay-card", upiData.unlockExplain));
          stage.appendChild(unlockStage);
        },
        true
      );
      stage.appendChild(ppSpot);
      screen.appendChild(stage);
      return;
    }

    if (scene === "l5-phonepe-tour") {
      var ppStage = createStageWithImage("assets/screenshots/phonepe-home.jpg", "PhonePe Home Screen");
      var tourBox = createEl("div", "sim-overlay-card");
      tourBox.appendChild(createEl("div", "sim-practice-banner", t("sim.practiceOnlyBanner")));
      var tourExplain = createEl("div", "", upiData.tourPrompt);
      tourBox.appendChild(tourExplain);

      var spots = [
        { id: "pp-mobile-hotspot", top: "38%", left: "5%", width: "22%", height: "14%", text: upiData.optToMobile, primary: true },
        { id: "pp-bank-hotspot", top: "38%", left: "28%", width: "22%", height: "14%", text: upiData.optToBank },
        { id: "pp-balance-hotspot", top: "38%", left: "73%", width: "22%", height: "14%", text: upiData.optCheckBalance },
        { id: "pp-qr-hotspot", top: "84%", left: "40%", width: "20%", height: "12%", text: upiData.optScanQr }
      ];
      spots.forEach(function (s) {
        ppStage.appendChild(
          createHotspot(
            { id: s.id, label: s.text, top: s.top, left: s.left, width: s.width, height: s.height },
            function () {
              tourExplain.textContent = s.text;
              triggerSuccess(feedbackEl, s.text);
            },
            Boolean(s.primary)
          )
        );
      });

      screen.appendChild(ppStage);
      screen.appendChild(tourBox);
      return;
    }

    // Steps 3, 4, 5: PRACTICE ONLY Payment Simulator (NEVER collects real PIN/OTP)
    var simWrap = createEl("div", "sim-overlay-fullscreen");
    simWrap.style.position = "relative";
    simWrap.style.flex = "1";
    simWrap.appendChild(createEl("div", "sim-practice-banner", t("sim.practiceOnlyBanner")));

    var selectedRecipient = upiData.recipients[0];
    var practiceAmount = "150";

    if (scene === "l5-pay-recipient") {
      simWrap.appendChild(createEl("strong", "", upiData.chooseRecipientTitle));
      upiData.recipients.forEach(function (name, idx) {
        var rBtn = createEl("button", "phone-btn phone-btn-wide", "👤 " + name);
        rBtn.type = "button";
        if (idx === 0) rBtn.id = "sim-pp-recipient-1";
        rBtn.addEventListener("click", function () {
          selectedRecipient = name;
          amountCard.classList.remove("hidden");
          triggerInfo(feedbackEl, upiData.selectedRecipientMsg + " " + name);
        });
        simWrap.appendChild(rBtn);
      });

      var amountCard = createEl("div", "phone-box");
      amountCard.appendChild(createEl("label", "", upiData.enterAmountLabel));
      var amtInput = document.createElement("input");
      amtInput.type = "number";
      amtInput.min = "1";
      amtInput.max = "5000";
      amtInput.value = "150";
      amtInput.style.minHeight = "42px";
      var reviewBtn = createEl("button", "btn btn-primary btn-compact", upiData.reviewBtn);
      reviewBtn.type = "button";
      reviewBtn.addEventListener("click", function () {
        practiceAmount = amtInput.value || "150";
        triggerSuccess(feedbackEl, selectedRecipient + " — ₹" + practiceAmount + " (" + upiData.practiceTag + ")");
      });
      amountCard.appendChild(amtInput);
      amountCard.appendChild(reviewBtn);
      simWrap.appendChild(amountCard);
      screen.appendChild(simWrap);
      return;
    }

    if (scene === "l5-pay-confirm") {
      var reviewBox = createEl("div", "phone-box");
      reviewBox.style.backgroundColor = "#FEF3C7";
      reviewBox.appendChild(createEl("strong", "", upiData.reviewTitle));
      reviewBox.appendChild(createEl("p", "", selectedRecipient + " • ₹" + practiceAmount + " (" + upiData.practiceTag + ")"));
      simWrap.appendChild(reviewBox);

      var noPinNote = createEl("div", "phone-box", upiData.noRealPinNote);
      noPinNote.style.backgroundColor = "#EAF4F0";
      simWrap.appendChild(noPinNote);

      var confirmBtn = createEl("button", "phone-btn phone-btn-wide phone-btn-green", "✔ " + upiData.confirmDemoBtn);
      confirmBtn.type = "button";
      confirmBtn.id = "sim-pp-confirm-demo";
      confirmBtn.addEventListener("click", function () {
        reviewBox.style.backgroundColor = "#D1FAE5";
        reviewBox.innerHTML = "";
        reviewBox.appendChild(createEl("strong", "", "✔ " + upiData.demoPaidTitle));
        reviewBox.appendChild(createEl("p", "", upiData.demoPaidDesc));
        triggerSuccess(feedbackEl);
      });
      simWrap.appendChild(confirmBtn);
      screen.appendChild(simWrap);
      return;
    }

    // Step 5: Safety Check & Collect Request Trap
    var balanceBtn = createEl("button", "phone-btn phone-btn-wide", "🏦 " + upiData.checkBalanceDemoBtn);
    balanceBtn.type = "button";
    balanceBtn.addEventListener("click", function () {
      triggerInfo(feedbackEl, upiData.balanceDemoResult);
    });

    var trapCard = createEl("div", "phone-box");
    trapCard.style.backgroundColor = "#FEE2E2";
    trapCard.appendChild(createEl("strong", "", "⚠ " + upiData.collectTrapTitle));
    trapCard.appendChild(createEl("p", "", upiData.collectTrapBody));

    var rejectBtn = createEl("button", "phone-btn phone-btn-wide phone-btn-red", "🛑 " + upiData.rejectTrapBtn);
    rejectBtn.type = "button";
    rejectBtn.id = "sim-pp-reject-collect";
    rejectBtn.addEventListener("click", function () {
      trapCard.style.backgroundColor = "#D1FAE5";
      triggerSuccess(feedbackEl, upiData.rejectedSuccess);
    });

    simWrap.appendChild(balanceBtn);
    simWrap.appendChild(trapCard);
    simWrap.appendChild(rejectBtn);
    screen.appendChild(simWrap);
  }

  /* ==================== LESSON 6: RECOGNISE ONLINE SCAMS ==================== */
  function renderLesson6(screen, feedbackEl, scene) {
    var scamData = t("sim.scam");

    if (scene === "l6-scam-beta" || scene === "l6-scam-prize" || scene === "l6-scam-uncle") {
      var imgPath =
        scene === "l6-scam-beta"
          ? "assets/screenshots/scam-beta-emergency.jpg"
          : scene === "l6-scam-prize"
            ? "assets/screenshots/scam-prize-otp.jpg"
            : "assets/screenshots/scam-otp-uncle.jpg";
      var stage = createStageWithImage(imgPath, "Scam message screenshot");
      var card = createEl("div", "sim-overlay-card");
      var explainEl = createEl("strong", "", scamData.tapRedFlagPrompt);
      card.appendChild(explainEl);

      var flags =
        scene === "l6-scam-beta"
          ? [
              { id: "flag-beta-number", top: "10%", left: "26%", label: scamData.betaFlag1Label, detail: scamData.betaFlag1Detail },
              { id: "flag-beta-urgent", top: "56%", left: "12%", label: scamData.betaFlag2Label, detail: scamData.betaFlag2Detail }
            ]
          : scene === "l6-scam-prize"
            ? [
                { id: "flag-prize-sender", top: "10%", left: "24%", label: scamData.prizeFlag1Label, detail: scamData.prizeFlag1Detail },
                { id: "flag-prize-otp", top: "62%", left: "14%", label: scamData.prizeFlag2Label, detail: scamData.prizeFlag2Detail }
              ]
            : [
                { id: "flag-uncle-otp", top: "48%", left: "10%", label: scamData.uncleFlag1Label, detail: scamData.uncleFlag1Detail }
              ];

      flags.forEach(function (f) {
        var chip = createEl("button", "sim-flag-chip", "🚩 " + f.label);
        chip.type = "button";
        chip.id = f.id;
        chip.style.top = f.top;
        chip.style.left = f.left;
        chip.addEventListener("click", function () {
          chip.classList.add("revealed");
          explainEl.textContent = f.detail;
          triggerSuccess(feedbackEl, f.detail);
        });
        stage.appendChild(chip);
      });

      screen.appendChild(stage);
      screen.appendChild(card);
      return;
    }

    if (scene === "l6-scam-genuine-vs-fake") {
      var compareWrap = createEl("div", "sim-overlay-fullscreen");
      compareWrap.style.position = "relative";
      compareWrap.style.flex = "1";
      compareWrap.appendChild(createEl("strong", "", scamData.compareHeader));
      compareWrap.appendChild(createEl("div", "phone-box", "✔ " + scamData.genuineCardText));
      compareWrap.appendChild(createEl("div", "phone-box", "⚠ " + scamData.fakeCardText));

      var verifyBtn = createEl("button", "phone-btn phone-btn-wide phone-btn-green", "📞 " + scamData.verifyCallBtn);
      verifyBtn.type = "button";
      verifyBtn.id = "sim-scam-verify-call";
      verifyBtn.addEventListener("click", function () {
        triggerSuccess(feedbackEl);
      });
      compareWrap.appendChild(verifyBtn);
      screen.appendChild(compareWrap);
      return;
    }

    // Step 5: Quick Interactive Message Classifier Practice
    var quizWrap = createEl("div", "sim-overlay-fullscreen");
    quizWrap.style.position = "relative";
    quizWrap.style.flex = "1";
    var cases = t("scam.examples");
    var idx = 0;

    var caseHeader = createEl("div", "badge badge-teal", "");
    var msgBox = createEl("div", "phone-box", "");
    msgBox.style.backgroundColor = "#F8FAFC";
    var resultNote = createEl("div", "phone-box hidden", "");

    var btnRow = createEl("div", "phone-grid-icons");
    var safeBtn = createEl("button", "phone-btn phone-btn-green", "✔ " + t("scam.safeBtn"));
    safeBtn.type = "button";
    var suspBtn = createEl("button", "phone-btn", "⚠ " + t("scam.suspiciousBtn"));
    suspBtn.type = "button";
    var scamBtn = createEl("button", "phone-btn phone-btn-red", "🛑 " + t("scam.scamBtn"));
    scamBtn.type = "button";
    scamBtn.id = "sim-scam-btn-scam";
    var nextBtn = createEl("button", "btn btn-primary btn-compact hidden", scamData.nextExampleBtn);
    nextBtn.type = "button";

    function showCase(i) {
      var item = cases[i];
      caseHeader.textContent = (i + 1) + " / " + cases.length + " — " + item.sender;
      msgBox.textContent = item.message;
      resultNote.classList.add("hidden");
      nextBtn.classList.add("hidden");
    }

    function gradeChoice(choice) {
      var item = cases[idx];
      var expected = item.category || (item.isScam ? "scam" : "safe");
      var isRight = choice === expected || (expected === "suspicious" && choice === "scam") || (expected === "scam" && choice === "suspicious");
      resultNote.classList.remove("hidden");
      resultNote.style.backgroundColor = isRight ? "#D1FAE5" : "#FEF3C7";
      resultNote.textContent = (isRight ? "✔ " : "ℹ ") + item.explanation;
      nextBtn.classList.remove("hidden");
      if (idx >= 1 || isRight) {
        triggerSuccess(feedbackEl);
      }
    }

    safeBtn.addEventListener("click", function () { gradeChoice("safe"); });
    suspBtn.addEventListener("click", function () { gradeChoice("suspicious"); });
    scamBtn.addEventListener("click", function () { gradeChoice("scam"); });
    nextBtn.addEventListener("click", function () {
      idx = (idx + 1) % cases.length;
      showCase(idx);
    });

    btnRow.appendChild(safeBtn);
    btnRow.appendChild(suspBtn);
    btnRow.appendChild(scamBtn);
    quizWrap.appendChild(caseHeader);
    quizWrap.appendChild(msgBox);
    quizWrap.appendChild(btnRow);
    quizWrap.appendChild(resultNote);
    quizWrap.appendChild(nextBtn);
    showCase(0);
    screen.appendChild(quizWrap);
  }

  /* ==================== SCENE DISPATCHER ==================== */
  function renderScene(stepMeta, translatedStep, practiceCallback) {
    clearTimers();
    demoState = "idle";
    currentStepMeta = stepMeta;
    currentTranslatedStep = translatedStep;
    onPracticeComplete = practiceCallback;
    updateDemoButtons();

    var screen = document.getElementById("phone-screen-content");
    var feedbackEl = document.getElementById("lesson-try-it-feedback");
    if (!screen) return;

    screen.innerHTML = "";
    if (feedbackEl) {
      feedbackEl.classList.add("hidden");
      feedbackEl.textContent = "";
    }

    setCaption(translatedStep.demoCaption || t("demo.defaultPrompt"));

    var scene = stepMeta.scene || "";
    if (scene.indexOf("l1-") === 0) {
      renderLesson1(screen, feedbackEl, scene, stepMeta.targetId);
    } else if (scene.indexOf("l2-") === 0) {
      renderLesson2(screen, feedbackEl, scene);
    } else if (scene.indexOf("l3-") === 0) {
      renderLesson3(screen, feedbackEl, scene);
    } else if (scene.indexOf("l4-") === 0) {
      renderLesson4(screen, feedbackEl, scene);
    } else if (scene.indexOf("l5-") === 0) {
      renderLesson5(screen, feedbackEl, scene);
    } else if (scene.indexOf("l6-") === 0) {
      renderLesson6(screen, feedbackEl, scene);
    }

    // Auto-highlight primary target on screen entry for immediate visual guidance
    if (document.documentElement.getAttribute("data-motion") !== "off") {
      highlightTarget(stepMeta.targetId);
    }
  }

  function focusPracticeTarget() {
    if (!currentStepMeta || !currentTranslatedStep) return;
    highlightTarget(currentStepMeta.targetId);
    setCaption(currentTranslatedStep.tryItPrompt);
    var target = document.getElementById(currentStepMeta.targetId);
    if (target) target.focus();
  }

  window.ArivuPhoneSim = {
    renderScene: renderScene,
    startShowMe: startShowMe,
    pauseDemo: pauseDemo,
    stopDemo: stopDemo,
    focusPracticeTarget: focusPracticeTarget
  };
})();
