(function () {
  var SUPPORTED = {
    en: { code: "en", label: "English", speechLangs: ["en-IN", "en-GB", "en-US", "en"] },
    hi: { code: "hi", label: "हिन्दी", speechLangs: ["hi-IN", "hi"] },
    kn: { code: "kn", label: "ಕನ್ನಡ", speechLangs: ["kn-IN", "kn"] },
    te: { code: "te", label: "తెలుగు", speechLangs: ["te-IN", "te"] },
    sa: { code: "sa", label: "संस्कृतम्", speechLangs: ["sa-IN", "sa", "hi-IN"] }
  };

  var currentLang = "en";

  function resolvePath(obj, path) {
    if (!obj || !path) return undefined;
    var parts = path.split(".");
    var cur = obj;
    for (var i = 0; i < parts.length; i += 1) {
      if (cur && Object.prototype.hasOwnProperty.call(cur, parts[i])) {
        cur = cur[parts[i]];
      } else {
        return undefined;
      }
    }
    return cur;
  }

  function formatString(str, vars) {
    if (typeof str !== "string" || !vars) return str;
    return str.replace(/\{(\w+)\}/g, function (match, key) {
      return Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match;
    });
  }

  function setLanguage(lang) {
    currentLang = SUPPORTED[lang] ? lang : "en";
    document.documentElement.setAttribute("lang", currentLang);
    return currentLang;
  }

  function getLanguage() {
    return currentLang;
  }

  function getLanguageMeta(lang) {
    return SUPPORTED[lang || currentLang] || SUPPORTED.en;
  }

  function getDict(lang) {
    var code = lang || currentLang;
    return (window.ArivuI18n && window.ArivuI18n[code]) || (window.ArivuI18n && window.ArivuI18n.en) || {};
  }

  function t(key, vars) {
    var dict = getDict(currentLang);
    var val = resolvePath(dict, key);
    if (val === undefined) {
      val = resolvePath(getDict("en"), key);
    }
    if (val === undefined) return key;
    return typeof val === "string" ? formatString(val, vars) : val;
  }

  function applyStaticTranslations(root) {
    var container = root || document;
    var textNodes = container.querySelectorAll("[data-i18n]");
    for (var i = 0; i < textNodes.length; i += 1) {
      var el = textNodes[i];
      var key = el.getAttribute("data-i18n");
      var translated = t(key);
      if (typeof translated === "string") {
        el.textContent = translated;
      }
    }

    var placeholderNodes = container.querySelectorAll("[data-i18n-placeholder]");
    for (var j = 0; j < placeholderNodes.length; j += 1) {
      var input = placeholderNodes[j];
      var pKey = input.getAttribute("data-i18n-placeholder");
      var pVal = t(pKey);
      if (typeof pVal === "string") {
        input.setAttribute("placeholder", pVal);
      }
    }

    var ariaNodes = container.querySelectorAll("[data-i18n-aria]");
    for (var k = 0; k < ariaNodes.length; k += 1) {
      var aEl = ariaNodes[k];
      var aKey = aEl.getAttribute("data-i18n-aria");
      var aVal = t(aKey);
      if (typeof aVal === "string") {
        aEl.setAttribute("aria-label", aVal);
      }
    }

    var pageTitle = t("app.pageTitle");
    if (typeof pageTitle === "string") {
      document.title = pageTitle;
    }

    var skipLink = document.getElementById("skip-link");
    if (skipLink) {
      skipLink.textContent = t("app.skipLink");
    }
  }

  window.ArivuI18nService = {
    SUPPORTED: SUPPORTED,
    setLanguage: setLanguage,
    getLanguage: getLanguage,
    getLanguageMeta: getLanguageMeta,
    getDict: getDict,
    t: t,
    formatString: formatString,
    applyStaticTranslations: applyStaticTranslations
  };
})();
