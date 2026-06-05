// ============================================================
//  Axiom — Play & Learn STEM
//  Single-file SPA. Real curriculum, real gameplay, polished UX.
// ============================================================

import { TRACKS, RANKS, ACHIEVEMENTS, SEED_TEAM } from "./js/curriculum.js";
import { renderChessView } from "./js/chess.js";
import { renderMonopolyView } from "./js/monopoly.js";
import { renderTetrisView } from "./js/tetris.js";
import { renderMinecraftView } from "./js/minecraft.js?v=4";

// ---------- Constants ----------
const STORAGE_KEY = "axiom.user.v1";
const XP_PER_CHALLENGE = 25;
const FIRST_TRY_BONUS = 15;
const LESSON_BONUS = 60;
const PERFECT_LESSON_BONUS = 40;
const STREAK_BONUS = (s) => Math.min(s, 14) * 2;

// XP curve: cumulative XP to reach level n is 50 * n*(n-1)/2.
function levelFromXp(xp) {
  return Math.max(1, Math.floor((-1 + Math.sqrt(1 + (8 * xp) / 25)) / 2) + 1);
}
function xpForLevel(level) {
  const n = level - 1;
  return (50 * n * (n + 1)) / 2;
}
function xpProgress(xp) {
  const lvl = levelFromXp(xp);
  const cur = xpForLevel(lvl);
  const next = xpForLevel(lvl + 1);
  return { level: lvl, cur, next, into: xp - cur, span: next - cur };
}
function rankFor(level) {
  for (const r of RANKS) {
    if (level >= r.min && level <= r.max) return r;
  }
  return RANKS[0];
}

// ---------- State ----------
const defaultState = () => ({
  name: "",
  org: "",
  role: "learner",
  xp: 0,
  streak: 0,
  lastActiveDate: null,
  completedChallenges: {},
  lessonsCompleted: [],
  perfectLessons: [],
  achievements: [],
  totalChallenges: 0,
  tracksTouched: {},
  tracksCompleted: 0,
  trackProgress: {},
  skillScores: {},
});

let state = load() || defaultState();
let route = "home";
let activeTrackId = null;
let lessonCtx = null;



function load() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
  } catch {
    return null;
  }
}
function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  syncToCloud();
}

let syncTimer = null;
function syncToCloud() {
  clearTimeout(syncTimer);
  syncTimer = setTimeout(async () => {
    if (!state.name) return;
    try {
      await fetch("/.netlify/functions/progress", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          name: state.name,
          org: state.org,
          xp: state.xp,
          streak: state.streak,
          level: levelFromXp(state.xp),
          rank: rankFor(levelFromXp(state.xp)).name,
          tracks: state.trackProgress,
          updated: Date.now(),
        }),
      });
    } catch {
      /* offline-first */
    }
  }, 1200);
}

// ---------- Utilities ----------
const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "class") node.className = v;
    else if (k === "html") node.innerHTML = v;
    else if (k === "text") node.textContent = v;
    else if (k.startsWith("on") && typeof v === "function") node.addEventListener(k.slice(2), v);
    else if (v === true) node.setAttribute(k, "");
    else if (v !== false && v != null) node.setAttribute(k, v);
  }
  for (const c of [].concat(children).filter(Boolean)) {
    node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
  }
  return node;
}

