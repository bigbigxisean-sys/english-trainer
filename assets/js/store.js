/* ============================================================
   Store — 状态、持久化、间隔重复（SM-2）、统计
   ============================================================ */
const Store = (function () {
  const KEY = 'eng_trainer_v1';

  /* ---------- 日期 ---------- */
  function ymd(d) {
    const t = d ? new Date(d) : new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  }
  function today() { return ymd(); }
  function addDays(dateStr, n) {
    const d = new Date(dateStr + 'T00:00:00');
    d.setDate(d.getDate() + n);
    return ymd(d);
  }
  function daysBetween(a, b) {
    return Math.round((new Date(b + 'T00:00:00') - new Date(a + 'T00:00:00')) / 86400000);
  }

  /* ---------- 默认状态 ---------- */
  function blank() {
    return {
      version: 1,
      profile: {
        level: null,            // 未测时为 null
        placement: null,        // {score, tierScores, date}
        minutes: 45,
        voice: '',
        rate: 1.0,
        dailyCards: 8,
        startDate: today()
      },
      materials: MATERIALS.map(m => ({ ...m, uses: 0, lastUsed: null })),
      sessions: [],
      cards: CHUNKS.map((c, i) => ({
        id: 'c' + i, front: c.front, back: c.back, ex: c.ex, tag: c.tag,
        ef: 2.5, interval: 0, reps: 0, due: today(), lapses: 0
      })),
      assessments: [],
      meta: { updatedAt: 0 }
    };
  }

  let state;
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? JSON.parse(raw) : blank();
    if (!state || !state.profile) state = blank();
  } catch (e) { state = blank(); }

  /* 把内联材料的最新字段（audio / audioName / segs / text）同步进已存状态。
     本地缓存是早期版本建的，里面没有 audio/segs，会导致环 1 逐句退回浏览器语音合成（常常没声音）。*/
  function syncMaterials() {
    if (!state || !Array.isArray(state.materials) || typeof MATERIALS === 'undefined') return;
    const fresh = new Map(MATERIALS.map(m => [m.id, m]));
    state.materials.forEach(m => {
      const f = fresh.get(m.id);
      if (!f) return;
      if (f.text) m.text = f.text;
      if (f.title) m.title = f.title;
      if (f.level) m.level = f.level;
      if (f.audio) { m.audio = f.audio; m.audioName = f.audioName; }
      if (f.segs && f.segs.length) m.segs = f.segs;
    });
    fresh.forEach((f, id) => {
      if (!state.materials.some(m => m.id === id)) state.materials.push({ ...f, uses: 0, lastUsed: null });
    });
    if (!Array.isArray(state.assessments)) state.assessments = [];
    if (!state.meta) state.meta = {};
  }
  syncMaterials();

  function save() {
    state.meta = state.meta || {};
    state.meta.updatedAt = Date.now();
    try { localStorage.setItem(KEY, JSON.stringify(state)); }
    catch (e) { console.warn('保存失败', e); }
    if (typeof Sync !== 'undefined') Sync.onLocalChange();
  }

  /* 用远端合并结果整体替换本地（不触发上传） */
  function replaceState(obj) {
    if (!obj || !obj.profile) return false;
    state = obj;
    syncMaterials();
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {}
    return true;
  }

  /* ---------- 文本工具 ---------- */
  function norm(s) {
    return (s || '').toLowerCase()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[^a-z0-9' ]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }
  function words(s) { const n = norm(s); return n ? n.split(' ') : []; }

  /* LCS 对齐，返回 {ops, total, hit, accuracy} */
  function diff(typed, target) {
    const a = words(typed), b = words(target);
    const n = a.length, m = b.length;
    const dp = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
    for (let i = n - 1; i >= 0; i--) {
      for (let j = m - 1; j >= 0; j--) {
        dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
      }
    }
    const ops = [];
    let i = 0, j = 0, hit = 0;
    while (i < n && j < m) {
      if (a[i] === b[j]) { ops.push({ t: 'same', w: b[j] }); hit++; i++; j++; }
      else if (dp[i + 1][j] >= dp[i][j + 1]) { ops.push({ t: 'extra', w: a[i] }); i++; }
      else { ops.push({ t: 'miss', w: b[j] }); j++; }
    }
    while (i < n) { ops.push({ t: 'extra', w: a[i++] }); }
    while (j < m) { ops.push({ t: 'miss', w: b[j++] }); }
    const total = m || 1;
    return { ops, total: m, hit, accuracy: Math.round(hit / total * 100) };
  }

  /* ---------- 材料选择：错因优先 ---------- */
  function levelMaterials(level) {
    return state.materials.filter(m => m.level === level);
  }
  /* 错因 → 材料 focus 里会出现的关键字 */
  const FOCUS_KEY = { '弱读': ['弱读'], '连读': ['连读'], '词尾': ['词尾'], '数字': ['数字'] };
  /* 主导错因：样本够（默认 3 次）且能对应到材料重点时才返回 */
  function dominantTag(min) {
    const es = errorStats();
    let best = null, n = 0;
    Object.keys(es).forEach(k => { if (es[k] > n) { n = es[k]; best = k; } });
    return (n >= (min || 3) && best && FOCUS_KEY[best]) ? best : null;
  }
  function pickMaterial(level) {
    const pool = levelMaterials(level);
    if (!pool.length) return state.materials[0];
    const recent = state.sessions.slice(-8).map(s => s.materialId);
    const fresh = pool.filter(m => !recent.includes(m.id));
    const list = fresh.length ? fresh : pool;
    const dom = dominantTag();
    const hit = m => (dom && FOCUS_KEY[dom].some(k => String(m.focus || '').includes(k))) ? 1 : 0;
    list.sort((x, y) =>
      (hit(y) - hit(x)) ||
      (x.uses - y.uses) ||
      String(x.lastUsed || '').localeCompare(String(y.lastUsed || ''))
    );
    return list[0];
  }

  /* ---------- 会话 ---------- */
  function sessionOf(date) {
    return state.sessions.find(s => s.date === date);
  }
  function ensureSession(date) {
    let s = sessionOf(date);
    if (!s) {
      const mat = pickMaterial(state.profile.level || 'B1');
      s = {
        id: 's' + Date.now(), date, materialId: mat.id, materialTitle: mat.title, level: mat.level,
        ring1: null, ring2: null, ring3: null, ring4: null, minutes: 0, notes: ''
      };
      state.sessions.push(s);
      save();
    }
    return s;
  }
  function patchSession(date, patch) {
    const s = ensureSession(date);
    Object.assign(s, patch);
    s.minutes = [s.ring1, s.ring2, s.ring3, s.ring4]
      .filter(Boolean).reduce((t, r) => t + (r.minutes || 0), 0);
    save();
    return s;
  }
  function bumpMaterial(id) {
    const m = state.materials.find(x => x.id === id);
    if (m) { m.uses++; m.lastUsed = today(); }
  }
  function completedRings(s) {
    return s ? ['ring1', 'ring2', 'ring3', 'ring4'].filter(k => s[k]).length : 0;
  }
  function dayQualified(s) {
    if (!s) return false;
    return !!(s.ring1) || (s.minutes || 0) >= 10;
  }

  /* ---------- 连续天数 ---------- */
  function streak() {
    const dates = new Set(state.sessions.filter(dayQualified).map(s => s.date));
    let n = 0, d = today();
    if (!dates.has(d)) d = addDays(d, -1);   // 今天还没练，从昨天算
    while (dates.has(d)) { n++; d = addDays(d, -1); }
    return n;
  }
  function longestStreak() {
    const ds = [...new Set(state.sessions.filter(dayQualified).map(s => s.date))].sort();
    let best = 0, cur = 0, prev = null;
    ds.forEach(d => {
      cur = (prev && daysBetween(prev, d) === 1) ? cur + 1 : 1;
      best = Math.max(best, cur); prev = d;
    });
    return best;
  }

  /* ---------- SM-2 ---------- */
  function grade(card, q) {
    if (q < 3) {
      card.reps = 0; card.interval = 1; card.lapses++;
    } else {
      card.reps++;
      if (card.reps === 1) card.interval = 1;
      else if (card.reps === 2) card.interval = 3;
      else card.interval = Math.round(card.interval * card.ef);
      card.ef = Math.max(1.3, card.ef + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
    }
    card.due = addDays(today(), card.interval);
    save();
  }
  function dueCards(limit) {
    const t = today();
    const list = state.cards.filter(c => c.due <= t)
      .sort((a, b) => (a.reps - b.reps) || a.due.localeCompare(b.due));
    return limit ? list.slice(0, limit) : list;
  }
  function nextDue() {
    const t = today();
    const fut = state.cards.filter(c => c.due > t).map(c => c.due).sort();
    return fut[0] || null;
  }

  /* ---------- 统计 ---------- */
  function series(key, n) {
    const out = [];
    const ss = state.sessions.slice().sort((a, b) => a.date.localeCompare(b.date));
    ss.forEach(s => {
      let v = null;
      if (key === 'accuracy' && s.ring1) v = s.ring1.accuracy;
      if (key === 'wpm' && s.ring3) v = s.ring3.wpm;
      if (key === 'pauses' && s.ring3) v = s.ring3.pauses;
      if (key === 'minutes' && (s.ring1 || s.minutes > 0)) v = s.minutes;
      if (v !== null) out.push({ date: s.date, v: Number(v) || 0 });
    });
    return n ? out.slice(-n) : out;
  }
  function rolling(arr, win) {
    return arr.map((p, i) => {
      const from = Math.max(0, i - win + 1);
      const sl = arr.slice(from, i + 1);
      return { date: p.date, v: sl.reduce((t, x) => t + x.v, 0) / sl.length };
    });
  }
  function avgLast(key, n) {
    const s = series(key, n);
    return s.length ? s.reduce((t, x) => t + x.v, 0) / s.length : null;
  }
  function errorStats() {
    const tally = {};
    state.sessions.forEach(s => {
      if (!s.ring1 || !s.ring1.tags) return;
      Object.keys(s.ring1.tags).forEach(k => { tally[k] = (tally[k] || 0) + s.ring1.tags[k]; });
    });
    return tally;
  }
  function totals() {
    const done = state.sessions.filter(dayQualified);
    return {
      days: done.length,
      minutes: state.sessions.reduce((t, s) => t + (s.minutes || 0), 0),
      sessions: state.sessions.length,
      cards: state.cards.filter(c => c.reps > 0).length
    };
  }

  /* ---------- 导入导出 ---------- */
  function exportJSON() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'english-trainer-' + today() + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  }
  function importJSON(text) {
    const obj = JSON.parse(text);
    if (!obj || !obj.profile || !Array.isArray(obj.sessions)) throw new Error('文件格式不对');
    state = obj;
    save();
  }
  function reset() { state = blank(); save(); }

  return {
    get state() { return state; },
    save, blank, reset, replaceState,
    today, addDays, daysBetween, ymd,
    norm, words, diff,
    pickMaterial, dominantTag, ensureSession, patchSession, sessionOf, bumpMaterial,
    completedRings, dayQualified, streak, longestStreak,
    grade, dueCards, nextDue,
    series, rolling, avgLast, errorStats, totals,
    exportJSON, importJSON
  };
})();
