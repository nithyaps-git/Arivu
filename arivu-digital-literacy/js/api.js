(function () {
  var TOKEN_KEY = "arivu_auth_token_v2";

  function getStoredToken() {
    try {
      return window.sessionStorage.getItem(TOKEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function setStoredToken(token) {
    try {
      if (token) {
        window.sessionStorage.setItem(TOKEN_KEY, token);
      } else {
        window.sessionStorage.removeItem(TOKEN_KEY);
      }
    } catch {
      // Ignore sessionStorage errors
    }
  }

  async function request(path, options) {
    var opts = options || {};
    var headers = Object.assign(
      { "Content-Type": "application/json" },
      opts.headers || {}
    );
    var token = getStoredToken();
    if (token && !headers.Authorization) {
      headers.Authorization = "Bearer " + token;
    }

    var response = await window.fetch(path, {
      method: opts.method || "GET",
      headers: headers,
      credentials: "same-origin",
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined
    });

    var data = null;
    try {
      data = await response.json();
    } catch {
      data = {};
    }

    if (!response.ok) {
      var err = new Error(data.error || "Request failed (" + response.status + ")");
      err.status = response.status;
      err.data = data;
      throw err;
    }

    return data;
  }

  window.ArivuApi = {
    getSession: function () {
      return request("/api/auth/session");
    },
    register: async function (payload) {
      var data = await request("/api/auth/register", { method: "POST", body: payload });
      if (data.token) setStoredToken(data.token);
      return data;
    },
    loginUser: async function (payload) {
      var data = await request("/api/auth/login", { method: "POST", body: payload });
      if (data.token) setStoredToken(data.token);
      return data;
    },
    loginAdmin: async function (payload) {
      var data = await request("/api/auth/admin-login", { method: "POST", body: payload });
      if (data.token) setStoredToken(data.token);
      return data;
    },
    logout: async function () {
      try {
        await request("/api/auth/logout", { method: "POST" });
      } finally {
        setStoredToken("");
      }
    },
    saveLanguagePreference: function (language) {
      return request("/api/auth/preferences", { method: "PATCH", body: { language: language } });
    },
    getProgress: function () {
      return request("/api/progress");
    },
    saveStepProgress: function (payload) {
      return request("/api/progress/step", { method: "POST", body: payload });
    },
    completeLesson: function (payload) {
      return request("/api/progress/complete", { method: "POST", body: payload });
    },
    saveQuizScore: function (score, total) {
      return request("/api/progress/quiz", { method: "POST", body: { score: score, total: total } });
    },
    resetProgress: function () {
      return request("/api/progress/reset", { method: "POST" });
    },
    getFeedback: function () {
      return request("/api/feedback");
    },
    submitFeedback: function (payload) {
      return request("/api/feedback", { method: "POST", body: payload });
    },
    getAdminOverview: function (search, status) {
      var qs = new URLSearchParams();
      if (search) qs.set("search", search);
      if (status) qs.set("status", status);
      var suffix = qs.toString() ? "?" + qs.toString() : "";
      return request("/api/admin/overview" + suffix);
    },
    getAdminUserDetail: function (userId) {
      return request("/api/admin/users/" + encodeURIComponent(String(userId)));
    },
    clearToken: function () {
      setStoredToken("");
    }
  };
})();