function initials(name) {
  return (name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("") || "?";
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function bumpStreak() {
  const today = todayKey();
  if (state.lastActiveDate === today) return;
  if (!state.lastActiveDate) {
    state.streak = 1;
  } else {
    const last = new Date(state.lastActiveDate);
    const diff = Math.round((new Date(today) - last) / 86400000);
    state.streak = diff === 1 ? state.streak + 1 : 1;
  }
  state.lastActiveDate = today;
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

// Tiny markdown for concept text
function renderMarkdown(src) {
  let s = src;
  s = s.replace(/```(\w+)?\n([\s\S]*?)```/g, (_, _l, code) =>
    `<pre><code>${escapeHtml(code)}</code></pre>`);

  s = s.replace(/((?:^\|.+\|\n)+)/gm, (block) => {
    const rows = block.trim().split("\n").map((r) => r.slice(1, -1).split("|"));
    if (rows.length < 2) return block;
    const head = rows[0];
    const body = rows.slice(2);
    const ths = head.map((h) => `<th>${escapeHtml(h.trim())}</th>`).join("");
    const trs = body.map((r) => `<tr>${r.map((c) => `<td>${escapeHtml(c.trim())}</td>`).join("")}</tr>`).join("");
    return `<table><thead><tr>${ths}</tr></thead><tbody>${trs}</tbody></table>`;
  });

  s = s
    .split(/\n\n+/)
    .map((p) => {
      if (/^\s*<(pre|table|ul|ol|h\d)/i.test(p.trim())) return p;
      return `<p>${p.replace(/\n/g, " ")}</p>`;
    })
    .join("\n");

  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/`([^`]+)`/g, "<code>$1</code>");
  return s;
}

// ---------- Toasts ----------
function toast({ kind = "xp", title, sub, duration = 2600 }) {
  const stack = $("#toastStack");
  const badge = kind === "xp" ? "+XP" : kind === "level" ? "LV" : "★";
  const node = el("div", { class: `toast ${kind}` }, [
    el("div", { class: "badge", text: badge }),
    el("div", {}, [
      el("strong", { text: title || "" }),
      el("small", { text: sub || "" }),
    ]),
  ]);
  stack.appendChild(node);
  setTimeout(() => {
    node.style.transition = "opacity .25s, transform .25s";
    node.style.opacity = "0";
    node.style.transform = "translateY(8px)";
    setTimeout(() => node.remove(), 280);
  }, duration);
}

function celebrate() {
  const wrap = $("#confetti");
  const colors = ["#9d5cff", "#2ff0b0", "#ff5fb0", "#ffd23f", "#38d4ff", "#ff9f43"];
  const N = 120;
  for (let i = 0; i < N; i++) {
    const c = el("span", {});
    c.style.left = `${Math.random() * 100}%`;
    c.style.background = colors[i % colors.length];
    c.style.setProperty("--dx", `${(Math.random() - 0.5) * 200}px`);
    c.style.animationDelay = `${Math.random() * 0.2}s`;
    wrap.appendChild(c);
    setTimeout(() => c.remove(), 1900);
  }
}

// ---------- Auth gate ----------
function authReady() {
  if (state.name) showApp();
  else $("#authOverlay").classList.remove("hidden");

  $("#authSubmit").addEventListener("click", () => {
    const name = $("#authName").value.trim();
    const org = $("#authOrg").value.trim();
    const role = $("#authRole").value;
    if (!name) {
      $("#authName").focus();
      return;
    }
    state.name = name;
    state.org = org || "Independent";
    state.role = role;
    save();
    showApp();
  });

  $("#signOutBtn").addEventListener("click", () => {
    if (!confirm("Sign out and clear local progress?")) return;
    localStorage.removeItem(STORAGE_KEY);
    state = defaultState();
    location.reload();
  });
}

function showApp() {
  $("#authOverlay").classList.add("hidden");
  $("#topbar").hidden = false;
  $("#page").hidden = false;
  $("#userAvatar").textContent = initials(state.name);
  if (state.role === "manager") {
    $$(".admin-only").forEach((b) => (b.hidden = false));
  }
  refreshStreakDisplay();
  navigate("home");
}

// ---------- Routing ----------
function navigate(r) {
  route = r;
  $$(".nav-item").forEach((b) => b.classList.toggle("active", b.dataset.route === r));
  render();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
$$(".nav-item").forEach((b) => b.addEventListener("click", () => navigate(b.dataset.route)));

async function render() {
  const root = $("#page");
  root.innerHTML = "";
  refreshStreakDisplay();
  let view;
  switch (route) {
    case "home": view = renderHome(); break;
    case "tracks": view = renderTracks(); break;
    case "track": view = renderTrackDetail(); break;
    case "profile": view = renderProfile(); break;
    case "team": view = await renderTeam(); break;
    case "chess": view = renderChessView(); break;
    case "monopoly": view = renderMonopolyView(); break;
    case "tetris": view = renderTetrisView(); break;
    case "minecraft": view = renderMinecraftView(); break;
    case "admin": view = await renderAdmin(); break;
    default: view = renderHome();
  }
  root.appendChild(view);
}
function refreshStreakDisplay() {
  $("#streakValue").textContent = state.streak;
}

// ============================================================
//  HOME / DASHBOARD
// ============================================================
function renderHome() {
  const view = el("div", { class: "view" });
  const lvl = xpProgress(state.xp);
  const rank = rankFor(lvl.level);

  view.appendChild(
    el("div", { class: "greeting" }, [
      el("div", {}, [
        el("h1", { text: `Welcome back, ${state.name.split(" ")[0]}.` }),
        el("p", { text: `${state.org} · keep your skills compounding. ${pickPrompt()}` }),
      ]),
      el("div", { class: "badge-row" }, [
        el("span", { class: "rank", text: `${rank.name}${rank.tier ? " " + rank.tier : ""}` }),
      ]),
    ]),
  );

  view.appendChild(renderSummaryGrid(lvl, rank));

  const next = pickNextLesson();
  const layout = el("div", { class: "layout-grid" });

  const left = el("div", { style: "display:grid; gap:24px" });

  if (next) {
    const card = el("div", {
      class: "continue-card",
      onclick: () => openLesson(next.trackId, next.lessonId),
    }, [
      el("div", { class: "continue-icon", html: trackIconSVG(next.track) }),
      el("div", {}, [
        el("div", { class: "eyebrow", text: `Continue · ${next.track.name}` }),
        el("h3", { text: next.lesson.title }),
        el("p", { text: `${next.lesson.minutes} min · ${next.lesson.challenges.length} challenges` }),
      ]),
      el("button", { class: "primary" }, ["Resume →"]),
    ]);
    left.appendChild(card);
  }

  const featured = el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [
      el("h3", { text: "Active learning paths" }),
      el("button", { class: "ghost compact", onclick: () => navigate("tracks") }, ["View all →"]),
    ]),
    renderTrackGrid(),
  ]);
  left.appendChild(featured);
  layout.appendChild(left);

  const right = el("div", { style: "display:grid; gap:24px" });
  right.appendChild(renderLevelCard(lvl, rank));
  right.appendChild(renderDailyCard());
  right.appendChild(renderAchievementsPreview());
  layout.appendChild(right);

  view.appendChild(layout);
  return view;
}

function pickPrompt() {
  const prompts = [
    "Today's habit becomes tomorrow's reflex.",
    "Small reps, real fluency.",
    "One challenge a day adds up.",
    "Quietly compounding.",
  ];
  return prompts[Math.floor(Math.random() * prompts.length)];
}

function renderSummaryGrid(lvl, rank) {
  const totalCompleted = state.lessonsCompleted.length;
  const totalChallenges = TRACKS.reduce(
    (s, t) => s + t.lessons.reduce((s2, l) => s2 + l.challenges.length, 0),
    0,
  );

  const cards = [
    {
      label: "Level",
      value: lvl.level,
      meta: `${rank.name}${rank.tier ? " " + rank.tier : ""}`,
      accent: "#9d5cff",
    },
    {
      label: "Total XP",
      value: state.xp.toLocaleString(),
      meta: `${(lvl.next - state.xp).toLocaleString()} XP to L${lvl.level + 1}`,
      accent: "#2ff0b0",
    },
    {
      label: "Streak",
      value: `${state.streak} day${state.streak === 1 ? "" : "s"}`,
      meta: state.streak >= 7 ? "Habit formed" : "Keep it going",
      accent: "#ffd23f",
    },
    {
      label: "Lessons completed",
      value: `${totalCompleted}`,
      meta: `${state.totalChallenges} of ${totalChallenges} challenges`,
      accent: "#ff5fb0",
    },
  ];

  const grid = el("div", { class: "summary-grid" });
  for (const c of cards) {
    grid.appendChild(
      el("div", { class: "stat-card", style: `--accent:${c.accent}` }, [
        el("div", { class: "stat-label", text: c.label }),
        el("div", { class: "stat-value", text: String(c.value) }),
        el("div", { class: "stat-meta", text: c.meta }),
      ]),
    );
  }
  return grid;
}

function renderLevelCard(lvl, rank) {
  const pct = lvl.span > 0 ? Math.round((lvl.into / lvl.span) * 100) : 100;
  return el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [el("h3", { text: "Level progress" })]),
    el("div", { class: "level-card" }, [
      el("div", { class: "level-row" }, [
        el("div", {}, [
          el("div", { class: "eyebrow", text: "Current level" }),
          el("div", { class: "level-num", text: `Lv. ${lvl.level}` }),
        ]),
        el("div", { class: "rank", text: `${rank.name}${rank.tier ? " · " + rank.tier : ""}` }),
      ]),
      el("div", { class: "xp-text" }, [
        el("span", { text: `${state.xp.toLocaleString()} / ${lvl.next.toLocaleString()} XP` }),
        el("span", { text: `${pct}%` }),
      ]),
      el("div", { class: "bar" }, [el("span", { style: `width:${pct}%` })]),
      el("div", {
        class: "muted",
        style: "font-size:12.5px; margin-top:4px",
        text: `${lvl.next - state.xp} XP to Lv. ${lvl.level + 1}`,
      }),
    ]),
  ]);
}

function renderDailyCard() {
  const all = [];
  for (const t of TRACKS) {
    for (const l of t.lessons) {
      l.challenges.forEach((c, i) =>
        all.push({ track: t, lesson: l, challenge: c, idx: i }),
      );
    }
  }
  const seed = todayKey().split("-").reduce((s, n) => s + parseInt(n, 10), 0);
  const pick = all[seed % all.length];
  const done = !!state.completedChallenges[`${pick.lesson.id}.${pick.idx}`];

  return el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [
      el("h3", { text: "Daily challenge" }),
      el("span", { class: "rank", text: done ? "Solved" : "+50 XP" }),
    ]),
    el("p", { class: "muted", style: "margin:0 0 14px; font-size:13px;", text: `${pick.track.name} — ${pick.lesson.title}` }),
    el("p", {
      style: "margin: 0 0 16px; font-size:14px; color:var(--text-2); line-height:1.5;",
      text: pick.challenge.prompt.length > 140 ? pick.challenge.prompt.slice(0, 140) + "…" : pick.challenge.prompt,
    }),
    el("button", {
      class: "secondary block",
      onclick: () => openLesson(pick.track.id, pick.lesson.id, pick.idx + 1),
    }, [done ? "Practice again" : "Take challenge"]),
  ]);
}

function renderAchievementsPreview() {
  const earned = ACHIEVEMENTS.filter((a) => state.achievements.includes(a.id));
  return el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [
      el("h3", { text: `Achievements · ${earned.length}/${ACHIEVEMENTS.length}` }),
      el("button", { class: "ghost compact", onclick: () => navigate("profile") }, ["See all →"]),
    ]),
    el("div", { class: "achievements" },
      ACHIEVEMENTS.slice(0, 4).map((a) =>
        el("div", { class: "ach-item" + (state.achievements.includes(a.id) ? " done" : "") }, [
          el("div", { class: "ach-icon", text: state.achievements.includes(a.id) ? "★" : "·" }),
          el("div", {}, [
            el("h4", { text: a.title }),
            el("p", { text: a.description }),
          ]),
        ]),
      ),
    ),
  ]);
}

// ============================================================
//  TRACKS
// ============================================================
function renderTracks() {
  const view = el("div", { class: "view" });
  view.appendChild(
    el("div", { class: "greeting" }, [
      el("div", {}, [
        el("h1", { text: "Learning paths" }),
        el("p", { text: "Real STEM skills, broken into focused, game-paced lessons." }),
      ]),
    ]),
  );
  view.appendChild(renderTrackGrid());
  return view;
}

function renderTrackGrid() {
  const grid = el("div", { class: "track-grid" });
  for (const t of TRACKS) {
    const total = t.lessons.length;
    const done = t.lessons.filter((l) => state.lessonsCompleted.includes(l.id)).length;
    const pct = Math.round((done / total) * 100);
    const card = el("div", {
      class: "track-card",
      style: `--accent:${t.accent}`,
      onclick: () => openTrack(t.id),
    }, [
      el("div", { class: "track-glow" }),
      el("div", { class: "track-head" }, [
        el("div", { class: "track-icon", html: trackIconSVG(t) }),
        el("div", {}, [
          el("div", { class: "meta", text: t.discipline }),
          el("h3", { text: t.name }),
        ]),
      ]),
      el("p", { text: t.summary }),
      el("div", { class: "track-foot" }, [
        el("span", { text: `${done} / ${total} lessons` }),
        el("span", { class: "pct", text: `${pct}%` }),
      ]),
      el("div", { class: "bar thin", style: "margin-top:10px" }, [
        el("span", { style: `width:${pct}%; background:linear-gradient(90deg, ${t.accent}, ${shade(t.accent, -20)})` }),
      ]),
    ]);
    grid.appendChild(card);
  }
  return grid;
}

function shade(hex, pct) {
  const c = hex.replace("#", "");
  const n = parseInt(c, 16);
  let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const f = (x) => Math.max(0, Math.min(255, Math.round(x + (pct / 100) * 255)));
  return `#${[f(r), f(g), f(b)].map((x) => x.toString(16).padStart(2, "0")).join("")}`;
}

function openTrack(id) {
  activeTrackId = id;
  navigate("track");
}

function renderTrackDetail() {
  const t = TRACKS.find((x) => x.id === activeTrackId);
  if (!t) return renderTracks();
  const view = el("div", { class: "view" });
  view.appendChild(el("button", { class: "ghost compact", onclick: () => navigate("tracks") }, ["← All paths"]));
  view.appendChild(
    el("div", { class: "track-hero", style: `--accent:${t.accent}` }, [
      el("div", { class: "eyebrow", text: t.discipline }),
      el("h2", { text: t.name }),
      el("p", { text: t.summary }),
    ]),
  );

  const list = el("div", { class: "lesson-list" });
  t.lessons.forEach((l, idx) => {
    const done = state.lessonsCompleted.includes(l.id);
    const completedCount = l.challenges.filter((_, ci) => state.completedChallenges[`${l.id}.${ci}`]).length;
    const item = el("div", {
      class: "lesson-item",
      onclick: () => openLesson(t.id, l.id),
    }, [
      el("div", { class: `lesson-num${done ? " done" : ""}`, text: done ? "✓" : String(idx + 1) }),
      el("div", {}, [
        el("h4", { text: l.title }),
        el("p", { text: `${l.minutes} min · ${l.challenges.length} challenges${completedCount ? ` · ${completedCount} solved` : ""}` }),
      ]),
      el("span", { class: "lesson-tag", text: l.skills.join(" · ") }),
      el("span", { class: "muted", text: done ? "Completed" : completedCount ? "In progress" : "Start" }),
    ]);
    list.appendChild(item);
  });
  view.appendChild(el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [el("h3", { text: "Lessons" })]),
    list,
  ]));

  return view;
}

