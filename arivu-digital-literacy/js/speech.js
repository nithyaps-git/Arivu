(function () {
  var isSpeaking = false;
  var isPaused = false;
  var activeUtterance = null;
  var statusCallback = null;

  function isSupported() {
    return typeof window !== "undefined" && "speechSynthesis" in window && typeof window.SpeechSynthesisUtterance === "function";
  }

  function findVoiceForLanguage(langCode) {
    if (!isSupported()) return null;
    var voices = window.speechSynthesis.getVoices() || [];
    if (!voices.length) return null;

    var meta = window.ArivuI18nService.getLanguageMeta(langCode);
    var candidates = meta.speechLangs || [langCode];

    for (var c = 0; c < candidates.length; c += 1) {
      var target = candidates[c].toLowerCase();
      for (var i = 0; i < voices.length; i += 1) {
        if (voices[i].lang && voices[i].lang.toLowerCase() === target) {
          return voices[i];
        }
      }
      for (var j = 0; j < voices.length; j += 1) {
        if (voices[j].lang && voices[j].lang.toLowerCase().indexOf(target.split("-")[0]) === 0) {
          return voices[j];
        }
      }
    }
    return null;
  }

  function notify(state, message) {
    if (typeof statusCallback === "function") {
      statusCallback({
        isSpeaking: isSpeaking,
        isPaused: isPaused,
        state: state,
        message: message || ""
      });
    }
  }

  function stop() {
    if (isSupported()) {
      try {
        window.speechSynthesis.cancel();
      } catch (e) {
        // Ignore browser speech cancel error
      }
    }
    isSpeaking = false;
    isPaused = false;
    activeUtterance = null;
    notify("stopped", window.ArivuI18nService.t("speech.stoppedMsg"));
  }

  function speak(text, langCode) {
    var t = window.ArivuI18nService.t;
    if (!isSupported()) {
      isSpeaking = false;
      isPaused = false;
      notify("unsupported", t("speech.unsupportedMsg"));
      return false;
    }

    // Cancel any previous speech so voices never overlap
    try {
      window.speechSynthesis.cancel();
    } catch (e) {
      // Ignore
    }

    var voices = window.speechSynthesis.getVoices() || [];
    var matchedVoice = findVoiceForLanguage(langCode);
    var meta = window.ArivuI18nService.getLanguageMeta(langCode);

    // If voices have loaded and none match a non-English language, warn gracefully
    if (voices.length > 0 && !matchedVoice && langCode !== "en") {
      isSpeaking = false;
      isPaused = false;
      notify("no-voice", t("speech.noVoiceMsg", { lang: meta.label }));
      return false;
    }

    var utterance = new window.SpeechSynthesisUtterance(text);
    utterance.lang = (meta.speechLangs && meta.speechLangs[0]) || langCode;
    utterance.rate = 0.92;
    utterance.pitch = 1;
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }

    activeUtterance = utterance;
    isSpeaking = true;
    isPaused = false;
    notify("speaking", t("speech.readingMsg"));

    utterance.onend = function () {
      if (activeUtterance === utterance) {
        isSpeaking = false;
        isPaused = false;
        activeUtterance = null;
        notify("idle", "");
      }
    };

    utterance.onerror = function () {
      if (activeUtterance === utterance) {
        isSpeaking = false;
        isPaused = false;
        activeUtterance = null;
        notify("no-voice", t("speech.noVoiceMsg", { lang: meta.label }));
      }
    };

    try {
      window.speechSynthesis.speak(utterance);
      return true;
    } catch (err) {
      isSpeaking = false;
      isPaused = false;
      notify("unsupported", t("speech.unsupportedMsg"));
      return false;
    }
  }

  function pause() {
    if (!isSupported() || !isSpeaking || isPaused) return;
    try {
      window.speechSynthesis.pause();
      isPaused = true;
      notify("paused", window.ArivuI18nService.t("speech.pausedMsg"));
    } catch (e) {
      stop();
    }
  }

  function resume() {
    if (!isSupported() || !isSpeaking || !isPaused) return;
    try {
      window.speechSynthesis.resume();
      isPaused = false;
      notify("speaking", window.ArivuI18nService.t("speech.readingMsg"));
    } catch (e) {
      stop();
    }
  }

  function setStatusCallback(cb) {
    statusCallback = cb;
  }

  function getState() {
    return {
      supported: isSupported(),
      isSpeaking: isSpeaking,
      isPaused: isPaused
    };
  }

  // Pre-warm voices list if browser loads them asynchronously
  if (isSupported() && typeof window.speechSynthesis.addEventListener === "function") {
    window.speechSynthesis.addEventListener("voiceschanged", function () {
      window.speechSynthesis.getVoices();
    });
  }

  window.ArivuSpeech = {
    isSupported: isSupported,
    speak: speak,
    pause: pause,
    resume: resume,
    stop: stop,
    setStatusCallback: setStatusCallback,
    getState: getState
  };
})();
