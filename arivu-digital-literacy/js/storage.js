(function () {
  var STORAGE_KEY = "arivu_ui_prefs_v2";
  var VALID_LANGS = ["en", "hi", "kn", "te", "sa"];

  function getDefaultState() {
    var systemReducedMotion = false;
    try {
      systemReducedMotion = !!(window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    } catch {
      systemReducedMotion = false;
    }

    return {
      language: "en",
      user: {
        id: null,
        name: "",
        email: "",
        role: "user",
        signedIn: false
      },
      completedLessons: [],
      lessonsProgress: {},
      lastPosition: {
        lessonId: 1,
        stepIndex: 0
      },
      a11y: {
        fontScale: 1,
        highContrast: false,
        reduceMotion: systemReducedMotion
      },
      quizLast: null,
      feedback: [],
      hintDismissed: false
    };
  }

  function sanitizePrefs(raw) {
    var def = getDefaultState();
    if (!raw || typeof raw !== "object") {
      return {
        language: def.language,
        a11y: def.a11y,
        hintDismissed: false
      };
    }

    var lang = VALID_LANGS.indexOf(raw.language) !== -1 ? raw.language : def.language;
    var a11y = Object.assign({}, def.a11y);
    if (raw.a11y && typeof raw.a11y === "object") {
      var scale = Number(raw.a11y.fontScale);
      if (!isNaN(scale) && scale >= 0.85 && scale <= 1.45) {
        a11y.fontScale = Math.round(scale * 100) / 100;
      }
      a11y.highContrast = Boolean(raw.a11y.highContrast);
      if (typeof raw.a11y.reduceMotion === "boolean") {
        a11y.reduceMotion = raw.a11y.reduceMotion;
      }
    }

    return {
      language: lang,
      a11y: a11y,
      hintDismissed: Boolean(raw.hintDismissed)
    };
  }

  function loadState() {
    var def = getDefaultState();
    var hadCorruption = false;
    try {
      var rawText = window.localStorage.getItem(STORAGE_KEY);
      if (!rawText) {
        return { state: def, hadCorruption: false };
      }
      var parsed = JSON.parse(rawText);
      if (!parsed || typeof parsed !== "object") {
        hadCorruption = true;
        return { state: def, hadCorruption: true };
      }
      var prefs = sanitizePrefs(parsed);
      def.language = prefs.language;
      def.a11y = prefs.a11y;
      def.hintDismissed = prefs.hintDismissed;
      return { state: def, hadCorruption: false };
    } catch {
      hadCorruption = true;
      try {
        window.localStorage.removeItem(STORAGE_KEY);
      } catch {
        // Ignore storage error
      }
      return { state: def, hadCorruption: hadCorruption };
    }
  }

  function saveState(state) {
    try {
      var clean = sanitizePrefs({
        language: state.language,
        a11y: state.a11y,
        hintDismissed: state.hintDismissed
      });
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      return true;
    } catch {
      return false;
    }
  }

  function resetLearningProgress(state) {
    state.completedLessons = [];
    state.lessonsProgress = {};
    state.lastPosition = { lessonId: 1, stepIndex: 0 };
    state.quizLast = null;
    return state;
  }

  window.ArivuStorage = {
    loadState: loadState,
    saveState: saveState,
    resetLearningProgress: resetLearningProgress,
    getDefaultState: getDefaultState
  };
})();