// ============================================================
//  LESSON MODAL
// ============================================================
function openLesson(trackId, lessonId, startStep = 0) {
  const track = TRACKS.find((t) => t.id === trackId);
  const lesson = track.lessons.find((l) => l.id === lessonId);

  lessonCtx = {
    trackId,
    lessonId,
    track,
    lesson,
    step: startStep,
    correctness: [],
    firstTry: [],
  };

  $("#lessonModal").classList.remove("hidden");
  $("#lessonTrack").textContent = track.name;
  $("#lessonTitle").textContent = lesson.title;
  paintLessonStep();
}

function closeLesson() {
  $("#lessonModal").classList.add("hidden");
  lessonCtx = null;
}

function paintLessonStep() {
  const { lesson, step } = lessonCtx;
  const total = 1 + lesson.challenges.length;
  $("#lessonStep").textContent = `${Math.min(step + 1, total)} / ${total}`;
  $("#lessonBar").style.width = `${Math.round((step / total) * 100)}%`;

  const body = $("#lessonBody");
  body.innerHTML = "";

  if (step === 0) {
    body.appendChild(el("div", { class: "concept", html: renderMarkdown(lesson.concept) }));
  } else {
    const idx = step - 1;
    const challenge = lesson.challenges[idx];
    body.appendChild(renderChallenge(challenge, idx));
  }

  $("#lessonPrev").disabled = step === 0;
  $("#lessonNext").textContent =
    step === total - 1 ? "Finish lesson" : step === 0 ? "Start challenges" : "Next";
}

