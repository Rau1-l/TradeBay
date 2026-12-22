(function () {
  const CFG = window.TRADEBAY_CONFIG;
  const CUR = window.TRADEBAY_CURRICULUM;

  const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_PUBLISHABLE_KEY);

  const STATE = {
    user: null,
    activeView: "learn",
    activeModuleId: 1,
    activeLessonId: 1,
    lessonSession: null,
    examSession: null,
    regAvatar: "🐂",
    marketSymbol: "BTC/USD",
    marketPrice: 94250,
    candles: [],
    marketTimer: null,
    showChatArchive: false
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) =>
    String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");

  function applyTheme(themeId) {
    document.documentElement.setAttribute("data-theme", themeId || "obsidian");
    localStorage.setItem("tradebay_theme", themeId || "obsidian");
  }

  function renderAvatarHtml(avatarVal, username) {
    if (avatarVal && avatarVal.startsWith("data:image")) {
      return `<img src="${avatarVal}" alt="${esc(username)}" />`;
    }
    if (avatarVal && avatarVal.length <= 4) {
      return `<span>${esc(avatarVal)}</span>`;
    }
    const initials = (username || "TB").slice(0, 2).toUpperCase();
    return `<span>${esc(initials)}</span>`;
  }

  function verifiedBadgeHtml(isVerified) {
    return isVerified ? `<span class="verified-badge" title="Verified Trader">✓</span>` : "";
  }

  function showToast(message, type = "info") {
    const container = $("toast-container");
    if (!container) return;
    const item = document.createElement("div");
    item.className = `toast-item ${type}`;
    item.textContent = message;
    container.appendChild(item);
    setTimeout(() => {
      item.style.opacity = "0";
      item.style.transition = "opacity 0.25s ease";
      setTimeout(() => item.remove(), 260);
    }, 3200);
  }

  // Bind Show/Hide toggles for passwords & 6-digit PINs
  function bindVisibilityToggles(root = document) {
    root.querySelectorAll(".toggle-vis-btn").forEach((btn) => {
      if (btn.dataset.bound) return;
      btn.dataset.bound = "1";
      btn.addEventListener("click", () => {
        const input = $(btn.dataset.target);
        if (!input) return;
        const isHidden = input.type === "password";
        input.type = isHidden ? "text" : "password";
        btn.textContent = isHidden ? "Hide" : "Show";
      });
    });
  }

  function saveSessionUser(user) {
    STATE.user = user;
    if (user) {
      localStorage.setItem("tradebay_current_user_id", user.id);
      applyTheme(user.selected_theme || "obsidian");
    } else {
      localStorage.removeItem("tradebay_current_user_id");
    }
  }

  async function refreshUserFromDb() {
    if (!STATE.user) return;
    const { data } = await sb.from("profiles").select("*").eq("id", STATE.user.id).maybeSingle();
    if (data) saveSessionUser(data);
  }

  // ---------- Landing & Auth Modal ----------
  const LOCKOUT_STEPS = [30, 120, 600, 7200];

  function getForgotLockState(identifier) {
    const raw = localStorage.getItem("tb_forgot_lock_" + identifier.toLowerCase());
    return raw ? JSON.parse(raw) : { attempts: 0, unlockAt: 0 };
  }

  function setForgotLockState(identifier, state) {
    localStorage.setItem("tb_forgot_lock_" + identifier.toLowerCase(), JSON.stringify(state));
  }

  function switchAuthTab(target) {
    document.querySelectorAll(".auth-tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.authTab === target);
    });
    $("login-form").classList.toggle("hidden", target !== "login");
    $("register-form").classList.toggle("hidden", target !== "register");
    $("forgot-form").classList.toggle("hidden", target !== "forgot");
  }

  function openAuthModal(tab) {
    switchAuthTab(tab || "login");
    $("auth-modal").classList.remove("hidden");
  }

  function setupAuthUI() {
    $("open-login-modal-btn").addEventListener("click", () => openAuthModal("login"));
    $("open-register-modal-btn").addEventListener("click", () => openAuthModal("register"));
    $("hero-login-btn").addEventListener("click", () => openAuthModal("login"));
    $("hero-register-btn").addEventListener("click", () => openAuthModal("register"));
    $("close-auth-modal-btn").addEventListener("click", () => $("auth-modal").classList.add("hidden"));

    document.querySelectorAll(".auth-tab").forEach((tab) => {
      tab.addEventListener("click", () => switchAuthTab(tab.dataset.authTab));
    });

    document.querySelectorAll("#reg-avatar-picker .avatar-choice").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#reg-avatar-picker .avatar-choice").forEach((b) => b.classList.remove("selected"));
        btn.classList.add("selected");
        STATE.regAvatar = btn.dataset.avatar;
        $("reg-avatar-filename").textContent = "Upload Image";
      });
    });

    $("reg-avatar-file").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      $("reg-avatar-filename").textContent = file.name.slice(0, 18);
      const reader = new FileReader();
      reader.onload = () => {
        STATE.regAvatar = reader.result;
        document.querySelectorAll("#reg-avatar-picker .avatar-choice").forEach((b) => b.classList.remove("selected"));
      };
      reader.readAsDataURL(file);
    });

    $("login-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("login-error");
      errEl.classList.add("hidden");
      const ident = $("login-identifier").value.trim();
      const pw = $("login-password").value;

      const { data, error } = await sb
        .from("profiles")
        .select("*")
        .or(`username.eq.${ident},email.eq.${ident}`)
        .maybeSingle();

      if (error) {
        errEl.textContent = "Database error: Please make sure schema.sql has been executed in Supabase.";
        errEl.classList.remove("hidden");
        return;
      }
      if (!data || data.password_plain !== pw) {
        errEl.textContent = "Invalid username/email or password.";
        errEl.classList.remove("hidden");
        return;
      }
      $("auth-modal").classList.add("hidden");
      saveSessionUser(data);
      enterPlatformFlow();
    });

    $("register-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("reg-error");
      errEl.classList.add("hidden");

      const username = $("reg-username").value.trim();
      const birthYear = parseInt($("reg-birth-year").value, 10);
      const email = $("reg-email").value.trim().toLowerCase();
      const pw1 = $("reg-password").value;
      const pw2 = $("reg-password-confirm").value;
      const pin = $("reg-pin").value.trim();

      if (isNaN(birthYear) || birthYear > 2015) {
        errEl.textContent = "Registration denied: Birth year must be 2015 or earlier (2016+ cannot register).";
        errEl.classList.remove("hidden");
        return;
      }
      if (pw1 !== pw2) {
        errEl.textContent = "Passwords do not match. Please enter the same password twice.";
        errEl.classList.remove("hidden");
        return;
      }
      if (!/^\d{6}$/.test(pin)) {
        errEl.textContent = "Security PIN must be exactly 6 numeric digits.";
        errEl.classList.remove("hidden");
        return;
      }

      const { data, error } = await sb
        .from("profiles")
        .insert({
          username,
          email,
          password_plain: pw1,
          pin_code: pin,
          birth_year: birthYear,
          avatar_url: STATE.regAvatar,
          selected_theme: localStorage.getItem("tradebay_theme") || "obsidian"
        })
        .select()
        .single();

      if (error) {
        errEl.textContent = error.message.includes("duplicate")
          ? "Username or email is already registered."
          : "Registration error: " + error.message;
        errEl.classList.remove("hidden");
        return;
      }
      $("auth-modal").classList.add("hidden");
      saveSessionUser(data);
      enterPlatformFlow();
    });

    $("forgot-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("forgot-error");
      const okEl = $("forgot-success");
      errEl.classList.add("hidden");
      okEl.classList.add("hidden");

      const ident = $("forgot-identifier").value.trim();
      const partial = $("forgot-partial").value;
      const newPw = $("forgot-new-pw").value;
      const newPw2 = $("forgot-new-pw2").value;

      const lock = getForgotLockState(ident);
      const now = Math.floor(Date.now() / 1000);
      if (lock.unlockAt > now) {
        const rem = lock.unlockAt - now;
        errEl.textContent = `Too many wrong attempts. Please wait ${formatSeconds(rem)} before trying again.`;
        errEl.classList.remove("hidden");
        return;
      }

      if (partial.length < 4) {
        errEl.textContent = "You must enter at least 4 characters from your previous password.";
        errEl.classList.remove("hidden");
        return;
      }
      if (newPw !== newPw2) {
        errEl.textContent = "New passwords do not match.";
        errEl.classList.remove("hidden");
        return;
      }

      const { data: user } = await sb
        .from("profiles")
        .select("*")
        .or(`username.eq.${ident},email.eq.${ident}`)
        .maybeSingle();

      if (!user || !user.password_plain.includes(partial)) {
        const idx = Math.min(lock.attempts, LOCKOUT_STEPS.length - 1);
        const waitSec = LOCKOUT_STEPS[idx];
        setForgotLockState(ident, { attempts: lock.attempts + 1, unlockAt: now + waitSec });
        errEl.textContent = `Incorrect password fragment. Cooldown active: wait ${formatSeconds(waitSec)} before retrying.`;
        errEl.classList.remove("hidden");
        return;
      }

      await sb.from("profiles").update({ password_plain: newPw }).eq("id", user.id);
      setForgotLockState(ident, { attempts: 0, unlockAt: 0 });
      okEl.textContent = "Password updated successfully! You can now sign in.";
      okEl.classList.remove("hidden");
    });
  }

  function formatSeconds(sec) {
    if (sec >= 3600) return `${Math.ceil(sec / 3600)} hour(s)`;
    if (sec >= 60) return `${Math.ceil(sec / 60)} minute(s)`;
    return `${sec} second(s)`;
  }

  // ---------- Entry Gates: Ban Check + Terms + 6-Digit PIN ----------
  let banInterval = null;

  function showBanScreen(bannedUntilIso) {
    $("auth-screen").classList.add("hidden");
    $("app-shell").classList.add("hidden");
    $("ban-overlay").classList.remove("hidden");
    const targetMs = new Date(bannedUntilIso).getTime();
    $("ban-message").textContent = `Your account is banned until ${new Date(targetMs).toLocaleString()}.`;

    if (banInterval) clearInterval(banInterval);
    const updateTick = () => {
      const diff = Math.max(0, Math.floor((targetMs - Date.now()) / 1000));
      if (diff <= 0) {
        clearInterval(banInterval);
        $("ban-overlay").classList.add("hidden");
        enterPlatformFlow();
        return;
      }
      const d = Math.floor(diff / 86400);
      const h = Math.floor((diff % 86400) / 3600);
      const m = Math.floor((diff % 3600) / 60);
      const s = diff % 60;
      $("ban-countdown").textContent = `Time remaining: ${d}d ${h}h ${m}m ${s}s`;
    };
    updateTick();
    banInterval = setInterval(updateTick, 1000);
  }

  function enterPlatformFlow() {
    $("auth-screen").classList.add("hidden");
    if (STATE.user.banned_until && new Date(STATE.user.banned_until).getTime() > Date.now()) {
      showBanScreen(STATE.user.banned_until);
      return;
    }
    if (!STATE.user.terms_accepted) {
      showTermsGate();
      return;
    }
    if (STATE.user.pin_lock_enabled) {
      showPinGate();
      return;
    }
    launchAppShell();
  }

  function showTermsGate() {
    const box = $("terms-scroll-box");
    const acceptBtn = $("accept-terms-btn");
    const status = $("scroll-status");
    acceptBtn.disabled = true;
    box.scrollTop = 0;
    status.textContent = "Scroll to the bottom to unlock Accept";
    $("terms-gate").classList.remove("hidden");

    box.onscroll = () => {
      if (box.scrollTop + box.clientHeight >= box.scrollHeight - 16) {
        acceptBtn.disabled = false;
        status.textContent = "Thank you for reading. You may now accept.";
      }
    };
  }

  function setupGates() {
    $("accept-terms-btn").addEventListener("click", async () => {
      if (STATE.user) {
        await sb.from("profiles").update({ terms_accepted: true }).eq("id", STATE.user.id);
        STATE.user.terms_accepted = true;
      }
      $("terms-gate").classList.add("hidden");
      if (STATE.user && STATE.user.pin_lock_enabled) showPinGate();
      else launchAppShell();
    });

    $("decline-terms-btn").addEventListener("click", () => {
      $("terms-gate").classList.add("hidden");
      $("declined-gate").classList.remove("hidden");
    });

    $("reopen-terms-btn").addEventListener("click", () => {
      $("declined-gate").classList.add("hidden");
      showTermsGate();
    });

    $("pin-unlock-btn").addEventListener("click", () => {
      const val = $("pin-unlock-input").value.trim();
      if (val === STATE.user.pin_code) {
        $("pin-lock-overlay").classList.add("hidden");
        $("pin-unlock-input").value = "";
        $("pin-unlock-error").classList.add("hidden");
        launchAppShell();
      } else {
        $("pin-unlock-error").textContent = "Incorrect 6-digit PIN.";
        $("pin-unlock-error").classList.remove("hidden");
      }
    });

    $("pin-logout-btn").addEventListener("click", () => {
      $("pin-lock-overlay").classList.add("hidden");
      signOut();
    });

    $("ban-logout-btn").addEventListener("click", () => {
      if (banInterval) clearInterval(banInterval);
      $("ban-overlay").classList.add("hidden");
      signOut();
    });
  }

  function showPinGate() {
    $("pin-lock-user").textContent = STATE.user.username;
    $("pin-lock-overlay").classList.remove("hidden");
  }

  // ---------- App Shell & Navigation ----------
  let heartbeatTimer = null;

  async function sendHeartbeat() {
    if (!STATE.user) return;
    await sb.from("profiles").update({ last_seen: new Date().toISOString() }).eq("id", STATE.user.id);
  }

  function launchAppShell() {
    $("app-shell").classList.remove("hidden");
    updateSidebarUser();
    pruneOldChatMessages();
    sendHeartbeat();
    if (heartbeatTimer) clearInterval(heartbeatTimer);
    heartbeatTimer = setInterval(sendHeartbeat, 30000);
    switchView(STATE.activeView || "learn");
  }

  function updateSidebarUser() {
    const u = STATE.user;
    if (!u) return;
    $("sidebar-avatar").innerHTML = renderAvatarHtml(u.avatar_url, u.username);
    $("sidebar-username").textContent = u.username;
    $("sidebar-verified-badge").classList.toggle("hidden", !u.is_verified);
    $("sidebar-stage-label").textContent = `Module ${u.current_module} · Lesson ${u.current_lesson}`;
    $("topbar-tasks").textContent = `${(u.tasks_completed || 0).toLocaleString()} / ${CFG.TOTAL_CURRICULUM_TASKS.toLocaleString()}`;
    $("topbar-balance").textContent = `$${Number(u.paper_balance || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    const isMod = u.username === CFG.MODERATOR_USERNAME;
    $("nav-approvals").classList.toggle("hidden", !isMod);
  }

  function signOut() {
    saveSessionUser(null);
    if (STATE.marketTimer) clearInterval(STATE.marketTimer);
    $("app-shell").classList.add("hidden");
    $("auth-screen").classList.remove("hidden");
  }

  function setupNavigation() {
    document.querySelectorAll(".nav-item").forEach((btn) => {
      btn.addEventListener("click", () => {
        switchView(btn.dataset.view);
        $("sidebar").classList.remove("open");
      });
    });

    $("mobile-menu-btn").addEventListener("click", () => {
      $("sidebar").classList.toggle("open");
    });

    $("topbar-settings-btn").addEventListener("click", () => switchView("settings"));
    $("logout-btn").addEventListener("click", signOut);

    $("exam-popup-close").addEventListener("click", () => $("exam-popup-modal").classList.add("hidden"));
    $("exam-popup-go").addEventListener("click", () => {
      $("exam-popup-modal").classList.add("hidden");
      switchView("exams");
    });

    $("lightbox-close").addEventListener("click", () => $("lightbox-modal").classList.add("hidden"));
  }

  const VIEW_TITLES = {
    learn: "Learn TradeBay",
    exams: "Exams",
    "exam-grades": "Exam Grades",
    trade: "Try Trading — Paper Terminal",
    chat: "Community Chat",
    verify: "Get Verified (Blue Checkmark)",
    approvals: "Verification Approvals (Moderator)",
    about: "About Account & Stability",
    settings: "Settings & Themes"
  };

  function switchView(view) {
    STATE.activeView = view;
    if (STATE.marketTimer && view !== "trade") {
      clearInterval(STATE.marketTimer);
      STATE.marketTimer = null;
    }
    document.querySelectorAll(".nav-item").forEach((b) => {
      b.classList.toggle("active", b.dataset.view === view);
    });
    $("view-title").textContent = VIEW_TITLES[view] || "TradeBay";

    const container = $("view-container");
    container.classList.remove("view-enter");
    void container.offsetWidth;
    container.classList.add("view-enter");

    if (view === "learn") renderLearnView(container);
    else if (view === "exams") renderExamsView(container);
    else if (view === "exam-grades") renderExamGradesView(container);
    else if (view === "trade") renderTradeView(container);
    else if (view === "chat") renderChatView(container);
    else if (view === "verify") renderVerifyView(container);
    else if (view === "approvals") renderApprovalsView(container);
    else if (view === "about") renderAboutView(container);
    else if (view === "settings") renderSettingsView(container);
  }

  // ---------- 1. LEARN TRADEBAY + 67,000 TASKS + SECTION COMMENTS ----------
  async function renderLearnView(container) {
    const u = STATE.user;
    if (STATE.lessonSession) {
      renderLessonRunner(container);
      return;
    }

    const totalPct = (((u.tasks_completed || 0) / CFG.TOTAL_CURRICULUM_TASKS) * 100).toFixed(2);
    const unlockedExams = u.unlocked_exams || [];

    container.innerHTML = `
      <div class="card" style="margin-bottom:18px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;margin-bottom:10px;">
          <div>
            <h2>TradeBay Trading Curriculum</h2>
            <p class="muted">10 Modules · 67,000 Tasks total (12 tasks per lesson, minimum 6 correct to pass) · 50-Question General Exam</p>
          </div>
          <span class="badge">${(u.tasks_completed || 0).toLocaleString()} / 67,000 Tasks (${totalPct}%)</span>
        </div>
        <div class="progress-bar"><div class="progress-fill" style="width:${Math.min(100, Number(totalPct))}%"></div></div>
      </div>

      <div class="grid-2">
        ${CUR.MODULES.map((m) => {
          const isUnlockedExam = unlockedExams.includes(m.id);
          return `
            <div class="card module-card">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                  <span class="badge">Module ${m.id}</span>
                  ${isUnlockedExam ? `<span class="badge badge-success">Exam Ready</span>` : `<span class="muted small-text">${m.lessonsCount} Lessons · ${(m.lessonsCount * 12).toLocaleString()} Tasks</span>`}
                </div>
                <h3>${esc(m.title)}</h3>
                <p class="muted small-text" style="margin-top:6px;">${esc(m.description)}</p>
              </div>
              <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px;">
                <input type="number" min="1" max="${m.lessonsCount}" value="${u.current_module === m.id ? u.current_lesson : 1}" id="lesson-pick-${m.id}" style="width:95px;" title="Lesson #" />
                <button class="btn btn-primary btn-sm open-lesson-btn" data-mod="${m.id}">Open Lesson &amp; 12 Tasks</button>
                <button class="btn btn-ghost btn-sm open-comments-btn" data-mod="${m.id}">💬 Comments</button>
              </div>
            </div>
          `;
        }).join("")}
      </div>

      <div id="section-comments-panel" class="card" style="margin-top:20px;">
        <h3>Section Comments — Module <span id="comments-mod-num">${STATE.activeModuleId}</span></h3>
        <p class="muted small-text" style="margin-bottom:12px;">Share your assignment score or discuss key takeaways with verified traders.</p>
        <form id="comment-form" style="display:flex;gap:10px;margin-bottom:14px;">
          <input type="text" id="comment-input" required placeholder="e.g. Scored 11/12 on Module 1 Lesson 1!" />
          <button type="submit" class="btn btn-primary">Post</button>
        </form>
        <div id="comments-list"><p class="muted">Loading comments...</p></div>
      </div>
    `;

    document.querySelectorAll(".open-lesson-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const modId = parseInt(btn.dataset.mod, 10);
        const lessonId = Math.max(1, parseInt($(`lesson-pick-${modId}`).value, 10) || 1);

        if ((STATE.user.unlocked_exams || []).includes(modId)) {
          $("exam-popup-text").innerHTML = `Your assignments for <strong>Module ${modId}</strong> are complete or unlocked! To take the exam, head over to the <strong>Exams</strong> section.`;
          $("exam-popup-modal").classList.remove("hidden");
        }

        STATE.activeModuleId = modId;
        STATE.activeLessonId = lessonId;
        STATE.lessonSession = {
          modId,
          lessonId,
          tasks: CUR.getLessonTasks(modId, lessonId),
          currentIdx: 0,
          correctCount: 0,
          answered: false
        };
        renderLearnView(container);
      });
    });

    document.querySelectorAll(".open-comments-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        STATE.activeModuleId = parseInt(btn.dataset.mod, 10);
        $("comments-mod-num").textContent = STATE.activeModuleId;
        loadSectionComments(STATE.activeModuleId);
      });
    });

    $("comment-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const text = $("comment-input").value.trim();
      if (!text) return;
      await sb.from("section_comments").insert({
        section_key: `module-${STATE.activeModuleId}`,
        user_id: STATE.user.id,
        username: STATE.user.username,
        avatar_url: STATE.user.avatar_url || "",
        is_verified: !!STATE.user.is_verified,
        content: text
      });
      $("comment-input").value = "";
      loadSectionComments(STATE.activeModuleId);
    });

    loadSectionComments(STATE.activeModuleId);
  }

  async function loadSectionComments(modId) {
    const list = $("comments-list");
    if (!list) return;
    const { data } = await sb
      .from("section_comments")
      .select("*")
      .eq("section_key", `module-${modId}`)
      .order("created_at", { ascending: false })
      .limit(30);

    if (!data || data.length === 0) {
      list.innerHTML = `<p class="muted small-text">No comments yet for Module ${modId}. Be the first to post your score!</p>`;
      return;
    }

    list.innerHTML = data
      .map((c) => {
        const rx = c.reactions || {};
        return `
          <div class="comment-item">
            <div class="msg-header">
              <div class="msg-author">
                <div class="avatar-circle" style="width:28px;height:28px;font-size:0.8rem;">${renderAvatarHtml(c.avatar_url, c.username)}</div>
                <span>${esc(c.username)}</span>
                ${verifiedBadgeHtml(c.is_verified)}
              </div>
              <span class="muted small-text">${new Date(c.created_at).toLocaleString()}</span>
            </div>
            <p>${esc(c.content)}</p>
            <div class="reaction-row">
              ${["👍", "🔥", "🚀", "🎯"].map((em) => `<button class="reaction-chip comment-rx-btn" data-id="${c.id}" data-em="${em}">${em} ${rx[em] || 0}</button>`).join("")}
            </div>
          </div>
        `;
      })
      .join("");

    document.querySelectorAll(".comment-rx-btn").forEach((b) => {
      b.addEventListener("click", async () => {
        const id = b.dataset.id;
        const em = b.dataset.em;
        const item = data.find((x) => x.id === id);
        const rx = { ...(item.reactions || {}) };
        rx[em] = (rx[em] || 0) + 1;
        await sb.from("section_comments").update({ reactions: rx }).eq("id", id);
        loadSectionComments(modId);
      });
    });
  }

  function renderLessonRunner(container) {
    const sess = STATE.lessonSession;
    const mod = CUR.MODULES[sess.modId - 1];
    const task = sess.tasks[sess.currentIdx];

    if (!task) {
      const passed = sess.correctCount >= CFG.MIN_PASS_TASKS;
      container.innerHTML = `
        <div class="card animate-pop" style="max-width:640px;margin:0 auto;text-align:center;">
          <div class="modal-icon">${passed ? "🏆" : "📘"}</div>
          <h2>${passed ? "Lesson Assignment Passed!" : "Assignment Completed — Try Again to Pass"}</h2>
          <p style="margin:12px 0;">You answered <strong>${sess.correctCount} / 12</strong> tasks correctly (minimum required: 6).</p>
          <div style="display:flex;justify-content:center;gap:10px;margin-top:18px;">
            <button id="finish-lesson-btn" class="btn btn-primary">Back to Curriculum</button>
          </div>
        </div>
      `;
      $("finish-lesson-btn").addEventListener("click", async () => {
        const u = STATE.user;
        const newCompleted = Math.min(CFG.TOTAL_CURRICULUM_TASKS, (u.tasks_completed || 0) + 12);
        const newCorrect = (u.tasks_correct || 0) + sess.correctCount;
        const nextLesson = passed ? sess.lessonId + 1 : sess.lessonId;
        await sb.from("lesson_progress").upsert({
          user_id: u.id,
          module_id: sess.modId,
          lesson_id: sess.lessonId,
          tasks_answered: 12,
          tasks_correct: sess.correctCount,
          passed
        }, { onConflict: "user_id,module_id,lesson_id" });

        const unlocked = new Set(u.unlocked_exams || []);
        if (passed) unlocked.add(sess.modId);

        await sb.from("profiles").update({
          tasks_completed: newCompleted,
          tasks_correct: newCorrect,
          current_module: sess.modId,
          current_lesson: nextLesson,
          unlocked_exams: Array.from(unlocked)
        }).eq("id", u.id);

        await refreshUserFromDb();
        updateSidebarUser();
        STATE.lessonSession = null;
        renderLearnView(container);
      });
      return;
    }

    container.innerHTML = `
      <div class="card view-enter" style="max-width:780px;margin:0 auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:12px;">
          <button id="exit-lesson-btn" class="btn btn-ghost btn-sm">← Back</button>
          <span class="badge">Module ${sess.modId} · Lesson ${sess.lessonId} · Task ${sess.currentIdx + 1}/12</span>
        </div>
        <div class="info-banner">
          <strong>Lesson Brief — ${esc(mod.title)}:</strong> ${esc(mod.lessonSummary)}
        </div>
        <h3 style="margin:14px 0;">${esc(task.prompt)}</h3>
        <div id="task-options">
          ${task.options.map((opt, idx) => `<button class="option-btn" data-idx="${idx}">${esc(opt)}</button>`).join("")}
        </div>
        <div id="task-feedback" class="hidden" style="margin-top:12px;"></div>
        <button id="next-task-btn" class="btn btn-primary hidden" style="margin-top:12px;">Next Task →</button>
      </div>
    `;

    $("exit-lesson-btn").addEventListener("click", () => {
      STATE.lessonSession = null;
      renderLearnView(container);
    });

    document.querySelectorAll("#task-options .option-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (sess.answered) return;
        sess.answered = true;
        const chosen = parseInt(btn.dataset.idx, 10);
        const isCorrect = chosen === task.correctIndex;
        if (isCorrect) sess.correctCount++;

        document.querySelectorAll("#task-options .option-btn").forEach((b, i) => {
          b.disabled = true;
          if (i === task.correctIndex) b.classList.add("correct");
          else if (i === chosen) b.classList.add("wrong");
        });

        const fb = $("task-feedback");
        fb.innerHTML = `<p class="${isCorrect ? "success-text" : "error-text"}"><strong>${isCorrect ? "Correct!" : "Incorrect."}</strong> ${esc(task.explanation)}</p>`;
        fb.classList.remove("hidden");
        $("next-task-btn").classList.remove("hidden");
      });
    });

    $("next-task-btn").addEventListener("click", () => {
      sess.currentIdx++;
      sess.answered = false;
      renderLessonRunner(container);
    });
  }

  // ---------- 2. EXAMS & EXAM GRADES (E to A*) ----------
  function renderExamsView(container) {
    if (STATE.examSession) {
      renderExamRunner(container);
      return;
    }

    const u = STATE.user;
    const unlocked = u.unlocked_exams || [];

    container.innerHTML = `
      <div class="card" style="margin-bottom:18px;border-color:var(--primary);">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
          <div>
            <span class="badge badge-warning">Final Certification</span>
            <h2 style="margin-top:6px;">TradeBay General Exam (50 Questions)</h2>
            <p class="muted small-text">Covers all 10 trading modules · Time Limit: 45 Minutes · Graded E to A*</p>
          </div>
          <button class="btn btn-primary start-exam-btn" data-key="general" data-title="General Exam (50 Questions)" data-mins="45">Enter Exam</button>
        </div>
      </div>

      <div class="grid-2">
        ${CUR.MODULES.map((m) => {
          const ready = unlocked.includes(m.id);
          return `
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <span class="badge">Module ${m.id} Exam</span>
                <span class="muted small-text">⏱ ${m.examTimeMinutes} Minutes · 15 Qs</span>
              </div>
              <h3>${esc(m.title)}</h3>
              <p class="muted small-text" style="margin:6px 0 14px;">${ready ? "Unlocked and ready to take." : "Complete a lesson in this module (or request Admin early unlock)."}</p>
              <button class="btn ${ready ? "btn-primary" : "btn-ghost"} btn-sm start-exam-btn" data-key="mod-${m.id}" data-title="Module ${m.id}: ${esc(m.title)}" data-mins="${m.examTimeMinutes}" data-mod="${m.id}" ${ready ? "" : "disabled"}>
                ${ready ? "Enter Exam" : "Locked"}
              </button>
            </div>
          `;
        }).join("")}
      </div>
    `;

    document.querySelectorAll(".start-exam-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const key = btn.dataset.key;
        const title = btn.dataset.title;
        const mins = parseInt(btn.dataset.mins, 10);
        const modId = btn.dataset.mod ? parseInt(btn.dataset.mod, 10) : null;
        const questions = key === "general" ? CUR.generateGeneralExam() : CUR.generateModuleExam(modId);

        STATE.examSession = {
          key,
          title,
          questions,
          answers: new Array(questions.length).fill(null),
          currentIdx: 0,
          secondsLeft: mins * 60,
          startedAt: Date.now(),
          timer: null
        };
        renderExamsView(container);
      });
    });
  }

  function renderExamRunner(container) {
    const ex = STATE.examSession;
    const q = ex.questions[ex.currentIdx];

    if (!ex.timer) {
      ex.timer = setInterval(() => {
        ex.secondsLeft--;
        const el = $("exam-timer-display");
        if (el) {
          const m = Math.floor(ex.secondsLeft / 60);
          const s = ex.secondsLeft % 60;
          el.textContent = `${m}:${String(s).padStart(2, "0")}`;
        }
        if (ex.secondsLeft <= 0) submitExam();
      }, 1000);
    }

    const m = Math.floor(ex.secondsLeft / 60);
    const s = ex.secondsLeft % 60;

    container.innerHTML = `
      <div class="card view-enter" style="max-width:820px;margin:0 auto;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <div>
            <h3>${esc(ex.title)}</h3>
            <span class="muted small-text">Question ${ex.currentIdx + 1} of ${ex.questions.length}</span>
          </div>
          <div class="pill-stat"><span>⏱</span><strong id="exam-timer-display">${m}:${String(s).padStart(2, "0")}</strong></div>
        </div>
        <h3 style="margin:14px 0;">${esc(q.prompt)}</h3>
        <div>
          ${q.options.map((opt, idx) => `
            <button class="option-btn exam-opt-btn ${ex.answers[ex.currentIdx] === idx ? "correct" : ""}" data-idx="${idx}">${esc(opt)}</button>
          `).join("")}
        </div>
        <div style="display:flex;justify-content:space-between;margin-top:16px;">
          <button id="exam-prev-btn" class="btn btn-ghost" ${ex.currentIdx === 0 ? "disabled" : ""}>← Previous</button>
          ${ex.currentIdx < ex.questions.length - 1
            ? `<button id="exam-next-btn" class="btn btn-primary">Next →</button>`
            : `<button id="exam-submit-btn" class="btn btn-accent">Submit Exam</button>`}
        </div>
      </div>
    `;

    document.querySelectorAll(".exam-opt-btn").forEach((b) => {
      b.addEventListener("click", () => {
        ex.answers[ex.currentIdx] = parseInt(b.dataset.idx, 10);
        renderExamRunner(container);
      });
    });

    if ($("exam-prev-btn")) $("exam-prev-btn").onclick = () => { ex.currentIdx--; renderExamRunner(container); };
    if ($("exam-next-btn")) $("exam-next-btn").onclick = () => { ex.currentIdx++; renderExamRunner(container); };
    if ($("exam-submit-btn")) $("exam-submit-btn").onclick = submitExam;
  }

  async function submitExam() {
    const ex = STATE.examSession;
    if (!ex) return;
    clearInterval(ex.timer);
    let score = 0;
    ex.questions.forEach((q, i) => {
      if (ex.answers[i] === q.correctIndex) score++;
    });
    const grade = CUR.calculateGrade(score, ex.questions.length);
    const duration = Math.round((Date.now() - ex.startedAt) / 1000);

    await sb.from("exam_results").insert({
      user_id: STATE.user.id,
      exam_key: ex.key,
      exam_title: ex.title,
      score,
      total_questions: ex.questions.length,
      grade,
      duration_seconds: duration
    });

    STATE.examSession = null;
    switchView("exam-grades");
  }

  async function renderExamGradesView(container) {
    const { data } = await sb
      .from("exam_results")
      .select("*")
      .eq("user_id", STATE.user.id)
      .order("taken_at", { ascending: false });

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <h2>Official Exam Grades (Scale: E to A*)</h2>
        <p class="muted small-text">Distinction stars are awarded on <strong>B*</strong> (77%+) and <strong>A*</strong> (93%+).</p>
      </div>
      <div class="card">
        ${!data || data.length === 0
          ? `<p class="muted">You haven't completed any exams yet. Visit the <strong>Exams</strong> section to take your first exam.</p>`
          : `<table>
              <thead><tr><th>Exam</th><th>Score</th><th>Percentage</th><th>Grade</th><th>Date</th></tr></thead>
              <tbody>
                ${data.map((r) => {
                  const pct = Math.round((r.score / r.total_questions) * 100);
                  return `<tr>
                    <td><strong>${esc(r.exam_title)}</strong></td>
                    <td>${r.score} / ${r.total_questions}</td>
                    <td>${pct}%</td>
                    <td><span class="badge ${r.grade.includes("A") || r.grade.includes("B") ? "badge-success" : "badge-warning"}">${esc(r.grade)}</span></td>
                    <td class="muted">${new Date(r.taken_at).toLocaleDateString()}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>`}
      </div>
    `;
  }

  // ---------- 3. PAPER TRADING SIMULATOR (TRY TRADING) ----------
  function initCandles(basePrice) {
    const arr = [];
    let p = basePrice;
    for (let i = 0; i < 45; i++) {
      const open = p;
      const delta = (Math.random() - 0.49) * basePrice * 0.008;
      const close = Math.max(1, open + delta);
      const high = Math.max(open, close) + Math.random() * basePrice * 0.003;
      const low = Math.min(open, close) - Math.random() * basePrice * 0.003;
      arr.push({ open, high, low, close });
      p = close;
    }
    STATE.candles = arr;
    STATE.marketPrice = p;
  }

  function drawChart(canvas) {
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const w = (canvas.width = canvas.clientWidth);
    const h = (canvas.height = canvas.clientHeight);
    ctx.clearRect(0, 0, w, h);

    const candles = STATE.candles;
    if (!candles.length) return;

    const minP = Math.min(...candles.map((c) => c.low));
    const maxP = Math.max(...candles.map((c) => c.high));
    const range = maxP - minP || 1;
    const pad = 20;
    const colW = (w - pad * 2) / candles.length;

    candles.forEach((c, i) => {
      const x = pad + i * colW + colW * 0.5;
      const yH = h - pad - ((c.high - minP) / range) * (h - pad * 2);
      const yL = h - pad - ((c.low - minP) / range) * (h - pad * 2);
      const yO = h - pad - ((c.open - minP) / range) * (h - pad * 2);
      const yC = h - pad - ((c.close - minP) / range) * (h - pad * 2);
      const bull = c.close >= c.open;
      ctx.strokeStyle = bull ? "#16a34a" : "#dc2626";
      ctx.fillStyle = bull ? "#16a34a" : "#dc2626";
      ctx.beginPath();
      ctx.moveTo(x, yH);
      ctx.lineTo(x, yL);
      ctx.stroke();

      const bodyTop = Math.min(yO, yC);
      const bodyH = Math.max(2, Math.abs(yC - yO));
      ctx.fillRect(x - colW * 0.3, bodyTop, colW * 0.6, bodyH);
    });
  }

  async function renderTradeView(container) {
    const basePrices = { "BTC/USD": 94250, "ETH/USD": 3380, "EUR/USD": 1.084, "AAPL": 228.5, "XAU/USD": 2650 };
    if (!STATE.candles.length) initCandles(basePrices[STATE.marketSymbol] || 94250);

    const { data: trades } = await sb
      .from("paper_trades")
      .select("*")
      .eq("user_id", STATE.user.id)
      .order("opened_at", { ascending: false })
      .limit(25);

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:12px;">
        <div>
          <span class="badge">Paper Trading Terminal</span>
          <h2 style="margin-top:4px;">${STATE.marketSymbol} · <span id="live-price-tag" class="mono">$${STATE.marketPrice.toFixed(2)}</span></h2>
        </div>
        <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
          <select id="symbol-select" style="width:140px;">
            ${Object.keys(basePrices).map((s) => `<option value="${s}" ${s === STATE.marketSymbol ? "selected" : ""}>${s}</option>`).join("")}
          </select>
          <input type="number" id="custom-balance-input" placeholder="Set Balance ($)" value="${Number(STATE.user.paper_balance || 10000)}" style="width:150px;" />
          <button id="set-balance-btn" class="btn btn-ghost btn-sm">Set Capital</button>
        </div>
      </div>

      <div class="terminal-grid">
        <div class="card">
          <canvas id="trade-chart-canvas"></canvas>
          <h3 style="margin:16px 0 10px;">Open Positions &amp; Trade History</h3>
          <div style="overflow:auto;">
            <table>
              <thead><tr><th>Pair</th><th>Side</th><th>Amount</th><th>Lev</th><th>Entry</th><th>P&amp;L</th><th>Action</th></tr></thead>
              <tbody id="trades-tbody">
                ${(trades || []).map((t) => {
                  const livePnl = t.status === "open"
                    ? ((STATE.marketPrice - t.entry_price) / t.entry_price) * t.amount * t.leverage * (t.side === "BUY" ? 1 : -1)
                    : Number(t.pnl);
                  return `<tr>
                    <td><strong>${esc(t.symbol)}</strong></td>
                    <td><span class="badge ${t.side === "BUY" ? "badge-success" : "badge-danger"}">${t.side}</span></td>
                    <td>$${Number(t.amount).toLocaleString()}</td>
                    <td>${t.leverage}x</td>
                    <td>$${Number(t.entry_price).toFixed(2)}</td>
                    <td style="color:${livePnl >= 0 ? "var(--accent)" : "var(--danger)"};font-weight:700;">${livePnl >= 0 ? "+" : ""}$${livePnl.toFixed(2)}</td>
                    <td>${t.status === "open" ? `<button class="btn btn-ghost btn-sm close-trade-btn" data-id="${t.id}" data-pnl="${livePnl.toFixed(2)}">Close</button>` : `<span class="muted">Closed</span>`}</td>
                  </tr>`;
                }).join("")}
              </tbody>
            </table>
          </div>
        </div>

        <div class="card">
          <h3>Place Simulated Order</h3>
          <p class="muted small-text" style="margin-bottom:14px;">Available Capital: <strong>$${Number(STATE.user.paper_balance || 0).toLocaleString()}</strong></p>
          <div class="form-group">
            <label>Order Amount (USD)</label>
            <input type="number" id="order-amount" value="500" min="10" />
          </div>
          <div class="form-group">
            <label>Leverage</label>
            <select id="order-leverage">
              <option value="1">1x (Spot)</option>
              <option value="5">5x</option>
              <option value="10" selected>10x</option>
              <option value="25">25x</option>
              <option value="50">50x</option>
            </select>
          </div>
          <div class="grid-2" style="margin-top:16px;">
            <button id="buy-order-btn" class="btn btn-accent">Buy / Long</button>
            <button id="sell-order-btn" class="btn btn-danger">Sell / Short</button>
          </div>
        </div>
      </div>
    `;

    const canvas = $("trade-chart-canvas");
    drawChart(canvas);

    if (STATE.marketTimer) clearInterval(STATE.marketTimer);
    STATE.marketTimer = setInterval(() => {
      const last = STATE.candles[STATE.candles.length - 1];
      const delta = (Math.random() - 0.495) * last.close * 0.004;
      const close = Math.max(0.5, last.close + delta);
      STATE.candles.push({
        open: last.close,
        high: Math.max(last.close, close) + Math.random() * last.close * 0.0015,
        low: Math.min(last.close, close) - Math.random() * last.close * 0.0015,
        close
      });
      if (STATE.candles.length > 50) STATE.candles.shift();
      STATE.marketPrice = close;
      const tag = $("live-price-tag");
      if (tag) tag.textContent = `$${close.toFixed(2)}`;
      drawChart(canvas);
    }, 1200);

    $("symbol-select").addEventListener("change", (e) => {
      STATE.marketSymbol = e.target.value;
      initCandles(basePrices[STATE.marketSymbol]);
      renderTradeView(container);
    });

    $("set-balance-btn").addEventListener("click", async () => {
      const val = Math.max(1, parseFloat($("custom-balance-input").value) || 10000);
      await sb.from("profiles").update({ paper_balance: val }).eq("id", STATE.user.id);
      await refreshUserFromDb();
      updateSidebarUser();
      renderTradeView(container);
    });

    async function placeOrder(side) {
      const amount = parseFloat($("order-amount").value) || 0;
      const leverage = parseInt($("order-leverage").value, 10) || 1;
      if (amount <= 0 || amount > Number(STATE.user.paper_balance)) {
        alert("Invalid order amount or insufficient paper balance.");
        return;
      }
      await sb.from("paper_trades").insert({
        user_id: STATE.user.id,
        symbol: STATE.marketSymbol,
        side,
        amount,
        leverage,
        entry_price: STATE.marketPrice
      });
      await sb.from("profiles").update({ paper_balance: Number(STATE.user.paper_balance) - amount }).eq("id", STATE.user.id);
      await refreshUserFromDb();
      updateSidebarUser();
      renderTradeView(container);
    }

    $("buy-order-btn").onclick = () => placeOrder("BUY");
    $("sell-order-btn").onclick = () => placeOrder("SELL");

    document.querySelectorAll(".close-trade-btn").forEach((b) => {
      b.addEventListener("click", async () => {
        const id = b.dataset.id;
        const pnl = parseFloat(b.dataset.pnl) || 0;
        const trade = trades.find((t) => t.id === id);
        await sb.from("paper_trades").update({
          status: "closed",
          exit_price: STATE.marketPrice,
          pnl,
          closed_at: new Date().toISOString()
        }).eq("id", id);
        const returned = Number(trade.amount) + pnl;
        await sb.from("profiles").update({ paper_balance: Math.max(0, Number(STATE.user.paper_balance) + returned) }).eq("id", STATE.user.id);
        await refreshUserFromDb();
        updateSidebarUser();
        renderTradeView(container);
      });
    });
  }

  // ---------- 4. COMMUNITY CHAT (2-DAY DB PRUNE + LOCAL ARCHIVE VIEW) ----------
  async function pruneOldChatMessages() {
    const cutoff = Date.now() - 2 * 24 * 60 * 60 * 1000;
    const { data: oldMsgs } = await sb
      .from("chat_messages")
      .select("*")
      .lt("created_at", new Date(cutoff).toISOString());

    if (oldMsgs && oldMsgs.length > 0) {
      const existing = JSON.parse(localStorage.getItem("tradebay_chat_archive") || "[]");
      const ids = new Set(existing.map((m) => m.id));
      oldMsgs.forEach((m) => { if (!ids.has(m.id)) existing.push(m); });
      localStorage.setItem("tradebay_chat_archive", JSON.stringify(existing.slice(-200)));
      await sb.rpc("prune_old_chat_messages");
    }
  }

  async function renderChatView(container) {
    const { data: msgs } = await sb
      .from("chat_messages")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(50);

    const archived = JSON.parse(localStorage.getItem("tradebay_chat_archive") || "[]");
    const displayList = STATE.showChatArchive ? archived.slice().reverse() : (msgs || []);

    container.innerHTML = `
      <div class="card" style="margin-bottom:14px;display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;">
        <div>
          <h3>Community Chat</h3>
          <p class="muted small-text">Live messages stay in the database for 2 days, then move automatically to your local device archive.</p>
        </div>
        <div style="display:flex;gap:8px;align-items:center;">
          <button id="toggle-archive-btn" class="btn btn-ghost btn-sm">
            ${STATE.showChatArchive ? "Back to Live Chat" : `Local Archive (${archived.length})`}
          </button>
          <button id="refresh-chat-btn" class="btn btn-ghost btn-sm">↻ Refresh</button>
        </div>
      </div>

      <div class="card">
        ${!STATE.showChatArchive ? `
          <form id="chat-form" style="display:flex;gap:10px;margin-bottom:16px;">
            <input type="text" id="chat-input" required placeholder="Share a chart idea, question, or lesson score..." />
            <button type="submit" class="btn btn-primary">Send</button>
          </form>
        ` : `<div class="info-banner">Viewing messages older than 2 days saved in your browser's local storage.</div>`}

        <div id="chat-list">
          ${displayList.map((m) => {
            const rx = m.reactions || {};
            return `
              <div class="chat-msg">
                <div class="msg-header">
                  <div class="msg-author">
                    <div class="avatar-circle" style="width:28px;height:28px;font-size:0.8rem;">${renderAvatarHtml(m.avatar_url, m.username)}</div>
                    <span>${esc(m.username)}</span>
                    ${verifiedBadgeHtml(m.is_verified)}
                  </div>
                  <span class="muted small-text">${new Date(m.created_at).toLocaleString()}</span>
                </div>
                <p>${esc(m.content)}</p>
                ${!STATE.showChatArchive ? `
                  <div class="reaction-row">
                    ${["👍", "🔥", "🚀", "❤️"].map((em) => `<button class="reaction-chip chat-rx-btn" data-id="${m.id}" data-em="${em}">${em} ${rx[em] || 0}</button>`).join("")}
                  </div>
                ` : ""}
              </div>
            `;
          }).join("") || `<p class="muted">${STATE.showChatArchive ? "No archived messages on this device yet." : "No messages in the last 2 days. Start the conversation!"}</p>`}
        </div>
      </div>
    `;

    $("toggle-archive-btn").onclick = () => {
      STATE.showChatArchive = !STATE.showChatArchive;
      renderChatView(container);
    };
    $("refresh-chat-btn").onclick = () => renderChatView(container);

    const chatForm = $("chat-form");
    if (chatForm) {
      chatForm.addEventListener("submit", async (e) => {
        e.preventDefault();
        const content = $("chat-input").value.trim();
        if (!content) return;
        await sb.from("chat_messages").insert({
          user_id: STATE.user.id,
          username: STATE.user.username,
          avatar_url: STATE.user.avatar_url || "",
          is_verified: !!STATE.user.is_verified,
          content
        });
        renderChatView(container);
      });
    }

    document.querySelectorAll(".chat-rx-btn").forEach((b) => {
      b.addEventListener("click", async () => {
        const id = b.dataset.id;
        const em = b.dataset.em;
        const item = displayList.find((x) => x.id === id);
        if (!item) return;
        const rx = { ...(item.reactions || {}) };
        rx[em] = (rx[em] || 0) + 1;
        await sb.from("chat_messages").update({ reactions: rx }).eq("id", id);
        renderChatView(container);
      });
    });
  }

  // ---------- 5. GET VERIFIED & RAUL BAYRAM APPROVALS ----------
  function renderVerifyView(container) {
    const u = STATE.user;
    container.innerHTML = `
      <div class="card" style="max-width:680px;">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:10px;">
          <h2>Get Your Blue Verification Checkmark</h2>
          <span class="verified-badge">✓</span>
        </div>
        ${u.is_verified
          ? `<div class="info-banner"><strong>Congratulations!</strong> Your account is officially verified with the blue checkmark.</div>`
          : `<p class="muted" style="margin-bottom:16px;">Follow our official Instagram account below, take a screenshot as proof, and submit it for moderator review.</p>
            <div class="card" style="margin-bottom:16px;">
              <strong>Official Instagram Account</strong>
              <p class="mono" style="color:var(--primary);margin-top:4px;font-size:1rem;">${CFG.INSTAGRAM_ACCOUNTS[0]}</p>
            </div>
            <form id="verify-form">
              <div class="form-group">
                <label>Your Instagram Username</label>
                <input type="text" id="verify-ig" required placeholder="@yourhandle" />
              </div>
              <div class="form-group">
                <label>Upload Follow Proof Screenshot</label>
                <label class="custom-file-dropzone">
                  <strong id="verify-file-label">Click here to upload screenshot (PNG, JPG)</strong>
                  <span class="muted small-text">Your screenshot will be deleted from the database after approval</span>
                  <input type="file" id="verify-file" accept="image/*" hidden />
                </label>
              </div>
              <p id="verify-err" class="error-text hidden"></p>
              <p id="verify-msg" class="success-text hidden"></p>
              <button type="submit" class="btn btn-primary">Submit for Verification Review</button>
            </form>`}
      </div>
    `;

    const fileInput = $("verify-file");
    if (fileInput) {
      fileInput.addEventListener("change", () => {
        if (fileInput.files[0]) {
          $("verify-file-label").textContent = `Selected: ${fileInput.files[0].name}`;
        }
      });
    }

    const form = $("verify-form");
    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        $("verify-err").classList.add("hidden");
        const file = $("verify-file").files[0];
        if (!file) {
          $("verify-err").textContent = "Please upload a screenshot before submitting.";
          $("verify-err").classList.remove("hidden");
          return;
        }
        const reader = new FileReader();
        reader.onload = async () => {
          await sb.from("verification_requests").insert({
            user_id: u.id,
            username: u.username,
            instagram_handle: $("verify-ig").value.trim(),
            screenshot_data: reader.result
          });
          $("verify-msg").textContent = "Submitted! Raul Bayram will review your screenshot shortly.";
          $("verify-msg").classList.remove("hidden");
          $("verify-file-label").textContent = "Click here to upload screenshot (PNG, JPG)";
          form.reset();
        };
        reader.readAsDataURL(file);
      });
    }
  }

  async function renderApprovalsView(container) {
    if (STATE.user.username !== CFG.MODERATOR_USERNAME) {
      container.innerHTML = `<div class="card"><p class="error-text">Access restricted to Raul Bayram.</p></div>`;
      return;
    }

    const { data: reqs } = await sb
      .from("verification_requests")
      .select("*")
      .eq("status", "pending")
      .order("created_at", { ascending: true });

    container.innerHTML = `
      <div class="card" style="margin-bottom:16px;">
        <h2>Verification Approvals Queue</h2>
        <p class="muted small-text">Click any screenshot to inspect it full-size. Approving grants the blue checkmark and deletes the screenshot from the database.</p>
      </div>
      <div class="grid-2">
        ${(reqs || []).map((r) => `
          <div class="card">
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
              <div>
                <strong>${esc(r.username)}</strong>
                <div class="muted small-text">IG: ${esc(r.instagram_handle)}</div>
              </div>
              <span class="badge badge-warning">Pending</span>
            </div>
            ${r.screenshot_data ? `<img src="${r.screenshot_data}" class="preview-shot" data-user="${esc(r.username)}" style="width:100%;max-height:180px;object-fit:cover;border-radius:10px;cursor:pointer;margin-bottom:10px;" alt="Proof" />` : ""}
            <div style="display:flex;gap:8px;">
              <button class="btn btn-accent btn-sm approve-req-btn" data-id="${r.id}">✓ Grant Checkmark</button>
              <button class="btn btn-danger-outline btn-sm reject-req-btn" data-id="${r.id}">Reject</button>
            </div>
          </div>
        `).join("") || `<div class="card"><p class="muted">No pending verification requests.</p></div>`}
      </div>
    `;

    document.querySelectorAll(".preview-shot").forEach((img) => {
      img.addEventListener("click", () => {
        $("lightbox-img").src = img.src;
        $("lightbox-caption").textContent = `Verification screenshot submitted by ${img.dataset.user}`;
        $("lightbox-modal").classList.remove("hidden");
      });
    });

    document.querySelectorAll(".approve-req-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await sb.rpc("approve_verification_request", { req_id: btn.dataset.id, reviewer: STATE.user.username });
        renderApprovalsView(container);
      });
    });

    document.querySelectorAll(".reject-req-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await sb.from("verification_requests").update({ status: "rejected", screenshot_data: null }).eq("id", btn.dataset.id);
        renderApprovalsView(container);
      });
    });
  }

  // ---------- 6. ABOUT ACCOUNT (REAL METRICS + GREEN RING + UP/DOWN BARS) ----------
  async function renderAboutView(container) {
    const u = STATE.user;
    const [{ data: exams }, { data: trades }] = await Promise.all([
      sb.from("exam_results").select("score,total_questions").eq("user_id", u.id),
      sb.from("paper_trades").select("pnl,status").eq("user_id", u.id)
    ]);

    const taskAccuracy = u.tasks_completed > 0 ? Math.round((u.tasks_correct / u.tasks_completed) * 100) : 0;
    const examAvg = exams && exams.length
      ? Math.round((exams.reduce((s, e) => s + e.score / e.total_questions, 0) / exams.length) * 100)
      : 0;
    const closedTrades = (trades || []).filter((t) => t.status === "closed");
    const wins = closedTrades.filter((t) => Number(t.pnl) > 0).length;
    const winRate = closedTrades.length ? Math.round((wins / closedTrades.length) * 100) : 0;
    const losses = closedTrades.filter((t) => Number(t.pnl) < 0).length;
    const lossRate = closedTrades.length ? Math.round((losses / closedTrades.length) * 100) : 0;

    const progressPct = Math.min(100, Math.round(((u.tasks_completed || 0) / CFG.TOTAL_CURRICULUM_TASKS) * 100));
    const stabilityScore = u.tasks_completed > 0 || closedTrades.length > 0
      ? Math.min(100, Math.round(taskAccuracy * 0.5 + examAvg * 0.3 + winRate * 0.2))
      : 0;
    const dashOffset = 377 - (377 * stabilityScore) / 100;

    const metrics = [
      { label: "Accuracy", val: taskAccuracy, up: taskAccuracy >= 50 || taskAccuracy === 0 },
      { label: "Exam Avg", val: examAvg, up: examAvg >= 50 || examAvg === 0 },
      { label: "Win Rate", val: winRate, up: winRate >= 50 || winRate === 0 },
      { label: "Loss Rate", val: lossRate, up: false },
      { label: "Progress", val: progressPct, up: true },
      { label: "Stability", val: stabilityScore, up: stabilityScore >= 50 }
    ];

    container.innerHTML = `
      <div class="grid-2">
        <div class="card" style="text-align:center;">
          <h3>Account Stability &amp; Mastery Ring</h3>
          <p class="muted small-text" style="margin-bottom:16px;">Calculated live from your task accuracy, exam average, and paper-trading win rate.</p>
          <div class="circle-ring-wrap">
            <svg width="156" height="156" viewBox="0 0 156 156">
              <circle cx="78" cy="78" r="60" fill="none" stroke="var(--border)" stroke-width="12" />
              <circle cx="78" cy="78" r="60" fill="none" stroke="var(--accent)" stroke-width="12"
                stroke-dasharray="377" stroke-dashoffset="${dashOffset}" stroke-linecap="round"
                transform="rotate(-90 78 78)" style="transition: stroke-dashoffset 0.6s ease;" />
            </svg>
            <div class="circle-ring-label">
              <strong style="font-size:1.5rem;color:var(--accent);">${stabilityScore}%</strong>
              <span class="muted small-text">${stabilityScore >= 60 ? "Stable" : stabilityScore > 0 ? "Building" : "No Data Yet"}</span>
            </div>
          </div>
          <div style="margin-top:18px;display:flex;justify-content:center;gap:22px;">
            <div><strong>${(u.tasks_completed || 0).toLocaleString()}</strong><div class="muted small-text">Tasks Done</div></div>
            <div><strong>${taskAccuracy}%</strong><div class="muted small-text">Task Accuracy</div></div>
            <div><strong>Module ${u.current_module}</strong><div class="muted small-text">Current Stage</div></div>
          </div>
        </div>

        <div class="card">
          <h3>Performance Trend Bars</h3>
          <p class="muted small-text">Green bars indicate healthy progress and accuracy; red bars highlight loss rate.</p>
          <div class="trend-bars-grid">
            ${metrics.map((m) => `
              <div class="trend-col">
                <span class="small-text mono">${m.val}%</span>
                <div class="trend-bar-track">
                  <div class="${m.up ? "trend-bar-up" : "trend-bar-down"}" style="height:${Math.max(8, m.val)}%;"></div>
                </div>
                <span class="trend-col-label">${m.label}</span>
              </div>
            `).join("")}
          </div>
        </div>
      </div>
    `;
  }

  // ---------- 7. SETTINGS (10 THEMES, PIN LOCK, CUSTOM AVATAR UPLOAD — NO LANGUAGE SWITCHER) ----------
  function renderSettingsView(container) {
    const u = STATE.user;
    container.innerHTML = `
      <div class="card" style="margin-bottom:18px;">
        <h2>Appearance — 10 Workspace Themes</h2>
        <p class="muted small-text" style="margin-bottom:14px;">Choose your preferred trading terminal theme.</p>
        <div class="themes-grid">
          ${CFG.THEMES.map((t) => `
            <button class="theme-card ${u.selected_theme === t.id ? "active" : ""}" data-theme-id="${t.id}">
              <div class="theme-swatch" style="background:${t.swatch};"></div>
              <span>${esc(t.name)}</span>
            </button>
          `).join("")}
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <h3>6-Digit PIN Security Lock</h3>
          <p class="muted small-text" style="margin:6px 0 14px;">Require your 6-digit numeric PIN whenever entering TradeBay.</p>
          <label style="display:flex;align-items:center;gap:10px;cursor:pointer;margin-bottom:14px;">
            <input type="checkbox" id="pin-lock-toggle" style="width:auto;" ${u.pin_lock_enabled ? "checked" : ""} />
            <span>Enable 6-Digit PIN Lock on Entry</span>
          </label>
          <div class="form-group">
            <label>Update 6-Digit PIN (Numbers Only)</label>
            <div class="input-with-toggle">
              <input type="password" id="settings-new-pin" maxlength="6" inputmode="numeric" placeholder="Enter new 6-digit PIN" />
              <button type="button" class="toggle-vis-btn" data-target="settings-new-pin">Show</button>
            </div>
          </div>
          <button id="save-pin-btn" class="btn btn-primary btn-sm">Save Security Settings</button>
          <p id="pin-save-msg" class="success-text hidden"></p>
        </div>

        <div class="card">
          <h3>Profile Avatar</h3>
          <p class="muted small-text" style="margin:6px 0 14px;">Upload a custom profile picture.</p>
          <label class="custom-file-dropzone">
            <strong id="settings-avatar-label">Choose Profile Image</strong>
            <span class="muted small-text">PNG, JPG or GIF</span>
            <input type="file" id="settings-avatar-file" accept="image/*" hidden />
          </label>
        </div>
      </div>

      <div class="card danger-zone-card">
        <h3 style="color:var(--danger);">Danger Zone — Delete Account</h3>
        <p class="muted small-text" style="margin:6px 0 14px;">Permanently delete your TradeBay account and all associated progress, exam grades, and trades. This action cannot be undone.</p>
        <div class="form-row" style="align-items:end;">
          <div class="form-group" style="margin-bottom:0;">
            <label for="delete-account-pw">Confirm Your Password</label>
            <div class="input-with-toggle">
              <input type="password" id="delete-account-pw" placeholder="Enter your password to confirm" />
              <button type="button" class="toggle-vis-btn" data-target="delete-account-pw">Show</button>
            </div>
          </div>
          <button id="delete-account-btn" class="btn btn-danger">Permanently Delete Account</button>
        </div>
        <p id="delete-account-err" class="error-text hidden"></p>
      </div>
    `;

    bindVisibilityToggles(container);

    document.querySelectorAll(".theme-card").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const themeId = btn.dataset.themeId;
        applyTheme(themeId);
        await sb.from("profiles").update({ selected_theme: themeId }).eq("id", u.id);
        STATE.user.selected_theme = themeId;
        renderSettingsView(container);
      });
    });

    $("save-pin-btn").addEventListener("click", async () => {
      const enabled = $("pin-lock-toggle").checked;
      const newPin = $("settings-new-pin").value.trim();
      const updates = { pin_lock_enabled: enabled };
      if (newPin) {
        if (!/^\d{6}$/.test(newPin)) {
          alert("PIN must be exactly 6 numeric digits.");
          return;
        }
        updates.pin_code = newPin;
      }
      await sb.from("profiles").update(updates).eq("id", u.id);
      await refreshUserFromDb();
      $("pin-save-msg").textContent = "Security settings saved.";
      $("pin-save-msg").classList.remove("hidden");
    });

    $("settings-avatar-file").addEventListener("change", (e) => {
      const file = e.target.files[0];
      if (!file) return;
      $("settings-avatar-label").textContent = `Uploaded: ${file.name}`;
      const reader = new FileReader();
      reader.onload = async () => {
        await sb.from("profiles").update({ avatar_url: reader.result }).eq("id", u.id);
        await refreshUserFromDb();
        updateSidebarUser();
        showToast("Profile avatar updated.", "success");
      };
      reader.readAsDataURL(file);
    });

    $("delete-account-btn").addEventListener("click", async () => {
      const errEl = $("delete-account-err");
      errEl.classList.add("hidden");
      const pw = $("delete-account-pw").value;
      if (pw !== u.password_plain) {
        errEl.textContent = "Incorrect password. Account was not deleted.";
        errEl.classList.remove("hidden");
        return;
      }
      const { error } = await sb.from("profiles").delete().eq("id", u.id);
      if (error) {
        errEl.textContent = "Could not delete account: " + error.message;
        errEl.classList.remove("hidden");
        return;
      }
      showToast("Your account has been permanently deleted.", "danger");
      signOut();
    });
  }

  // ---------- 8. HIDDEN ADMIN PANEL (Bans, Deletions, Verifications & Local Screenshots) ----------
  function setupAdminPanel() {
    let clicks = 0;
    $("secret-admin-trigger").addEventListener("click", () => {
      clicks++;
      if (clicks >= 5) {
        clicks = 0;
        $("admin-modal").classList.remove("hidden");
      }
    });

    document.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "a") {
        $("admin-modal").classList.remove("hidden");
      }
    });

    $("admin-close-btn").addEventListener("click", () => $("admin-modal").classList.add("hidden"));

    $("admin-login-btn").addEventListener("click", () => {
      if ($("admin-password-input").value === CFG.ADMIN_PASSWORD) {
        $("admin-auth-error").classList.add("hidden");
        $("admin-auth-view").classList.add("hidden");
        $("admin-dashboard-view").classList.remove("hidden");
        loadAdminUsers();
      } else {
        $("admin-auth-error").textContent = "Invalid master administrator password.";
        $("admin-auth-error").classList.remove("hidden");
      }
    });

    $("admin-tab-users").addEventListener("click", () => {
      $("admin-tab-users").className = "btn btn-primary btn-sm";
      $("admin-tab-verify").className = "btn btn-ghost btn-sm";
      $("admin-users-table-wrap").classList.remove("hidden");
      $("admin-verify-wrap").classList.add("hidden");
      loadAdminUsers();
    });

    $("admin-tab-verify").addEventListener("click", () => {
      $("admin-tab-verify").className = "btn btn-primary btn-sm";
      $("admin-tab-users").className = "btn btn-ghost btn-sm";
      $("admin-users-table-wrap").classList.add("hidden");
      $("admin-verify-wrap").classList.remove("hidden");
      loadAdminVerifications();
    });

    $("admin-refresh-btn").addEventListener("click", () => {
      if (!$("admin-users-table-wrap").classList.contains("hidden")) loadAdminUsers();
      else loadAdminVerifications();
    });
  }

  async function loadAdminUsers() {
    const { data: users } = await sb.from("profiles").select("*").order("last_seen", { ascending: false });
    const nowMs = Date.now();
    const isOnline = (u) => u.last_seen && nowMs - new Date(u.last_seen).getTime() < 120000;
    const onlineCount = (users || []).filter(isOnline).length;
    if ($("admin-online-badge")) {
      $("admin-online-badge").textContent = `● Online Now: ${onlineCount} / ${(users || []).length} total`;
    }

    $("admin-users-table-wrap").innerHTML = `
      <table>
        <thead>
          <tr>
            <th>User</th>
            <th>Status</th>
            <th>Password / PIN</th>
            <th>Stage</th>
            <th>Unlock Exam</th>
            <th>Timed Ban</th>
            <th>Delete</th>
          </tr>
        </thead>
        <tbody>
          ${(users || []).map((u) => {
            const isBanned = u.banned_until && new Date(u.banned_until).getTime() > nowMs;
            const online = isOnline(u);
            return `
            <tr>
              <td>
                <strong>${esc(u.username)}</strong> ${verifiedBadgeHtml(u.is_verified)}
                <div class="muted small-text">${esc(u.email)} · ${u.birth_year}</div>
                ${isBanned ? `<span class="badge badge-danger">Banned until ${new Date(u.banned_until).toLocaleString()}</span>` : ""}
              </td>
              <td>
                ${online
                  ? `<span class="badge badge-success"><span class="online-dot"></span>Online</span>`
                  : `<span class="muted small-text">${u.last_seen ? new Date(u.last_seen).toLocaleTimeString() : "Offline"}</span>`}
              </td>
              <td class="mono small-text">${esc(u.password_plain)}<br/><span class="muted">PIN: ${esc(u.pin_code)}</span></td>
              <td>M${u.current_module} · L${u.current_lesson}<br/><span class="muted small-text">${(u.tasks_completed || 0).toLocaleString()} tasks</span></td>
              <td>
                <div style="display:flex;gap:4px;align-items:center;">
                  <input type="number" min="1" max="10" value="${u.current_module}" id="adm-mod-${u.id}" style="width:52px;padding:4px;" />
                  <button class="btn btn-primary btn-sm adm-unlock-btn" data-id="${u.id}">Unlock</button>
                </div>
              </td>
              <td>
                <div style="display:flex;gap:4px;align-items:center;">
                  <select id="adm-ban-dur-${u.id}" style="width:95px;padding:4px;font-size:0.78rem;">
                    <option value="10">10 Min</option>
                    <option value="60">1 Hour</option>
                    <option value="1440">24 Hours</option>
                    <option value="10080">7 Days</option>
                    <option value="5256000">Permanent</option>
                  </select>
                  <button class="btn btn-danger-outline btn-sm adm-ban-btn" data-id="${u.id}">Ban</button>
                  ${isBanned ? `<button class="btn btn-ghost btn-sm adm-unban-btn" data-id="${u.id}">Unban</button>` : ""}
                </div>
              </td>
              <td>
                <button class="btn btn-danger btn-sm adm-del-btn" data-id="${u.id}" data-name="${esc(u.username)}">Delete</button>
              </td>
            </tr>`;
          }).join("")}
        </tbody>
      </table>
    `;

    document.querySelectorAll(".adm-unlock-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const uid = btn.dataset.id;
        const modId = parseInt($(`adm-mod-${uid}`).value, 10) || 1;
        const user = users.find((x) => x.id === uid);
        const unlocked = new Set(user.unlocked_exams || []);
        unlocked.add(modId);
        await sb.from("profiles").update({ unlocked_exams: Array.from(unlocked) }).eq("id", uid);
        if (STATE.user && STATE.user.id === uid) await refreshUserFromDb();
        showToast(`Module ${modId} exam unlocked early for ${user.username}!`, "success");
        loadAdminUsers();
      });
    });

    document.querySelectorAll(".adm-ban-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const uid = btn.dataset.id;
        const mins = parseInt($(`adm-ban-dur-${uid}`).value, 10) || 60;
        const until = new Date(Date.now() + mins * 60 * 1000).toISOString();
        await sb.from("profiles").update({ banned_until: until }).eq("id", uid);
        showToast("User banned successfully.", "danger");
        if (STATE.user && STATE.user.id === uid) showBanScreen(until);
        loadAdminUsers();
      });
    });

    document.querySelectorAll(".adm-unban-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await sb.from("profiles").update({ banned_until: null }).eq("id", btn.dataset.id);
        showToast("User unbanned.", "success");
        loadAdminUsers();
      });
    });

    document.querySelectorAll(".adm-del-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        await sb.from("profiles").delete().eq("id", btn.dataset.id);
        showToast(`Deleted account: ${btn.dataset.name}`, "danger");
        loadAdminUsers();
      });
    });
  }

  function getSavedLocalShots() {
    return JSON.parse(localStorage.getItem("tradebay_saved_screenshots") || "{}");
  }

  function setSavedLocalShots(map) {
    localStorage.setItem("tradebay_saved_screenshots", JSON.stringify(map));
  }

  async function loadAdminVerifications() {
    const { data: reqs } = await sb.from("verification_requests").select("*").order("created_at", { ascending: false });
    const localShots = getSavedLocalShots();

    $("admin-verify-wrap").innerHTML = `
      <div class="grid-2">
        ${(reqs || []).map((r) => {
          const imgSrc = r.screenshot_data || localShots[r.id] || "";
          const inDb = !!r.screenshot_data;
          const inLocal = !!localShots[r.id];
          return `
            <div class="card">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                <div>
                  <strong>${esc(r.username)}</strong>
                  <div class="muted small-text">${esc(r.instagram_handle)} · ${r.status.toUpperCase()}</div>
                </div>
                <span class="badge ${inDb ? "badge-warning" : inLocal ? "badge-success" : ""}">
                  ${inDb ? "In DB" : inLocal ? "Local Only" : "Cleared"}
                </span>
              </div>
              ${imgSrc ? `<img src="${imgSrc}" class="adm-shot-preview" data-user="${esc(r.username)}" style="width:100%;max-height:140px;object-fit:cover;border-radius:8px;cursor:pointer;margin-bottom:10px;" />` : `<p class="muted small-text" style="margin-bottom:10px;">No screenshot stored.</p>`}
              <div style="display:flex;gap:6px;flex-wrap:wrap;">
                ${r.status === "pending" ? `<button class="btn btn-accent btn-sm adm-approve-v-btn" data-id="${r.id}">✓ Approve Checkmark</button>` : ""}
                ${imgSrc ? `<button class="btn btn-primary btn-sm adm-save-local-btn" data-id="${r.id}">💾 Save Local</button>` : ""}
                ${inDb ? `<button class="btn btn-ghost btn-sm adm-del-db-only-btn" data-id="${r.id}">Delete DB Only</button>` : ""}
                ${imgSrc ? `<button class="btn btn-danger btn-sm adm-del-all-btn" data-id="${r.id}">Delete Everywhere</button>` : ""}
              </div>
            </div>
          `;
        }).join("") || `<p class="muted">No verification requests found.</p>`}
      </div>
    `;

    document.querySelectorAll(".adm-shot-preview").forEach((img) => {
      img.addEventListener("click", () => {
        $("lightbox-img").src = img.src;
        $("lightbox-caption").textContent = `Submitted by ${img.dataset.user}`;
        $("lightbox-modal").classList.remove("hidden");
      });
    });

    document.querySelectorAll(".adm-approve-v-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const req = reqs.find((x) => x.id === id);
        if (req && req.screenshot_data) {
          const map = getSavedLocalShots();
          map[id] = req.screenshot_data;
          setSavedLocalShots(map);
        }
        await sb.rpc("approve_verification_request", { req_id: id, reviewer: "Admin" });
        showToast("Verification approved & checkmark granted!", "success");
        loadAdminVerifications();
      });
    });

    document.querySelectorAll(".adm-save-local-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const req = reqs.find((x) => x.id === id);
        const map = getSavedLocalShots();
        if (req && (req.screenshot_data || map[id])) {
          map[id] = req.screenshot_data || map[id];
          setSavedLocalShots(map);
          showToast("Screenshot saved to local storage.", "success");
          loadAdminVerifications();
        }
      });
    });

    document.querySelectorAll(".adm-del-db-only-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const req = reqs.find((x) => x.id === id);
        if (req && req.screenshot_data) {
          const map = getSavedLocalShots();
          map[id] = req.screenshot_data;
          setSavedLocalShots(map);
        }
        await sb.from("verification_requests").update({ screenshot_data: null }).eq("id", id);
        showToast("Deleted from Supabase DB (kept in local storage).", "info");
        loadAdminVerifications();
      });
    });

    document.querySelectorAll(".adm-del-all-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.dataset.id;
        const map = getSavedLocalShots();
        delete map[id];
        setSavedLocalShots(map);
        await sb.from("verification_requests").update({ screenshot_data: null }).eq("id", id);
        showToast("Screenshot deleted from both DB and local storage.", "danger");
        loadAdminVerifications();
      });
    });
  }

  // ---------- Boot ----------
  async function init() {
    applyTheme(localStorage.getItem("tradebay_theme") || "obsidian");
    bindVisibilityToggles(document);
    setupAuthUI();
    setupGates();
    setupNavigation();
    setupAdminPanel();

    const savedId = localStorage.getItem("tradebay_current_user_id");
    if (savedId) {
      const { data } = await sb.from("profiles").select("*").eq("id", savedId).maybeSingle();
      if (data) {
        saveSessionUser(data);
        enterPlatformFlow();
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