function renderChallenge(c, idx) {
  const wrap = el("div", { class: "challenge" });
  wrap.appendChild(el("h3", { text: `Challenge ${idx + 1} of ${lessonCtx.lesson.challenges.length}` }));
  wrap.appendChild(el("div", { class: "prompt", text: c.prompt }));

  const feedback = el("div", { class: "feedback" });
  let answered = false;

  const submit = (correct, _userValue, message) => {
    if (answered) return;
    answered = true;
    feedback.classList.add("show", correct ? "correct" : "wrong");
    feedback.innerHTML = `<strong>${correct ? "Correct." : "Not quite."}</strong> ${escapeHtml(message || c.explain || "")}`;
    handleChallengeResult(idx, correct);
  };

  if (c.type === "mcq") {
    const opts = el("div", { class: "options" });
    c.options.forEach((opt, i) => {
      const optEl = el("div", { class: "option" }, [
        el("div", { class: "marker", text: String.fromCharCode(65 + i) }),
        el("div", { text: opt }),
        el("span", { class: "muted", text: "" }),
      ]);
      optEl.addEventListener("click", () => {
        if (answered) return;
        const correct = i === c.answer;
        $$(".option", opts).forEach((o) => o.classList.add("disabled"));
        optEl.classList.add(correct ? "correct" : "wrong");
        if (!correct) {
          $$(".option", opts)[c.answer].classList.add("correct");
        }
        submit(correct);
      });
      opts.appendChild(optEl);
    });
    wrap.appendChild(opts);
  }

  if (c.type === "numeric") {
    const inp = el("input", { class: "numeric-input", type: "text", placeholder: "Your answer", inputmode: "decimal" });
    const btn = el("button", { class: "primary", text: "Check" });
    btn.addEventListener("click", () => {
      const v = parseFloat(inp.value);
      if (Number.isNaN(v)) {
        feedback.classList.add("show", "wrong");
        feedback.innerHTML = `<strong>Enter a number.</strong>`;
        return;
      }
      const ok = Math.abs(v - c.answer) <= (c.tolerance ?? 0.001);
      submit(ok, v, ok ? "" : `Answer was ${c.answer}.`);
    });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") btn.click(); });
    wrap.appendChild(el("div", { class: "run-row" }, [inp, btn]));
  }

  if (c.type === "code") {
    const editor = el("textarea", { class: "code-editor", spellcheck: "false" });
    editor.value = c.starter || "";
    editor.addEventListener("keydown", (e) => {
      if (e.key === "Tab") {
        e.preventDefault();
        const s = editor.selectionStart, t = editor.selectionEnd;
        editor.value = editor.value.slice(0, s) + "  " + editor.value.slice(t);
        editor.selectionStart = editor.selectionEnd = s + 2;
      }
    });
    const meta = el("div", { class: "run-meta", html: `Expected: <code>${escapeHtml(JSON.stringify(c.expected))}</code>` });
    const btn = el("button", { class: "primary", text: "Run code" });
    btn.addEventListener("click", async () => {
      try {
        let result;
        if (c.async) {
          const fn = new Function(`return (async () => { ${editor.value} })();`);
          result = await fn();
        } else {
          const fn = new Function(editor.value);
          result = fn();
        }
        const ok = JSON.stringify(result) === JSON.stringify(c.expected);
        submit(ok, result, ok ? "" : `Got ${JSON.stringify(result)}, expected ${JSON.stringify(c.expected)}.`);
      } catch (err) {
        feedback.classList.add("show", "wrong");
        feedback.innerHTML = `<strong>Runtime error:</strong> ${escapeHtml(String(err.message || err))}`;
      }
    });
    wrap.appendChild(editor);
    wrap.appendChild(el("div", { class: "run-row" }, [meta, btn]));
  }

  if (c.type === "fill") {
    const editor = el("textarea", { class: "code-editor", spellcheck: "false" });
    editor.value = c.snippet;
    const btn = el("button", { class: "primary", text: "Run code" });
    btn.addEventListener("click", () => {
      try {
        const fn = new Function(editor.value);
        const result = fn();
        const ok = JSON.stringify(result) === JSON.stringify(c.expected);
        submit(ok, result, ok ? "" : `Got ${JSON.stringify(result)}, expected ${JSON.stringify(c.expected)}.`);
      } catch (err) {
        feedback.classList.add("show", "wrong");
        feedback.innerHTML = `<strong>Runtime error:</strong> ${escapeHtml(String(err.message || err))}`;
      }
    });
    wrap.appendChild(editor);
    wrap.appendChild(el("div", { class: "run-row" }, [
      el("div", { class: "run-meta", html: `Replace <code>___</code> in the snippet, then run.` }),
      btn,
    ]));
  }

  wrap.appendChild(feedback);
  return wrap;
}

function handleChallengeResult(idx, correct) {
  const { lesson, trackId } = lessonCtx;
  const key = `${lesson.id}.${idx}`;
  const prev = state.completedChallenges[key];

  const wasFirstAttemptThisSession = lessonCtx.correctness[idx] === undefined;

  if (correct && !prev) {
    let xp = XP_PER_CHALLENGE;
    if (wasFirstAttemptThisSession) xp += FIRST_TRY_BONUS;
    xp += STREAK_BONUS(state.streak);
    state.completedChallenges[key] = { firstTry: wasFirstAttemptThisSession, attempts: 1 };
    state.totalChallenges += 1;
    state.tracksTouched[trackId] = true;
    awardXp(xp, "Challenge solved");
  }
  lessonCtx.correctness[idx] = correct;

  recomputeSkillScores();
  recomputeTrackProgress();
  checkAchievements();
  save();
}

function awardXp(amount, label) {
  const before = levelFromXp(state.xp);
  state.xp += amount;
  const after = levelFromXp(state.xp);
  toast({ kind: "xp", title: `+${amount} XP`, sub: label });
  if (after > before) {
    setTimeout(() => {
      toast({ kind: "level", title: `Level up — Lv. ${after}`, sub: rankFor(after).name });
      celebrate();
    }, 600);
  }
  bumpStreak();
}

function recomputeSkillScores() {
  const skill = {};
  for (const t of TRACKS) {
    for (const l of t.lessons) {
      l.challenges.forEach((_, i) => {
        for (const sk of l.skills) {
          skill[sk] = skill[sk] || { total: 0, done: 0 };
          skill[sk].total++;
          if (state.completedChallenges[`${l.id}.${i}`]) skill[sk].done++;
        }
      });
    }
  }
  const out = {};
  for (const [k, v] of Object.entries(skill)) {
    out[k] = v.total ? v.done / v.total : 0;
  }
  state.skillScores = out;
}

function recomputeTrackProgress() {
  const tp = {};
  for (const t of TRACKS) {
    const total = t.lessons.reduce((s, l) => s + l.challenges.length, 0);
    const done = t.lessons.reduce(
      (s, l) => s + l.challenges.filter((_, i) => state.completedChallenges[`${l.id}.${i}`]).length,
      0,
    );
    tp[t.id] = total ? done / total : 0;
  }
  state.trackProgress = tp;

  let completed = 0;
  for (const t of TRACKS) {
    if (t.lessons.every((l) => state.lessonsCompleted.includes(l.id))) completed++;
  }
  state.tracksCompleted = completed;
}

function checkAchievements() {
  const newOnes = [];
  for (const a of ACHIEVEMENTS) {
    if (!state.achievements.includes(a.id) && a.test(state)) {
      state.achievements.push(a.id);
      newOnes.push(a);
    }
  }
  for (const a of newOnes) {
    setTimeout(() => toast({ kind: "ach", title: `Achievement · ${a.title}`, sub: a.description }), 1200);
  }
}

// Lesson modal controls
$("#closeLesson").addEventListener("click", closeLesson);
$("#lessonPrev").addEventListener("click", () => {
  if (lessonCtx?.step > 0) {
    lessonCtx.step--;
    paintLessonStep();
  }
});
$("#lessonNext").addEventListener("click", () => {
  if (!lessonCtx) return;
  const total = 1 + lessonCtx.lesson.challenges.length;
  if (lessonCtx.step < total - 1) {
    lessonCtx.step++;
    paintLessonStep();
  } else {
    finishLesson();
  }
});

function finishLesson() {
  const { lesson, correctness } = lessonCtx;
  const allSolved = lesson.challenges.every((_, i) => state.completedChallenges[`${lesson.id}.${i}`]);
  if (!allSolved) {
    if (!confirm("You haven't solved every challenge in this lesson. Mark complete anyway?")) return;
  }
  if (!state.lessonsCompleted.includes(lesson.id)) {
    state.lessonsCompleted.push(lesson.id);
    awardXp(LESSON_BONUS, `Lesson complete: ${lesson.title}`);
    const wasPerfect = correctness.length === lesson.challenges.length && correctness.every((x) => x === true);
    if (wasPerfect && !state.perfectLessons.includes(lesson.id)) {
      state.perfectLessons.push(lesson.id);
      awardXp(PERFECT_LESSON_BONUS, "Flawless lesson");
    }
    recomputeTrackProgress();
    checkAchievements();
    save();
  }
  closeLesson();
}

// ============================================================
//  PROFILE
// ============================================================
function renderProfile() {
  recomputeSkillScores();
  const view = el("div", { class: "view" });
  view.appendChild(el("div", { class: "greeting" }, [
    el("div", {}, [
      el("h1", { text: "Skills profile" }),
      el("p", { text: "Your competency map and earned achievements." }),
    ]),
  ]));

  const grid = el("div", { class: "profile-grid" });

  const skills = Object.entries(state.skillScores);
  const radar = el("div", { class: "panel radar-card" }, [
    el("div", { class: "panel-head", style: "width:100%" }, [el("h3", { text: "Skill radar" })]),
    el("div", { class: "radar-wrap", html: skills.length ? renderRadarSVG(skills) : "" }),
    skills.length ? null : el("p", { class: "muted", text: "Solve challenges to populate your skill map." }),
  ]);
  grid.appendChild(radar);

  grid.appendChild(el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [
      el("h3", { text: `Achievements (${state.achievements.length}/${ACHIEVEMENTS.length})` }),
    ]),
    el("div", { class: "achievements" },
      ACHIEVEMENTS.map((a) =>
        el("div", { class: "ach-item" + (state.achievements.includes(a.id) ? " done" : "") }, [
          el("div", { class: "ach-icon", text: state.achievements.includes(a.id) ? "★" : "·" }),
          el("div", {}, [
            el("h4", { text: a.title }),
            el("p", { text: a.description }),
          ]),
        ]),
      ),
    ),
  ]));

  view.appendChild(grid);

  view.appendChild(el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [el("h3", { text: "Track progress" })]),
    el("div", {},
      TRACKS.map((t) => {
        const pct = Math.round((state.trackProgress[t.id] || 0) * 100);
        return el("div", { class: "compliance-bar" }, [
          el("div", { class: "matrix-name", html: `${escapeHtml(t.name)} <small>${escapeHtml(t.discipline)}</small>` }),
          el("div", { class: "bar" }, [el("span", { style: `width:${pct}%; background:linear-gradient(90deg, ${t.accent}, ${shade(t.accent, -25)})` })]),
          el("div", { class: "pct", text: `${pct}%` }),
        ]);
      }),
    ),
  ]));

  return view;
}

function renderRadarSVG(skills) {
  const N = skills.length;
  const cx = 200, cy = 200, R = 140;
  const ringPts = (val) => skills.map((_, i) => {
    const a = (Math.PI * 2 * i) / N - Math.PI / 2;
    const r = R * val;
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
  const polyStr = (pts) => pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" ");

  const grid = [0.25, 0.5, 0.75, 1].map((t) =>
    `<polygon points="${polyStr(ringPts(t))}" fill="none" stroke="rgba(255,255,255,0.06)" />`).join("");

  const axes = skills.map((_, i) => {
    const a = (Math.PI * 2 * i) / N - Math.PI / 2;
    return `<line x1="${cx}" y1="${cy}" x2="${cx + R * Math.cos(a)}" y2="${cy + R * Math.sin(a)}" stroke="rgba(255,255,255,0.05)"/>`;
  }).join("");

  const dataPts = skills.map(([_, v], i) => {
    const a = (Math.PI * 2 * i) / N - Math.PI / 2;
    const r = R * Math.max(v, 0.05);
    return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  });
  const dataPoly = `<polygon points="${polyStr(dataPts)}"
    fill="rgba(157,92,255,0.30)" stroke="#ff5fb0" stroke-width="2"/>`;

  const dots = dataPts.map(([x, y]) =>
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="3.2" fill="#38d4ff"/>`).join("");

  const labels = skills.map(([k], i) => {
    const a = (Math.PI * 2 * i) / N - Math.PI / 2;
    const lr = R + 22;
    const x = cx + lr * Math.cos(a);
    const y = cy + lr * Math.sin(a);
    const anchor = Math.abs(Math.cos(a)) < 0.2 ? "middle" : Math.cos(a) > 0 ? "start" : "end";
    return `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" text-anchor="${anchor}" alignment-baseline="middle"
      font-size="11" fill="#c5cce5" font-family="Inter, sans-serif">${escapeHtml(k)}</text>`;
  }).join("");

  return `<svg viewBox="0 0 400 400" width="100%" height="100%">${grid}${axes}${dataPoly}${dots}${labels}</svg>`;
}

// ============================================================
//  TEAM
// ============================================================
async function fetchTeam() {
  try {
    const res = await fetch("/.netlify/functions/leaderboard");
    if (!res.ok) throw new Error();
    const data = await res.json();
    return data.users || [];
  } catch {
    return [];
  }
}

async function renderTeam() {
  const view = el("div", { class: "view" });
  view.appendChild(el("div", { class: "greeting" }, [
    el("div", {}, [
      el("h1", { text: `Team · ${state.org}` }),
      el("p", { text: "Live leaderboard and skill matrix across your organization." }),
    ]),
  ]));

  const cloud = await fetchTeam();
  const me = {
    id: "me",
    name: state.name,
    role: state.role === "manager" ? "Manager" : "Learner",
    xp: state.xp,
    streak: state.streak,
    tracks: state.trackProgress,
    isMe: true,
  };
  const map = new Map();
  [
    ...SEED_TEAM,
    ...cloud.map((c) => ({
      id: c.name, name: c.name, role: c.org || "Member",
      xp: c.xp || 0, streak: c.streak || 0, tracks: c.tracks || {},
    })),
    me,
  ].forEach((u) => { if (!map.has(u.name)) map.set(u.name, u); });
  const team = [...map.values()].sort((a, b) => b.xp - a.xp);

  view.appendChild(el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [el("h3", { text: "Leaderboard" })]),
    el("div", { class: "leader-list" },
      team.map((u, i) =>
        el("div", { class: `leader-row${u.isMe ? " you" : ""}` }, [
          el("div", { class: "leader-rank" + (i < 3 ? " top" : ""), text: `#${i + 1}` }),
          el("div", { class: "who" }, [
            el("h4", { text: u.name + (u.isMe ? " (you)" : "") }),
            el("p", { text: u.role }),
          ]),
          el("span", { class: "xp", text: `${u.xp.toLocaleString()} XP` }),
          el("span", { class: "level-pill", text: `Lv. ${levelFromXp(u.xp)}` }),
        ]),
      ),
    ),
  ]));

  const matrix = el("div", { class: "matrix" });
  matrix.appendChild(el("div", { class: "matrix-row head" }, [
    el("div", { text: "Member" }),
    ...TRACKS.map((t) => el("div", { text: t.name.split(" ")[0] })),
  ]));
  for (const u of team.slice(0, 8)) {
    matrix.appendChild(el("div", { class: "matrix-row" }, [
      el("div", { class: "matrix-name", html: `${escapeHtml(u.name)} <small>${escapeHtml(u.role)}</small>` }),
      ...TRACKS.map((t) => {
        const v = u.tracks?.[t.id] || 0;
        return el("div", {
          class: "matrix-cell",
          text: `${Math.round(v * 100)}%`,
          style: `background: rgba(${heatColor(v)}, ${0.10 + v * 0.55}); color: ${v > 0.5 ? "#fff" : "#c5cce5"}`,
        });
      }),
    ]));
  }

  view.appendChild(el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [el("h3", { text: "Skill matrix" })]),
    matrix,
  ]));

  return view;
}

function heatColor(v) {
  if (v < 0.5) {
    const t = v / 0.5;
    return `${Math.round(94 + (123 - 94) * (1 - t))}, ${Math.round(140 + (220 - 140) * t)}, ${Math.round(255 + (158 - 255) * t)}`;
  } else {
    const t = (v - 0.5) / 0.5;
    return `${Math.round(94 + (245 - 94) * t)}, ${Math.round(220 + (210 - 220) * t)}, ${Math.round(158 + (122 - 158) * t)}`;
  }
}

// ============================================================
//  ADMIN
// ============================================================
async function renderAdmin() {
  const view = el("div", { class: "view" });
  view.appendChild(el("div", { class: "greeting" }, [
    el("div", {}, [
      el("h1", { text: "Group · Progress & playlists" }),
      el("p", { text: `${state.org} — see how everyone's learning is coming along.` }),
    ]),
    el("div", { class: "btn-row" }, [
      el("button", { class: "secondary", onclick: () => exportCsv() }, ["Export CSV"]),
    ]),
  ]));

  const cloud = await fetchTeam();
  const team = [
    ...SEED_TEAM,
    ...cloud.map((c) => ({
      id: c.name, name: c.name, role: c.org || "Member",
      xp: c.xp || 0, streak: c.streak || 0, tracks: c.tracks || {},
    })),
  ];

  const totalXp = team.reduce((s, u) => s + (u.xp || 0), 0);
  const avgXp = Math.round(totalXp / Math.max(team.length, 1));
  const fullyTrained = team.filter((u) => Object.values(u.tracks || {}).filter((v) => v >= 1).length === TRACKS.length).length;
  const activeStreaks = team.filter((u) => (u.streak || 0) >= 5).length;

  const kpis = [
    { label: "Members tracked", value: team.length, accent: "#9d5cff" },
    { label: "Average XP", value: avgXp.toLocaleString(), accent: "#2ff0b0" },
    { label: "Fully certified", value: `${fullyTrained}/${team.length}`, accent: "#ffd23f" },
    { label: "Active streaks (5d+)", value: activeStreaks, accent: "#ff5fb0" },
  ];
  view.appendChild(el("div", { class: "kpi-grid" },
    kpis.map((k) => el("div", { class: "stat-card", style: `--accent:${k.accent}` }, [
      el("div", { class: "stat-label", text: k.label }),
      el("div", { class: "stat-value", text: String(k.value) }),
    ])),
  ));

  view.appendChild(el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [
      el("h3", { text: "Required-track compliance" }),
      el("span", { class: "muted", style: "font-size:12px", text: "% of members at 100% completion" }),
    ]),
    ...TRACKS.map((t) => {
      const fully = team.filter((u) => (u.tracks?.[t.id] || 0) >= 1).length;
      const pct = Math.round((fully / team.length) * 100);
      return el("div", { class: "compliance-bar" }, [
        el("div", { class: "matrix-name", html: `${escapeHtml(t.name)} <small>${escapeHtml(t.discipline)}</small>` }),
        el("div", { class: "bar" }, [el("span", { style: `width:${pct}%; background:linear-gradient(90deg, ${t.accent}, ${shade(t.accent, -25)})` })]),
        el("div", { class: "pct", text: `${pct}%` }),
      ]);
    }),
  ]));

  view.appendChild(el("div", { class: "panel" }, [
    el("div", { class: "panel-head" }, [el("h3", { text: "Roster" })]),
    el("div", { class: "leader-list" },
      team.sort((a, b) => b.xp - a.xp).map((u, i) =>
        el("div", { class: "leader-row" }, [
          el("div", { class: "leader-rank", text: `#${i + 1}` }),
          el("div", { class: "who" }, [
            el("h4", { text: u.name }),
            el("p", { text: u.role }),
          ]),
          el("span", { class: "xp", text: `${(u.xp || 0).toLocaleString()} XP` }),
          el("span", { class: "level-pill", text: `Lv. ${levelFromXp(u.xp || 0)}` }),
        ]),
      ),
    ),
  ]));

  return view;
}

function exportCsv() {
  const rows = [["name", "role", "xp", "level", "streak", ...TRACKS.map((t) => t.id)]];
  for (const u of SEED_TEAM) {
    rows.push([
      u.name,
      u.role,
      u.xp,
      levelFromXp(u.xp),
      u.streak,
      ...TRACKS.map((t) => Math.round((u.tracks[t.id] || 0) * 100) + "%"),
    ]);
  }
  const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "axiom-roster.csv";
  a.click();
}

// ============================================================
//  HELPERS
// ============================================================
function pickNextLesson() {
  for (const t of TRACKS) {
    for (const l of t.lessons) {
      if (!state.lessonsCompleted.includes(l.id)) return { track: t, lesson: l, trackId: t.id, lessonId: l.id };
    }
  }
  return null;
}

function trackIconSVG(t) {
  const stroke = t.accent || "#9d5cff";
  switch (t.icon) {
    case "code":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="8 6 2 12 8 18"/><polyline points="16 6 22 12 16 18"/><line x1="14" y1="4" x2="10" y2="20"/></svg>`;
    case "chart":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3v18h18"/><path d="M7 14l3-3 3 3 5-6"/></svg>`;
    case "graph":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="12" cy="18" r="2.5"/><line x1="7" y1="8" x2="11" y2="16"/><line x1="17" y1="8" x2="13" y2="16"/><line x1="8" y1="6" x2="16" y2="6"/></svg>`;
    case "matrix":
      return `<svg viewBox="0 0 24 24" fill="none" stroke="${stroke}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>`;
  }
  return "";
}

// Initialize
recomputeSkillScores();
recomputeTrackProgress();
checkAchievements();
authReady();

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && route === "track") {
    navigate("home");
  }
});