/* ============================================================
   App — 路由 / 今日四环 / 成长曲线 / 复习 / 校准测试
   ============================================================ */
const $ = s => document.querySelector(s);
const $$ = s => Array.from(document.querySelectorAll(s));
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/* 浏览器有没有可用的英文合成语音（没有就只能靠原声） */
const ttsReady = () => !!(typeof TTS !== 'undefined' && TTS.supported && TTS.voices.length);

let toastTimer = null;
function Toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2200);
}

function openModal(html) { $('#modal').innerHTML = html; $('#overlay').classList.add('show'); }
function closeModal() { $('#overlay').classList.remove('show'); $('#modal').innerHTML = ''; }
$('#overlay').addEventListener('click', e => { if (e.target.id === 'overlay') closeModal(); });

/* ---------- 运行时状态（不持久化）---------- */
const RT = {
  r1: { plays: {}, rate: 1, done: false },
  r2: { loops: {}, recording: false, rate: 1, wired: false, refAc: null, lastRes: null },
  r3: { round: 0, timer: null, remain: 0, results: [], rec: false, sr: false, adjust: null, busy: false },
  r4: { timer: null, sec: 0, running: false },
  review: { deck: [], idx: 0, flipped: false, dirMap: {} }
};

/* ============================================================
   路由
   ============================================================ */
$$('#mainTabs .tab').forEach(btn => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});
function switchTab(name) {
  $$('#mainTabs .tab').forEach(b => b.classList.toggle('active', b.dataset.tab === name));
  $$('.tab-content').forEach(s => s.classList.toggle('active', s.id === 'tab-' + name));
  if (name === 'progress') renderProgress();
  if (name === 'review') renderReview();
  if (name === 'library') renderLibrary();
  if (name === 'settings') renderSettings();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* ============================================================
   今日训练
   ============================================================ */
function currentSession() { return Store.ensureSession(Store.today()); }

function renderToday() {
  const st = Store.state, p = st.profile;
  const hasLevel = !!p.level;

  $('#placementGate').classList.toggle('hide', hasLevel);
  $('#planBanner').classList.toggle('hide', !hasLevel);
  $('#materialCard').classList.toggle('hide', !hasLevel);

  const s = currentSession();
  let mat = st.materials.find(m => m.id === s.materialId);
  const mismatch = !mat || (hasLevel && mat.level !== p.level && !s.ring1);
  if (mismatch) {
    mat = Store.pickMaterial(p.level || 'B1');
    s.materialId = mat.id; s.materialTitle = mat.title; s.level = mat.level;
    Store.save();
  }

  /* 计划条 */
  if (hasLevel) {
    const cfg = LEVELS[p.level];
    $('#planKicker').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase();
    $('#planTitle').textContent = '今日：' + mat.title;
    $('#planDesc').textContent = cfg.note + ' · 全部完成约 ' + p.minutes + ' 分钟。';
    $('#planLevel').textContent = p.level;
    $('#planWpm').textContent = cfg.wpmMin + '–' + cfg.wpmMax;
    $('#planProgress').textContent = Store.completedRings(s) + ' / 4';
    $('#planStreak').textContent = Store.streak() + ' 天';
  }
  $('#streakChip').textContent = '🔥 ' + Store.streak() + ' 天';

  /* 材料卡 */
  $('#matLevel').textContent = mat.level;
  $('#matTitle').textContent = mat.title;
  $('#matTitle').className = 'mat-title-lg';
  $('#matMeta').innerHTML = `<span>${Store.words(mat.text).length} 词</span><span>级别 ${mat.level}</span><span>重点：${esc(mat.focus || '—')}</span>`;
  $('#matText').textContent = mat.text;
  $('#matHint').textContent = '先别看正文。做完环 1 再点开对照。';
  $('#matTextWrap').classList.add('hide');
  $('#r1Focus').textContent = mat.focus || '—';

  /* 环状态 */
  setRingStatus(1, s.ring1);
  setRingStatus(2, s.ring2);
  setRingStatus(3, s.ring3);
  setRingStatus(4, s.ring4);

  /* 解锁逻辑 */
  $('#ring2').classList.toggle('locked', !s.ring1);
  $('#ring3').classList.toggle('locked', !s.ring2);
  $('#ring4').classList.toggle('locked', !s.ring3);

  renderSentences(mat);
  renderLoops(mat);
  wireR2();
  loadClip(1, mat);
  loadClip(2, mat);
  const hasAudio = !!Clip.ref(mat);
  const hasSegs = Array.isArray(mat.segs) && mat.segs.length > 0;
  $('#r1AudioNote').textContent = hasSegs
    ? '本段有内置原声（多音色轮换）：逐句按钮放原声，A–B 循环可锁半句反复听，TTS 只在没原声时兜底。'
    : (hasAudio
      ? '本段有原声：先用原声听，可标 A–B 循环单句；下面的「TTS 复听」只做定位，不是原声。'
      : (ttsReady() ? '本段没有原声，用浏览器 TTS 合成音（非真人）。给材料配原声更像真实语流。'
        : '这个浏览器没有英文合成语音，本段又没配原声 —— 去「材料库」给这段上传 mp3 才能练。'));
  $('#r1AudioNote').classList.toggle('hide', false);
  if (hasAudio) $('#matHint').textContent = '先别看正文。原声可整段听，也可标 A / B 循环一句反复听。';
  restoreRings(s);
}

function setRingStatus(n, data) {
  const el = $('#r' + n + 'Status');
  if (!el) return;
  if (data) { el.textContent = '已完成'; el.className = 'badge badge-green'; }
  else { el.textContent = '未完成'; el.className = 'badge badge-gray'; }
  const card = $('#ring' + n);
  if (card) card.classList.toggle('done', !!data);
}

/* ---------- 原声播放器（A–B 循环单句）---------- */
const CLIPS = {};
function clipEls(p) {
  return {
    bar: $('#r' + p + 'ClipBar'),
    audio: $('#r' + p + 'ClipAudio'),
    play: $('#r' + p + 'ClipPlay'),
    time: $('#r' + p + 'ClipTime'),
    seek: $('#r' + p + 'ClipSeek'),
    a: $('#r' + p + 'ClipA'),
    b: $('#r' + p + 'ClipB'),
    loop: $('#r' + p + 'ClipLoop'),
    clear: $('#r' + p + 'ClipClear'),
    ab: $('#r' + p + 'ClipAB'),
    name: $('#r' + p + 'ClipName'),
    speeds: $$('#r' + p + 'ClipSpeed .speed-btn')
  };
}
function clipState(p) {
  if (!CLIPS[p]) CLIPS[p] = { a: null, b: null, loop: false, matId: null, rate: 1, wired: false };
  return CLIPS[p];
}
function paintClip(p) {
  const u = clipEls(p), s = clipState(p), el = u.audio;
  if (!u.bar) return;
  const dur = el.duration || 0;
  u.play.textContent = el.paused ? '▶ 播放原声' : '⏸ 暂停';
  u.time.textContent = Clip.fmtPrecise(el.currentTime) + ' / ' + Clip.fmt(dur);
  if (dur && Number(u.seek.max) !== Math.round(dur)) u.seek.max = Math.round(dur);
  u.seek.value = String(Math.round(el.currentTime || 0));
  u.ab.textContent = (s.a != null && s.b != null)
    ? `A ${Clip.fmtPrecise(s.a)} – B ${Clip.fmtPrecise(s.b)}（${(s.b - s.a).toFixed(1)} 秒）`
    : (s.a != null ? `A ${Clip.fmtPrecise(s.a)} · B 未标` : '未标记 A/B');
  u.loop.classList.toggle('active', !!s.loop);
  u.speeds.forEach(x => x.classList.toggle('active', Number(x.dataset.rate) === s.rate));
}
function wireClip(p) {
  const u = clipEls(p), s = clipState(p);
  if (!u.bar || s.wired) return;
  s.wired = true;
  const el = u.audio;
  u.play.addEventListener('click', () => {
    if (!el.getAttribute('src')) { Toast('没有加载到音频'); return; }
    if (el.paused) el.play().catch(() => Toast('这个音频源放不了，检查网址或重新上传'));
    else el.pause();
  });
  el.addEventListener('play', () => paintClip(p));
  el.addEventListener('pause', () => paintClip(p));
  el.addEventListener('loadedmetadata', () => { clearTimeout(s.watch); paintClip(p); });
  el.addEventListener('ended', () => paintClip(p));
  const fail = msg => { u.name.innerHTML = '<span style="color:var(--red)">' + msg + '</span>'; };
  el.addEventListener('error', () => { if (el.getAttribute('src')) fail('原声加载失败：确认这个网址能直接播放（mp3/m4a），或到材料库改用本机文件上传'); });
  el.addEventListener('stalled', () => { if (el.readyState < 1) fail('原声加载卡住了：地址不可达或网络有问题'); });
  el.addEventListener('timeupdate', () => {
    if (s.loop && s.a != null && s.b != null && el.currentTime >= s.b) el.currentTime = s.a;
    paintClip(p);
  });
  u.seek.addEventListener('input', () => { el.currentTime = Number(u.seek.value); });
  u.a.addEventListener('click', () => {
    s.a = el.currentTime;
    if (s.b != null && s.b <= s.a) s.b = null;
    paintClip(p); Toast('A = ' + Clip.fmtPrecise(s.a));
  });
  u.b.addEventListener('click', () => {
    if (s.a == null) { Toast('先标 A'); return; }
    s.b = el.currentTime > s.a ? el.currentTime : Math.min(el.duration || s.a + 5, s.a + 1);
    paintClip(p); Toast('B = ' + Clip.fmtPrecise(s.b));
  });
  u.loop.addEventListener('click', () => {
    if (s.a == null || s.b == null) { Toast('先标 A 和 B 再循环'); return; }
    s.loop = !s.loop;
    if (s.loop) { el.currentTime = s.a; if (el.paused) el.play().catch(() => {}); }
    paintClip(p);
  });
  u.clear.addEventListener('click', () => { s.a = s.b = null; s.loop = false; paintClip(p); });
  u.speeds.forEach(x => x.addEventListener('click', () => {
    s.rate = Number(x.dataset.rate) || 1;
    el.playbackRate = s.rate;
    paintClip(p);
  }));
}
async function loadClip(p, mat) {
  const u = clipEls(p), s = clipState(p);
  if (!u.bar) return;
  wireClip(p);
  if (!Clip.ref(mat)) {
    u.bar.classList.add('hide');
    if (u.audio.getAttribute('src')) u.audio.pause();
    return;
  }
  u.bar.classList.remove('hide');
  if (s.matId === mat.id) { paintClip(p); return; }
  s.matId = mat.id; s.a = s.b = null; s.loop = false;
  u.audio.pause();
  u.audio.removeAttribute('src');
  u.play.disabled = true;
  u.name.textContent = '加载中…';
  const got = await Clip.srcFor(mat);
  if (!got || got.missing) {
    u.name.innerHTML = '<span style="color:var(--red)">本机没有这段音频，请到「材料库」重新上传（音频不参与云同步）</span>';
    paintClip(p);
    return;
  }
  u.audio.src = got.src;
  u.audio.playbackRate = s.rate;
  u.name.textContent = '原声：' + got.name;
  u.play.disabled = false;
  paintClip(p);
  clearTimeout(s.watch);
  s.watch = setTimeout(() => {
    if (u.audio.readyState < 1) {
      u.name.innerHTML = '<span style="color:var(--red)">原声 12 秒还没加载出来：地址可能不可达（国内常见），或改用本机文件上传</span>';
    }
  }, 12000);
}

/* ---------- 环 1：听写 ---------- */
function renderSentences(mat) {
  const parts = TTS.splitSentences(mat.text);
  const hasAudio = !!Clip.ref(mat);
  const hasSegs = Array.isArray(mat.segs) && mat.segs.length > 0;
  const label = hasSegs ? '▶ 原声' : (hasAudio ? 'TTS 复听' : '▶ 播放');
  $('#r1Sentences').className = 'loop-grid mb10';
  $('#r1Sentences').innerHTML = parts.map((s, i) => `
    <div class="loop" data-i="${i}">
      <div class="idx">${i + 1}</div>
      <div class="txt sec">第 ${i + 1} 句</div>
      <button class="btn btn-outline btn-sm" data-play="${i}">${label}</button>
      <span class="note" data-count="${i}"></span>
    </div>`).join('');
  $$('#r1Sentences [data-play]').forEach(b => {
    b.addEventListener('click', () => playSentence(Number(b.dataset.play), parts));
  });
}

async function playSentence(i, parts) {
  const mat = getMat();
  const used = RT.r1.plays[i] || 0;
  if (used >= 3) { Toast('这句已经听了 3 遍，先写下来'); return; }
  const seg = (mat.segs || [])[i];
  if (!seg && !ttsReady()) { Toast('这个浏览器没有英文合成语音：给材料配原声，或在系统里装英文语音包'); return; }
  RT.r1.plays[i] = used + 1;
  const c = $(`#r1Sentences [data-count="${i}"]`);
  if (c) c.textContent = `已听 ${RT.r1.plays[i]}/3`;
  if (seg) { await playSeg(seg, RT.r1.rate); return; }
  await TTS.playSentence(parts[i], { rate: RT.r1.rate });
}

/* 逐句原声（预生成的分句音频） */
function playSeg(src, rate) {
  return new Promise(resolve => {
    const el = $('#r1SegAudio');
    if (!el) { resolve(); return; }
    try { el.pause(); } catch (e) {}
    el.src = src;
    el.playbackRate = rate || 1;
    const done = () => { el.onended = null; el.onerror = null; resolve(); };
    el.onended = done;
    el.onerror = () => {
      const code = el.error && el.error.code;
      Toast(code === 4 ? '这句音频格式放不了（换浏览器或告诉我）' : '这句的音频没加载出来：检查网络后刷新页面');
      done();
    };
    el.play().catch((err) => {
      const name = (err && err.name) || '';
      if (name === 'NotAllowedError') Toast('浏览器拦了这次播放，再点一次按钮');
      else if (name === 'NotSupportedError') Toast('这句音频的格式不被支持：' + src);
      else Toast('播放失败：' + name);
      done();
    });
  });
}

$('#r1PlayAll').addEventListener('click', async () => {
  const mat = getMat();
  RT.r1.plays.all = (RT.r1.plays.all || 0) + 1;
  $('#r1Count').textContent = `整段连播 ${RT.r1.plays.all} 次`;
  if (RT.r1.plays.all > 2) Toast('整段也最多听 2 次，剩下逐句听');
  /* 有原声就放原声，没有才退回 TTS */
  if (Clip.ref(mat)) {
    const el = $('#r1ClipAudio');
    if (el && el.getAttribute('src')) {
      el.currentTime = 0;
      el.playbackRate = RT.r1.rate;
      el.play().catch(() => Toast('原声放不了，用下面的逐句按钮'));
      return;
    }
  }
  if (!ttsReady()) { Toast('这个浏览器没有英文合成语音：给材料配原声，或在系统里装英文语音包'); return; }
  await TTS.speakAll(mat.text, { rate: RT.r1.rate });
});

$$('#r1Speed .speed-btn').forEach(b => {
  b.addEventListener('click', () => {
    $$('#r1Speed .speed-btn').forEach(x => x.classList.remove('active'));
    b.classList.add('active');
    RT.r1.rate = Number(b.dataset.rate);
  });
});

$('#r1Peek').addEventListener('click', () => {
  $('#matTextWrap').classList.remove('hide');
  Toast('已显示文本。本环不计分，仍可继续跟读。');
});

$('#r1Submit').addEventListener('click', () => {
  const mat = getMat();
  const typed = $('#r1Input').value.trim();
  if (!typed) { Toast('先写下你听到的内容'); return; }
  const d = Store.diff(typed, mat.text);
  const tags = {};
  const rows = d.ops.filter(o => o.t === 'miss');
  $('#r1Stats').innerHTML = `
    <div class="result-stat"><div class="k">正确率</div><div class="v">${d.accuracy}%</div></div>
    <div class="result-stat"><div class="k">听出 / 总数</div><div class="v">${d.hit} / ${d.total}</div></div>
    <div class="result-stat"><div class="k">漏掉</div><div class="v" style="color:var(--red)">${rows.length}</div></div>
    <div class="result-stat"><div class="k">多写</div><div class="v">${d.ops.filter(o => o.t === 'extra').length}</div></div>`;

  $('#r1Diff').innerHTML = renderDiffLine(d.ops);

  $('#r1Miss').innerHTML = rows.length ? rows.map((o, k) => {
    const guess = guessTag(o.w, mat.text);
    tags[guess] = (tags[guess] || 0) + 1;
    return `<div class="miss-item">
      <span class="w">${esc(o.w)}</span>
      <span class="xs sec">推测：</span>
      <div class="chips" data-row="${k}">
        ${TAG_LIST.map(t => `<button class="chip ${t === guess ? 'on' : ''}" data-tag="${t}">${t}</button>`).join('')}
      </div>
    </div>`;
  }).join('') : `<div class="miss-item"><span class="ok">全对</span><span class="xs sec">这一段可以直接进下一环了</span></div>`;

  $$('#r1Miss .chips').forEach(g => {
    g.querySelectorAll('.chip').forEach(ch => {
      ch.addEventListener('click', () => {
        g.querySelectorAll('.chip').forEach(x => x.classList.remove('on'));
        ch.classList.add('on');
        Store.patchSession(Store.today(), {
          ring1: { ...Store.sessionOf(Store.today()).ring1, tags: collectTags() }
        });
      });
    });
  });

  $('#r1Result').classList.remove('hide');
  $('#matTextWrap').classList.remove('hide');

  const tagsFinal = collectTags();
  Store.patchSession(Store.today(), {
    ring1: { accuracy: d.accuracy, hit: d.hit, total: d.total, tags: tagsFinal, minutes: 10, typed }
  });
  RT.r1.done = true;
  setRingStatus(1, true);
  $('#ring2').classList.remove('locked');
  updateProgressBadge();
  Toast('已记录：正确率 ' + d.accuracy + '%');
});

function collectTags() {
  const out = {};
  $$('#r1Miss .chips').forEach(g => {
    const on = g.querySelector('.chip.on');
    if (on) out[on.dataset.tag] = (out[on.dataset.tag] || 0) + 1;
  });
  return out;
}

/* 把逐词差异画回原句顺序：听对的词淡显；听错的词就地划掉、正确词紧跟在同一位置；纯漏的词标红 */
function renderDiffLine(ops) {
  const out = [];
  let i = 0;
  const esc1 = (s) => esc(s);
  while (i < ops.length) {
    const o = ops[i];
    if (o.t === 'same') { out.push(`<span class="dw">${esc1(o.w)}</span>`); i++; continue; }

    if (o.t === 'extra') {
      const ex = [];
      while (i < ops.length && ops[i].t === 'extra') { ex.push(ops[i].w); i++; }
      const ms = [];
      while (i < ops.length && ops[i].t === 'miss') { ms.push(ops[i].w); i++; }
      const n = Math.max(ex.length, ms.length);
      for (let k = 0; k < n; k++) {
        const wrong = ex[k] !== undefined ? `<s class="dw-extra">${esc1(ex[k])}</s>` : '';
        const right = ms[k] !== undefined ? `<b class="dw-miss">${esc1(ms[k])}</b>` : '';
        out.push(`<span class="dw pair">${wrong}${wrong && right ? '<span class="arrow">→</span>' : ''}${right}</span>`);
      }
      continue;
    }

    /* 连续漏词：没有对应写法，直接标红 */
    const ms = [];
    while (i < ops.length && ops[i].t === 'miss') { ms.push(ops[i].w); i++; }
    ms.forEach(w => out.push(`<span class="dw pair"><b class="dw-miss">${esc1(w)}</b></span>`));
  }
  return out.join(' ');
}

const TAG_LIST = ['弱读', '连读', '词尾', '数字', '专名', '生词'];
const STOP = new Set('a an the of to for and can could was were that have has had i you he she it we they at in on with as is are do did not no so but if or than then there this'.split(' '));
function guessTag(w, target) {
  const lw = w.toLowerCase();
  if (/^\d+$/.test(lw)) return '数字';
  if (STOP.has(lw) || lw.endsWith("'s") || lw.length <= 2) return '弱读';
  if (/^[A-Z]/.test(target.split(/\s+/).find(t => t.toLowerCase().replace(/[^a-z']/g, '') === lw) || '')) return '专名';
  if (/(s|ed|ing|'s|'ll|'ve|'d)$/.test(lw)) return '词尾';
  return '连读';
}

function getMat() {
  const s = currentSession();
  return Store.state.materials.find(m => m.id === s.materialId) || Store.state.materials[0];
}

/* ---------- 环 2：跟读 ---------- */
const LOOPS = [
  { t: '看文本，0.8× 跟读', n: '先把每个词念准' },
  { t: '看文本，原速跟读', n: '跟上节奏，不追音准' },
  { t: '不看文本，原速跟读', n: '卡住就跳过，绝不停下' },
  { t: '不看文本，原速跟读 + 录音', n: '这一遍存证' },
  { t: '回听对比，只挑 2 处差异', n: '挑多了会崩' }
];
function renderLoops(mat) {
  const s = currentSession();
  const done = (s.ring2 && s.ring2.loops) || {};
  $('#r2Loops').innerHTML = LOOPS.map((l, i) => `
    <div class="loop ${done[i] ? 'done' : ''}" data-loop="${i}">
      <div class="idx">${done[i] ? '✓' : i + 1}</div>
      <div class="txt">${l.t}<div class="note">${l.n}</div></div>
      <button class="btn btn-outline btn-sm" data-mark="${i}">${done[i] ? '已完成' : '标记完成'}</button>
    </div>`).join('');
  $$('#r2Loops [data-mark]').forEach(b => {
    b.addEventListener('click', () => {
      const i = Number(b.dataset.mark);
      RT.r2.loops[i] = true;
      const row = b.closest('.loop');
      row.classList.add('done');
      row.querySelector('.idx').textContent = '✓';
      b.textContent = '已完成';
      /* 第 1 遍（0.8×）做完，后面几遍回到原速 */
      if (i === 0) setR2Rate(1);
    });
  });
  renderR2Player(mat);
}

/* ---------- 环 2 播放器 ---------- */
function renderR2Player(mat) {
  if (!mat) return;
  const hasAudio = !!Clip.ref(mat);
  $('#r2Text').textContent = mat.text;
  const play = $('#r2Play'), speed = $('#r2Speed'), hint = $('#r2PlayHint');
  if (hasAudio) {
    play.classList.add('hide');
    speed.classList.add('hide');
    hint.textContent = '本段有原声：用下面的「跟读用原声」（可标 A–B 循环一句）';
  } else {
    play.classList.remove('hide');
    speed.classList.remove('hide');
    const noVoice = !TTS.supported || !TTS.voices.length;
    play.disabled = noVoice;
    hint.textContent = noVoice
      ? '这个浏览器没有英文合成语音：给材料配原声（材料库上传 mp3）才能跟读'
      : 'TTS 合成音（非原声）：第 1 遍用 0.8×，之后回到 1×';
  }
  paintR2Speed();
}

function paintR2Speed() {
  $$('#r2Speed .speed-btn').forEach(b => b.classList.toggle('active', Number(b.dataset.rate) === RT.r2.rate));
}

function setR2Rate(r) {
  RT.r2.rate = r;
  paintR2Speed();
}

function wireR2() {
  if (RT.r2.wired) return;
  RT.r2.wired = true;
  $('#r2Play').addEventListener('click', async () => {
    const mat = getMat();
    if (!TTS.supported || !TTS.voices.length) { Toast('这个浏览器没有英文合成语音，先给材料配原声'); return; }
    $('#r2Play').disabled = true;
    $('#r2Stop').classList.remove('hide');
    await TTS.speakAll(mat.text, { rate: RT.r2.rate });
    $('#r2Play').disabled = false;
    $('#r2Stop').classList.add('hide');
  });
  $('#r2Stop').addEventListener('click', () => {
    TTS.stop();
    $('#r2Play').disabled = false;
    $('#r2Stop').classList.add('hide');
  });
  $$('#r2Speed .speed-btn').forEach(b => b.addEventListener('click', () => {
    setR2Rate(Number(b.dataset.rate) || 1);
    if (TTS.speaking) { TTS.stop(); Toast('语速已切到 ' + RT.r2.rate + '×，再点一次播放'); }
  }));
  $('#r2TextBtn').addEventListener('click', () => {
    const w = $('#r2TextWrap');
    const show = w.classList.contains('hide');
    w.classList.toggle('hide', !show);
    $('#r2TextBtn').textContent = show ? '隐藏文本' : '显示文本';
  });
}

$('#r2Rec').addEventListener('click', async () => {
  const btn = $('#r2Rec');
  if (!Rec.supported) { Toast('此浏览器不支持录音，请用 Chrome'); return; }
  if (!RT.r2.recording) {
    try {
      await Rec.start();
      RT.r2.recording = true;
      btn.textContent = '■ 停止录音';
      btn.classList.remove('btn-purple'); btn.classList.add('btn-red');
      startMicWatch('#r2MicHint');
    } catch (e) {
      $('#r2MicHint').textContent = '';
      Toast(Rec.micErrorName(e));
    }
  } else {
    stopMicWatch();
    const r = await Rec.stop();
    RT.r2.recording = false;
    btn.textContent = '● 重新录音（第 4 遍）';
    btn.classList.add('btn-purple'); btn.classList.remove('btn-red');
    const bad = judgeRecording(r);
    if (bad) {
      $('#r2MicHint').textContent = bad;
      $('#r2Audio').classList.add('hide');
      $('#r2Compare').classList.add('hide');
      Toast(bad);
      return;
    }
    const a = $('#r2Audio');
    a.src = r.url; a.classList.remove('hide');
    $('#r2Compare').classList.remove('hide');
    $('#r2MicHint').textContent = `已录 ${r.duration} 秒 · 峰值 ${Math.round(r.peak * 100)}%`;
    AudioDB.put('r2-' + Store.today(), r.blob).catch(() => {});
    Toast('录音好了，点「原声 ↔ 我的录音」连着听一遍');
    runR2Analysis(getMat(), r.blob);
  }
});

/* ============================================================
   语音分析（环 2 跟读 / 环 3 复述 / 月度独白共用）
   ============================================================ */
function asrProgressText(info) {
  if (!info) return '分析中…';
  if (info.stage === 'decode') return '解码录音…';
  if (info.stage === 'download') return `首次使用：下载本机识别模型（只下一次）… ${info.pct != null ? info.pct + '%' : ''}`;
  if (info.stage === 'model') return '准备识别模型…';
  if (info.stage === 'transcribe') return `本机转写第 ${info.chunk}/${info.total} 段…（约十几秒一段，音频不上传）`;
  if (info.stage === 'finish') return '汇总指标…';
  return '分析中…';
}
const fmtSec = s => (s >= 60 ? Math.floor(s / 60) + ':' + String(Math.round(s % 60)).padStart(2, '0') : Math.round(s * 10) / 10 + 's');

function asrPanelHTML(title, res, extraRight) {
  const f0 = res.f0;
  return `<div class="asr-panel">
    <div class="between mb6">
      <b class="small">${esc(title)}</b>
      <span class="xs sec">${esc((Speech.MODELS[res.model] || Speech.MODELS.base).label)} · 本机识别 ${res.dur} 秒</span>
    </div>
    <div class="asr-grid">
      <div class="asr-stat"><div class="k">说出的词数</div><div class="v mono">${res.words}</div><div class="s">自动转写计数</div></div>
      <div class="asr-stat"><div class="k">≥2 秒停顿</div><div class="v mono" style="color:${res.pauses2 ? 'var(--orange)' : 'var(--green)'}">${res.pauses2}</div><div class="s">≥1 秒 ${res.pauses1 + res.pauses2} 次</div></div>
      <div class="asr-stat"><div class="k">WPM</div><div class="v mono">${res.wpm}</div><div class="s">按整段计时</div></div>
      <div class="asr-stat"><div class="k">有效语速</div><div class="v mono">${res.articulation}</div><div class="s">扣除停顿</div></div>
      <div class="asr-stat"><div class="k">填充词</div><div class="v mono">${res.fillers}</div><div class="s">um / uh / er…</div></div>
      <div class="asr-stat"><div class="k">内容覆盖</div><div class="v mono">${res.coverage == null ? '—' : res.coverage + '%'}</div><div class="s">材料实词出现率</div></div>
      <div class="asr-stat"><div class="k">语调幅度</div><div class="v mono">${f0 ? f0.range : '—'}</div><div class="s">半音${f0 ? ' · 起伏 ' + f0.std : ''}</div></div>
    </div>
    ${extraRight || ''}
    ${res.pauses && res.pauses.length ? `<div class="xs sec mb6">停顿位置：${res.pauses.map(p => fmtSec(p.t) + ' 停 ' + fmtSec(p.len)).join(' · ')}</div>` : ''}
    ${f0 && f0.contour && f0.contour.length > 3 ? pitchSpark(f0) : ''}
    <details class="mt6"><summary class="xs sec">转写文本（核对用）</summary><div class="small mt6">${esc(res.text || '（没识别到内容）')}</div></details>
    <div class="xs sec mt6">词数、停顿由本机 Whisper 识别 + 能量分段算出，不是手填；识别会把口音重、说错的词转成别的词——看趋势，别纠结单个数字。</div>
  </div>`;
}

/* 音高轮廓 sparkline：以中位音高为 0，看起伏 */
function pitchSpark(f0) {
  const pts = f0.contour;
  const W = 520, H = 54, pad = 6;
  const maxAbs = Math.max(3, ...pts.map(p => Math.abs(p[1])));
  const n = pts.length;
  const X = i => pad + i * (W - pad * 2) / (n - 1);
  const Y = st => H / 2 - (st / maxAbs) * (H / 2 - pad);
  const d = pts.map((p, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join(' ');
  return `<svg class="asr-spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="音高轮廓">
    <line x1="${pad}" y1="${H / 2}" x2="${W - pad}" y2="${H / 2}" stroke="#e5e7eb" stroke-width="1"/>
    <path d="${d}" fill="none" stroke="#ea580c" stroke-width="1.8" stroke-linejoin="round"/>
  </svg>
  <div class="xs sec" style="margin-top:-2px">音高轮廓（中间线 = 你的中位音高 ${f0.median} Hz，上下各 ${maxAbs} 半音；线越平 = 语调越平）</div>`;
}

function renderR2Analysis(res, refAc, mat) {
  const panel = $('#r2Analysis');
  if (!panel) return;
  if (!res || !res.ok) {
    panel.classList.remove('hide');
    panel.innerHTML = `<div class="asr-panel"><b class="small">跟读分析没做出来</b><div class="xs sec mt6">${esc(res && res.error ? res.error : '原因不明')}</div></div>`;
    return;
  }
  const al = res.align;
  const refWpm = refAc ? Math.round(Speech.tokenize(mat.text).length / Math.max(0.5, (refAc.dur - 0.5) / 60)) : null;
  const maxPause = res.pauses.length ? Math.max(...res.pauses.map(p => p.len)) : 0;
  const wordsHTML = al ? al.ops.map(o => {
    if (o.t === 'same') return `<span class="dw">${esc(o.ref)}</span>`;
    if (o.t === 'miss') return `<b class="dw-miss">${esc(o.ref)}</b>`;
    if (o.t === 'sub') return `<span class="pair"><s class="dw-extra">${esc(o.ref)}</s><span class="arrow">→</span><b class="dw-sub">${esc(o.hyp)}</b></span>`;
    return `<s class="dw-extra">${esc(o.hyp)}</s>`;
  }).join(' ') : '';
  const rows = [
    `<div class="asr-stat"><div class="k">与原文一致</div><div class="v mono" style="color:${al && al.accuracy >= 90 ? 'var(--green)' : al && al.accuracy >= 75 ? 'var(--orange)' : 'var(--red)'}">${al ? al.accuracy + '%' : '—'}</div><div class="s">漏 ${al ? al.miss.length : 0} · 换 ${al ? al.sub.length : 0} · 多 ${al ? al.extra.length : 0}</div></div>`,
    `<div class="asr-stat"><div class="k">语速</div><div class="v mono">${res.wpm}</div><div class="s">${refWpm ? '原声约 ' + refWpm + ' WPM' : 'WPM'}</div></div>`,
    `<div class="asr-stat"><div class="k">停顿 ≥1 秒</div><div class="v mono">${res.pauses1 + res.pauses2}</div><div class="s">最长 ${maxPause ? maxPause.toFixed(1) + ' 秒' : '无'}</div></div>`,
    `<div class="asr-stat"><div class="k">语调幅度</div><div class="v mono">${res.f0 ? res.f0.range : '—'}</div><div class="s">${refAc && refAc.f0 ? '原声 ' + refAc.f0.range + ' 半音' : '半音'}</div></div>`,
    `<div class="asr-stat"><div class="k">音高起伏</div><div class="v mono">${res.f0 ? res.f0.std : '—'}</div><div class="s">${refAc && refAc.f0 ? '原声 ' + refAc.f0.std + ' 半音' : '半音'}</div></div>`
  ].join('');
  const notes = [];
  if (al && al.miss.length) notes.push(`<b>漏读/没听清：</b>${al.miss.map(esc).join(' · ')}`);
  if (al && al.sub.length) notes.push(`<b>疑似读错（原文 → 识别到）：</b>${al.sub.map(s => esc(s.ref) + ' → ' + esc(s.hyp)).join(' · ')}`);
  if (al && al.extra.length) notes.push(`<b>多读：</b>${al.extra.map(esc).join(' · ')}`);
  if (refAc && refAc.f0 && res.f0) {
    const d = Math.round((res.f0.range - refAc.f0.range) * 10) / 10;
    if (d <= -2) notes.push(`<b>语调比原声平 ${Math.abs(d)} 个半音</b>：句末和重音处多给一点高低差`);
    else if (d >= 2) notes.push(`<b>语调比原声起伏大 ${d} 个半音</b>：跟读时贴近原声的节奏，不用额外夸张`);
  }
  panel.classList.remove('hide');
  panel.innerHTML = `<div class="asr-panel">
    <div class="between mb6"><b class="small">跟读分析（第 4 遍录音）</b><span class="xs sec">${esc((Speech.MODELS[res.model] || Speech.MODELS.base).label)} · 本机识别</span></div>
    <div class="asr-grid">${rows}</div>
    ${wordsHTML ? `<div class="diff-line mt6">${wordsHTML}</div>` : ''}
    ${notes.length ? `<div class="xs mt6" style="line-height:1.9">${notes.join('<br>')}</div>` : ''}
    ${res.f0 && res.f0.contour && res.f0.contour.length > 3 ? pitchSpark(res.f0) : ''}
    <details class="mt6"><summary class="xs sec">转写文本（核对用）</summary><div class="small mt6">${esc(res.text || '（没识别到内容）')}</div></details>
    <div class="xs sec mt6">「疑似读错」是识别结果与原文对不上——可能是发音问题，也可能是识别模型没听出来，回听确认一下。</div>
  </div>`;
}

async function runR2Analysis(mat, blob) {
  const panel = $('#r2Analysis');
  if (!panel) return;
  panel.classList.remove('hide');
  panel.innerHTML = `<div class="asr-panel"><div class="xs sec" id="r2AsrState">正在分析第 4 遍录音…</div></div>`;
  /* 原声：只解码算音高和语速参考，不跑识别 */
  const refP = (async () => {
    if (RT.r2.refAc && RT.r2.refAc.id === mat.id) return RT.r2.refAc.val;
    let val = null;
    try {
      const src = await Clip.srcFor(mat);
      if (src && src.src) {
        const rb = await (await fetch(src.src)).blob();
        val = await Speech.acousticOnly(rb);
      }
    } catch (e) { val = null; }
    RT.r2.refAc = { id: mat.id, val };
    return val;
  })();
  const [res, refAc] = await Promise.all([
    Speech.analyze(blob, {
      reference: mat.text,
      onProgress: info => { const el = $('#r2AsrState'); if (el) el.textContent = asrProgressText(info); }
    }),
    refP
  ]);
  RT.r2.lastRes = res;
  renderR2Analysis(res, refAc, mat);
}

/* 录音电平监视：直接显示麦克风有没有吃到声音（实测，不是装饰） */
let micWatch = null;
function startMicWatch(hintId) {
  stopMicWatch();
  const el = $(hintId);
  if (!el) return;
  micWatch = setInterval(() => {
    const lv = Rec.level, pk = Rec.peak;
    if (pk < 0.02) {
      el.innerHTML = '<b style="color:var(--red)">麦克风没有输入</b>：检查系统默认麦克风、是否静音、是否被别的程序占用';
    } else {
      const db = lv > 0.001 ? Math.round(20 * Math.log10(lv)) : -60;
      el.innerHTML = `<b style="color:var(--green)">麦克风正常</b> · 当前 ${Math.round(lv * 100)}%（${db} dB）· 峰值 ${Math.round(pk * 100)}%`;
    }
  }, 250);
}
function stopMicWatch() { if (micWatch) { clearInterval(micWatch); micWatch = null; } }

/* 录完先判断「到底录到东西没有」，别用一句"录音好了"掩盖空文件 */
function judgeRecording(r) {
  if (!r) return '没录到音频：麦克风没打开，或刚开始就停了，重录一次';
  if (!r.blob || r.blob.size < 2000) return `录音是空的（${r.blob ? r.blob.size : 0} 字节）：麦克风没送出数据，检查系统输入设备`;
  if (r.peak !== undefined && r.peak < 0.02) return '录到了但没有声音（峰值≈0）：麦克风没拾到音，检查系统麦克风有没有静音、是否选错设备';
  return '';
}

/* 原声 ↔ 我的录音：连着放，比"存档"有用得多 */
let comparing = false;
$('#r2Compare').addEventListener('click', async () => {
  if (comparing) return;
  const mat = getMat();
  const clip = $('#r2ClipAudio');
  const mine = $('#r2Audio');
  if (!mine.getAttribute('src')) { Toast('先录一遍'); return; }
  comparing = true;
  const btn = $('#r2Compare');
  const once = (el, from) => new Promise(res => {
    try { el.currentTime = from || 0; } catch (e) {}
    const done = () => { el.onended = null; el.onerror = null; res(); };
    el.onended = done; el.onerror = done;
    el.play().catch(done);
  });
  if (Clip.ref(mat) && clip.getAttribute('src')) {
    const st = clipState(2);
    btn.textContent = '▶ 听原声…';
    await once(clip, st.a != null ? st.a : 0);
  }
  btn.textContent = '▶ 听我的…';
  await once(mine, 0);
  btn.textContent = '⇄ 原声 ↔ 我的录音（连着放）';
  comparing = false;
});

$('#r2Done').addEventListener('click', () => {
  const loops = { ...RT.r2.loops };
  if (Object.keys(loops).length < 4) { Toast('5 遍里至少标记完成前 4 遍'); return; }
  const notes = $('#r2Notes').value.trim();
  const s = Store.patchSession(Store.today(), { ring2: { minutes: 15, loops, notes } });
  setRingStatus(2, s.ring2);
  $('#ring3').classList.remove('locked');
  updateProgressBadge();
  Toast('跟读完成');
});

/* ---------- 环 3：复述 ---------- */
const R3_PLAN = [120, 90, 60];
$('#r3Start').addEventListener('click', async () => {
  if (RT.r3.round >= 3) { Toast('三遍已完成'); return; }
  const dur = R3_PLAN[RT.r3.round];
  RT.r3.remain = dur;
  $('#r3Stop').classList.remove('hide');
  $('#r3Start').disabled = true;
  updateR3Timer();

  /* 录音（结束后自动分析：本机 Whisper 转写 + 声学测量） */
  if (Rec.supported) {
    try {
      await Rec.start();
      RT.r3.rec = true;
      $('#r3Analysis').classList.add('hide');
      $('#r3MicHint').textContent = '正在录音…说完记得点「结束这一遍」';
      startMicWatch('#r3MicHint');
    } catch (e) {
      RT.r3.rec = false;
      $('#r3MicHint').textContent = '本遍没录音：' + Rec.micErrorName(e);
    }
  }

  RT.r3.timer = setInterval(async () => {
    RT.r3.remain--;
    updateR3Timer();
    if (RT.r3.remain <= 0) await stopR3Round(true);
  }, 1000);
});

function updateR3Timer() {
  const t = Math.max(0, RT.r3.remain);
  const el = $('#r3Timer');
  el.textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  el.className = 'timer' + (t <= 10 ? ' danger' : t <= 30 ? ' warn' : '');
}

$('#r3Stop').addEventListener('click', () => stopR3Round(false));

async function stopR3Round(auto) {
  clearInterval(RT.r3.timer);
  RT.r3.timer = null;
  $('#r3Stop').classList.add('hide');

  const roundNo = RT.r3.round + 1;
  let dur = R3_PLAN[RT.r3.round], blob = null;
  stopMicWatch();
  if (RT.r3.rec) {
    const r = await Rec.stop();
    RT.r3.rec = false;
    const bad = judgeRecording(r);
    if (r && !bad) {
      const a = $('#r3Audio'); a.src = r.url; a.classList.remove('hide');
      AudioDB.put('r3-' + Store.today() + '-' + RT.r3.round, r.blob).catch(() => {});
      dur = Math.max(20, r.duration || dur);
      blob = r.blob;
      $('#r3MicHint').textContent = `本遍已录 ${r.duration} 秒 · 峰值 ${Math.round(r.peak * 100)}%`;
    } else {
      $('#r3MicHint').textContent = '本遍没录上：' + bad;
      Toast(bad);
    }
  }

  /* 自动分析：本机转写算词数 + 能量分段算停顿 + 语调（音频不出本机） */
  const panel = $('#r3Analysis');
  let res = null;
  if (blob) {
    panel.classList.remove('hide');
    panel.innerHTML = `<div class="asr-panel"><div class="xs sec" id="r3AsrState">正在分析第 ${roundNo} 遍…</div></div>`;
    $('#r3Start').disabled = true;
    res = await Speech.analyze(blob, {
      reference: getMat().text,
      onProgress: info => { const el = $('#r3AsrState'); if (el) el.textContent = asrProgressText(info); }
    });
  }

  if (res && res.ok) {
    RT.r3.results.push({
      round: roundNo, words: res.words, dur: Math.round(res.dur), auto: !!auto,
      wpm: res.wpm, articulation: res.articulation, pauses2: res.pauses2,
      pauses: res.pauses, pauseTotal: res.pauseTotal, fillers: res.fillers,
      coverage: res.coverage, f0: res.f0, text: res.text
    });
    $('#r3Words').value = res.words;
    $('#r3Pauses').value = res.pauses2;
    panel.innerHTML = asrPanelHTML(`第 ${roundNo} 遍 · 自动分析`, res);
    renderR3Rounds();
    $('#r3WpmHint').textContent = `第 ${roundNo} 遍：${res.words} 词 / ${Math.round(res.dur)} 秒 = ${res.wpm} WPM（有效语速 ${res.articulation} · ≥2 秒停顿 ${res.pauses2} 次）—— 已自动填好，直接点「完成本环」。`;
  } else {
    RT.r3.results.push({ round: roundNo, words: 0, dur: Math.round(dur), auto: !!auto, err: res && res.error });
    if (res && res.error) {
      panel.classList.remove('hide');
      panel.innerHTML = `<div class="asr-panel"><b class="small">第 ${roundNo} 遍没分析成功</b><div class="xs sec mt6">${esc(res.error)}</div><div class="xs sec mt6">可以在下面手填词数和停顿，或重录这一遍。</div></div>`;
    }
    $('#r3WpmHint').textContent = `第 ${roundNo} 遍：没拿到词数（${res && res.error ? res.error : '没录上音'}）—— 手填一下，或下一遍重录。`;
  }

  RT.r3.round++;

  if (RT.r3.round === 2) {
    /* 第 2 遍之后必须插 30 秒调整：否则第三遍只是重复，不会有语言增长 */
    $('#r3Adjust').classList.remove('hide');
    $('#r3Start').disabled = true;
    $('#r3Start').textContent = '先做 30 秒调整';
    Toast('两遍说完了。花 30 秒挑一个卡住的表达，换成你会说的说法');
  } else if (RT.r3.round < 3) {
    $('#r3Start').disabled = false;
    $('#r3Start').textContent = `▶ 第 ${RT.r3.round + 1} 遍（${R3_PLAN[RT.r3.round] / 60} 分钟）`;
    Toast('这一遍记下了。再来一遍，只求停顿更少');
  } else {
    $('#r3Start').disabled = true;
    $('#r3Start').textContent = '三遍完成';
    Toast('三遍完成，词数和停顿都自动填好了，点「完成本环」收工');
  }
}

/* 三遍放在一起看：4/3/2 的进步是「停顿变少、说得更多」，不是单纯变快 */
function renderR3Rounds() {
  const box = $('#r3Rounds');
  const rows = RT.r3.results.filter(r => r.words);
  if (rows.length < 2) { box.classList.add('hide'); return; }
  const best = Math.min(...rows.map(r => r.pauses2));
  box.classList.remove('hide');
  box.innerHTML = `<div class="asr-panel">
    <b class="small">三遍对比（自动）</b>
    <div class="table-wrap mt6"><table>
      <thead><tr><th>遍</th><th>词数</th><th>WPM</th><th>有效语速</th><th>≥2 秒停顿</th><th>停顿合计</th><th>语调幅度</th></tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td class="mono">${r.round}</td>
        <td class="mono">${r.words}</td>
        <td class="mono">${r.wpm}</td>
        <td class="mono">${r.articulation}</td>
        <td class="mono">${r.pauses2 === best ? `<span class="badge badge-green">${r.pauses2}</span>` : r.pauses2}</td>
        <td class="mono">${r.pauseTotal != null ? r.pauseTotal + 's' : '—'}</td>
        <td class="mono">${r.f0 ? r.f0.range : '—'}</td>
      </tr>`).join('')}</tbody>
    </table></div>
    <div class="xs sec mt6">目标：第 3 遍比第 1 遍「≥2 秒停顿」更少、词数更多；速度变快但停顿没少 = 只是重复，不算长进。</div>
  </div>`;
}

/* 30 秒调整：填了才算，跳过要明说 */
function closeR3Adjust() {
  $('#r3Adjust').classList.add('hide');
  $('#r3Start').disabled = false;
  $('#r3Start').textContent = `▶ 第 ${Math.min(RT.r3.round + 1, 3)} 遍（${(R3_PLAN[RT.r3.round] || 60) / 60} 分钟）`;
}
$('#r3AdjustOk').addEventListener('click', () => {
  const stuck = $('#r3Stuck').value.trim();
  const swap = $('#r3Swap').value.trim();
  if (!stuck || !swap) { Toast('两栏都填一下，这一步才算数'); return; }
  RT.r3.adjust = { stuck, swap };
  closeR3Adjust();
  Toast('记下了。第三遍把那个说法用出来');
});
$('#r3AdjustSkip').addEventListener('click', () => {
  RT.r3.adjust = { skipped: true };
  closeR3Adjust();
  Toast('跳过了调整：这一遍只会更快，不会更好');
});

$('#r3Done').addEventListener('click', () => {
  const words = Number($('#r3Words').value) || 0;
  const pauses = Number($('#r3Pauses').value) || 0;
  const last = RT.r3.results[RT.r3.results.length - 1];
  const dur = last ? last.dur : 60;
  const wpm = words ? Math.round(words / (dur / 60)) : 0;
  if (!wpm) { Toast('等本机分析填上词数，或手动填一个'); return; }
  const roundData = RT.r3.results.filter(r => r.words).map(r => ({
    round: r.round, words: r.words, wpm: r.wpm, articulation: r.articulation,
    pauses2: r.pauses2, pauseTotal: r.pauseTotal, f0range: r.f0 ? r.f0.range : null, dur: r.dur
  }));
  const auto = !!(last && last.words);
  const s = Store.patchSession(Store.today(), {
    ring3: {
      wpm, pauses, words, seconds: Math.round(dur), rounds: RT.r3.results.length, minutes: 15,
      adjust: RT.r3.adjust || null, auto,
      articulation: last.articulation != null ? last.articulation : null,
      fillers: last.fillers != null ? last.fillers : null,
      coverage: last.coverage != null ? last.coverage : null,
      f0: last.f0 || null,
      transcript: last.text ? String(last.text).slice(0, 1200) : '',
      roundData
    }
  });
  setRingStatus(3, s.ring3);
  $('#ring4').classList.remove('locked');
  updateProgressBadge();
  Toast(`记录：${words} 词 · ${wpm} WPM · ≥2 秒停顿 ${pauses} 次${auto ? '（自动分析）' : ''}`);
});

/* ---------- 环 4：泛听 ---------- */
$('#r4Start').addEventListener('click', () => {
  if (RT.r4.running) return;
  RT.r4.running = true;
  RT.r4.sec = 0;
  $('#r4Stop').classList.remove('hide');
  $('#r4Start').disabled = true;
  RT.r4.timer = setInterval(() => {
    RT.r4.sec++;
    const m = Math.floor(RT.r4.sec / 60), s = RT.r4.sec % 60;
    $('#r4Timer').textContent = m + ':' + String(s).padStart(2, '0');
  }, 1000);
});
$('#r4Stop').addEventListener('click', () => {
  clearInterval(RT.r4.timer);
  RT.r4.running = false;
  $('#r4Stop').classList.add('hide');
  $('#r4Start').disabled = false;
});
$('#r4Done').addEventListener('click', () => {
  clearInterval(RT.r4.timer);
  RT.r4.running = false;
  const manual = Number($('#r4Minutes').value) || 0;
  const mins = manual || Math.max(1, Math.round(RT.r4.sec / 60));
  const s = Store.patchSession(Store.today(), { ring4: { minutes: mins } });
  setRingStatus(4, s.ring4);
  updateProgressBadge();
  Toast(`泛听 ${mins} 分钟已记录`);
});

/* ---------- 收工 ---------- */
$('#btnFinishDay').addEventListener('click', () => {
  const s = currentSession();
  if (!s.ring1) { Toast('至少要完成环 1 才算打卡'); return; }
  Store.bumpMaterial(s.materialId);
  $('#streakChip').textContent = '🔥 ' + Store.streak() + ' 天';
  openModal(`
    <h2>今日完成 ✅</h2>
    <p class="small sec">${esc(s.materialTitle)} · 听写 ${s.ring1.accuracy}%${s.ring3 ? ' · ' + s.ring3.wpm + ' WPM' : ''}</p>
    <div class="divider"></div>
    <p class="small">明天同一时间回来。连续 ${Store.streak()} 天。</p>
    <div class="row mt16">
      <button class="btn btn-primary" id="mClose">好</button>
      <button class="btn btn-outline" id="mProgress">看成长曲线</button>
    </div>`);
  $('#mClose').addEventListener('click', closeModal);
  $('#mProgress').addEventListener('click', () => { closeModal(); switchTab('progress'); });
  renderToday();
});

$('#btnSwapMaterial').addEventListener('click', () => {
  const st = Store.state;
  const pool = st.materials.filter(m => m.level === (st.profile.level || 'B1'));
  const s = currentSession();
  const others = pool.filter(m => m.id !== s.materialId);
  if (!others.length) { Toast('这个级别只有一段材料'); return; }
  const next = others[Math.floor(Math.random() * others.length)];
  s.materialId = next.id; s.materialTitle = next.title;
  s.ring1 = null; s.ring2 = null; s.ring3 = null;
  Store.save();
  RT.r1.plays = {}; RT.r2.loops = {}; RT.r3 = { round: 0, timer: null, remain: 0, results: [], rec: false, sr: false };
  $('#r1Input').value = ''; $('#r1Result').classList.add('hide');
  renderToday();
  Toast('换成：' + next.title);
});

function updateProgressBadge() {
  const s = currentSession();
  $('#planProgress').textContent = Store.completedRings(s) + ' / 4';
}

function restoreRings(s) {
  if (s.ring1) {
    $('#r1Input').value = s.ring1.typed || '';
    $('#matTextWrap').classList.remove('hide');
  }
  if (s.ring2 && s.ring2.notes) $('#r2Notes').value = s.ring2.notes;
  if (s.ring3) {
    $('#r3Words').value = s.ring3.words || '';
    $('#r3Pauses').value = s.ring3.pauses || '';
  }
  $('#ring1').classList.toggle('done', !!s.ring1);
}

/* ---------- 折叠 ---------- */
$$('.ring-head').forEach(h => {
  h.addEventListener('click', () => {
    const card = h.closest('.ring');
    if (card.classList.contains('locked')) { Toast('先完成上一环'); return; }
    card.classList.toggle('open');
  });
});

/* ============================================================
   校准测试
   ============================================================ */
$('#btnStartPlacement').addEventListener('click', () => runPlacement());
$('#btnRetake').addEventListener('click', () => runPlacement());

function runPlacement() {
  let i = 0, plays = 0, results = [], typed = '';
  const total = PLACEMENT.length;

  const step = () => {
    if (i >= total) { finishPlacement(results); return; }
    plays = 0; typed = '';
    const item = PLACEMENT[i];
    openModal(`
      <h2>校准测试 · ${i + 1} / ${total}</h2>
      <p class="xs sec">${item.level} 难度 · 最多听 3 遍，写下你听到的整句</p>
      <div class="player mt16">
        <button class="play-btn" id="pPlay">▶</button>
        <span class="play-count" id="pCount">已听 0/3</span>
      </div>
      <p class="xs sec mt6">原声播放（不依赖浏览器语音包）。听不清就再点一次，最多 3 遍</p>
      <audio id="pAudio" src="assets/audio/placement-${i + 1}.mp3?v=11" preload="auto" class="ghost-audio"></audio>
      <textarea id="pInput" rows="3" placeholder="Type what you hear..."></textarea>
      <div class="row mt16">
        <button class="btn btn-primary" id="pNext">下一句</button>
        <button class="btn btn-ghost btn-sm" id="pSkip">跳过这句</button>
      </div>`);
    $('#pPlay').addEventListener('click', async () => {
      if (plays >= 3) { Toast('最多 3 遍'); return; }
      plays++;
      $('#pCount').textContent = `已听 ${plays}/3`;
      const a = $('#pAudio');
      a.currentTime = 0;
      a.playbackRate = 0.95;
      try {
        await a.play();
      } catch (e) {
        /* 原声放不出来才退回 TTS；TTS 也没英文语音就明说，别静默 */
        if (ttsReady()) await TTS.playSentence(item.text, { rate: 0.95 });
        else Toast('这一句的音频没加载出来：检查网络后刷新；或到设置里给浏览器装英文语音包');
      }
    });
    $('#pInput').addEventListener('input', e => { typed = e.target.value; });
    $('#pNext').addEventListener('click', () => {
      results.push({ tier: item.tier, accuracy: Store.diff(typed, item.text).accuracy });
      i++; step();
    });
    $('#pSkip').addEventListener('click', () => {
      results.push({ tier: item.tier, accuracy: 0 });
      i++; step();
    });
  };
  step();
}

function finishPlacement(results) {
  const byTier = {};
  results.forEach(r => { (byTier[r.tier] = byTier[r.tier] || []).push(r.accuracy); });
  const avg = t => {
    const a = byTier[t] || [];
    return a.length ? Math.round(a.reduce((x, y) => x + y, 0) / a.length) : 0;
  };
  const t1 = avg(1), t2 = avg(2), t3 = avg(3), t4 = avg(4);
  let level = 'A2';
  if (t2 >= 70) level = 'B1';
  if (t3 >= 70) level = 'B2';
  if (t4 >= 70) level = 'C1';
  const overall = Math.round(results.reduce((a, b) => a + b.accuracy, 0) / results.length);

  Store.state.profile.level = level;
  Store.state.profile.placement = { score: overall, tiers: { t1, t2, t3, t4 }, date: Store.today() };
  Store.save();

  openModal(`
    <h2>定级完成：${level}</h2>
    <div class="result-grid">
      <div class="result-stat"><div class="k">总正确率</div><div class="v">${overall}%</div></div>
      <div class="result-stat"><div class="k">A2 级</div><div class="v">${t1}%</div></div>
      <div class="result-stat"><div class="k">B1 级</div><div class="v">${t2}%</div></div>
      <div class="result-stat"><div class="k">B2 级</div><div class="v">${t3}%</div></div>
      <div class="result-stat"><div class="k">C1 级</div><div class="v">${t4}%</div></div>
    </div>
    <p class="small sec">${LEVELS[level].note}。目标语速 ${LEVELS[level].wpmMin}–${LEVELS[level].wpmMax} WPM。</p>
    <div class="row mt16"><button class="btn btn-primary" id="pDone">开始今日训练</button></div>`);
  $('#pDone').addEventListener('click', () => { closeModal(); renderToday(); switchTab('today'); });
}

/* ============================================================
   成长曲线
   ============================================================ */
function renderProgress() {
  const st = Store.state, p = st.profile;
  const t = Store.totals();
  const acc = Store.avgLast('accuracy', 7);
  const wpm = Store.avgLast('wpm', 7);
  const cfg = LEVELS[p.level || 'B1'];

  $('#kpiGrid').innerHTML = `
    <div class="dash-card orange"><div class="label">连续天数</div><div class="value">${Store.streak()}<small>天</small></div><div class="sub">最长 ${Store.longestStreak()} 天</div></div>
    <div class="dash-card accent"><div class="label">听写正确率</div><div class="value">${acc == null ? '—' : Math.round(acc) + '%'}</div><div class="sub">近 7 次均值 · 目标 ${cfg.pass}%</div></div>
    <div class="dash-card purple"><div class="label">语速 WPM</div><div class="value">${wpm == null ? '—' : Math.round(wpm)}</div><div class="sub">目标 ${cfg.wpmMin}–${cfg.wpmMax}</div></div>
    <div class="dash-card green"><div class="label">累计时长</div><div class="value">${Math.round(t.minutes / 60)}<small>小时</small></div><div class="sub">${t.days} 天 · ${t.minutes} 分钟</div></div>
    <div class="dash-card teal"><div class="label">已复习卡片</div><div class="value">${t.cards}<small>张</small></div><div class="sub">到期 ${Store.dueCards().length} 张</div></div>`;

  const accS = Store.series('accuracy');
  const wpmS = Store.series('wpm');
  const rawMin = {};
  Store.series('minutes').forEach(p => { rawMin[p.date] = p.v; });
  const minS = [];
  for (let i = 29; i >= 0; i--) {
    const d = Store.addDays(Store.today(), -i);
    minS.push({ date: d, v: rawMin[d] || 0 });
  }

  $('#charts').innerHTML = `
    <div class="chart-wrap">
      <div class="chart-head"><h3>听写正确率</h3>
        <div class="legend"><span><i style="background:#2563eb"></i>每次</span><span><i style="background:#93bbf7"></i>7 次移动平均</span><span><i style="background:#16a34a"></i>通过线 ${cfg.pass}%</span></div></div>
      <div id="chartAcc"></div>
    </div>
    <div class="chart-wrap">
      <div class="chart-head"><h3>语速 WPM</h3>
        <div class="legend"><span><i style="background:#ea580c"></i>每次复述</span><span><i style="background:#16a34a"></i>目标区间</span></div></div>
      <div id="chartWpm"></div>
    </div>
    <div class="chart-wrap">
      <div class="chart-head"><h3>每日投入（分钟）</h3><div class="legend"><span>近 30 天</span></div></div>
      <div id="chartMin"></div>
    </div>`;

  drawLine($('#chartAcc'), accS, { color: '#2563eb', roll: 7, target: { y: cfg.pass, band: null }, yMin: 40, yMax: 100, unit: '%' });
  drawLine($('#chartWpm'), wpmS, { color: '#ea580c', roll: 0, band: { lo: cfg.wpmMin, hi: cfg.wpmMax }, yMin: Math.max(40, cfg.wpmMin - 30), yMax: cfg.wpmMax + 20, unit: '' });
  drawBars($('#chartMin'), minS, { color: '#7c3aed', unit: '分' });

  renderHeat();
  renderAssess();
  renderHistory();
}

function chartFrame(w, h) {
  return { w, h, pl: 40, pr: 14, pt: 16, pb: 26 };
}
function niceScale(lo, hi, target) {
  target = target || 4;
  if (!(hi > lo)) hi = lo + 1;
  const raw = (hi - lo) / target;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * mag;
  const nlo = Math.floor(lo / step) * step;
  const nhi = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = nlo; v <= nhi + step * 0.001; v += step) ticks.push(Math.round(v * 100) / 100);
  return { lo: nlo, hi: nhi, ticks };
}

function drawLine(el, data, opt) {
  if (!data.length) { el.innerHTML = `<div class="empty-state"><div class="icon">📈</div><p>还没有数据。先完成几天训练。</p></div>`; return; }
  const F = chartFrame(660, 220);
  const vals = data.map(d => d.v);
  const sc = niceScale(Math.min(...vals, opt.yMin ?? 0), Math.max(...vals, opt.yMax ?? 100), 4);
  const lo = sc.lo, hi = sc.hi;
  const n = data.length;
  const X = i => F.pl + (n === 1 ? (F.w - F.pl - F.pr) / 2 : i * (F.w - F.pl - F.pr) / (n - 1));
  const Y = v => F.h - F.pb - ((v - lo) / (hi - lo)) * (F.h - F.pt - F.pb);
  const path = data.map((d, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(d.v).toFixed(1)).join(' ');
  const area = path + ` L${X(n - 1).toFixed(1)} ${F.h - F.pb} L${X(0).toFixed(1)} ${F.h - F.pb} Z`;

  let grid = '', labels = '';
  sc.ticks.forEach(v => {
    const y = Y(v);
    grid += `<line class="grid-line" x1="${F.pl}" y1="${y}" x2="${F.w - F.pr}" y2="${y}"/>`;
    labels += `<text x="${F.pl - 7}" y="${y + 3.5}" text-anchor="end">${Math.round(v)}${opt.unit || ''}</text>`;
  });
  let xl = '';
  [0, Math.floor((n - 1) / 2), n - 1].filter((v, i, a) => a.indexOf(v) === i).forEach(i => {
    xl += `<text x="${X(i)}" y="${F.h - 8}" text-anchor="middle">${data[i].date.slice(5)}</text>`;
  });

  let band = '';
  if (opt.band) {
    const y1 = Y(Math.min(opt.band.hi, hi)), y2 = Y(Math.max(opt.band.lo, lo));
    band = `<rect class="target-band" x="${F.pl}" y="${y1}" width="${F.w - F.pl - F.pr}" height="${Math.max(2, y2 - y1)}"/>`;
  }
  let tline = '';
  if (opt.target && opt.target.y != null) {
    tline = `<line class="target-line" x1="${F.pl}" y1="${Y(opt.target.y)}" x2="${F.w - F.pr}" y2="${Y(opt.target.y)}"/>`;
  }
  let roll = '';
  if (opt.roll) {
    const r = Store.rolling(data, opt.roll);
    roll = `<path d="${r.map((d, i) => (i ? 'L' : 'M') + X(i).toFixed(1) + ' ' + Y(d.v).toFixed(1)).join(' ')}" fill="none" stroke="#93bbf7" stroke-width="2.5" stroke-linecap="round"/>`;
  }
  const dots = data.map((d, i) => `<circle cx="${X(i)}" cy="${Y(d.v)}" r="${n > 40 ? 1.8 : 3}" fill="${opt.color}"/>`).join('');

  el.innerHTML = `<svg class="chart" viewBox="0 0 ${F.w} ${F.h}" preserveAspectRatio="xMidYMid meet">
    <defs><linearGradient id="g${opt.color.replace('#','')}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${opt.color}" stop-opacity=".18"/><stop offset="100%" stop-color="${opt.color}" stop-opacity="0"/>
    </linearGradient></defs>
    ${band}${grid}
    <path d="${area}" fill="url(#g${opt.color.replace('#','')})"/>
    <path d="${path}" fill="none" stroke="${opt.color}" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
    ${roll}${tline}${dots}${labels}${xl}
  </svg>`;
}

function drawBars(el, data, opt) {
  if (!data.length) { el.innerHTML = `<div class="empty-state"><div class="icon">📊</div><p>还没有数据。</p></div>`; return; }
  const F = chartFrame(660, 200);
  const vals = data.map(d => d.v);
  const sc = niceScale(0, Math.max(10, ...vals), 3);
  const hi = sc.hi;
  const n = data.length;
  const bw = Math.max(3, Math.min(22, (F.w - F.pl - F.pr) / n - 4));
  const Y = v => F.h - F.pb - (v / hi) * (F.h - F.pt - F.pb);
  const bars = data.map((d, i) => {
    const x = F.pl + i * ((F.w - F.pl - F.pr) / n) + (((F.w - F.pl - F.pr) / n) - bw) / 2;
    const y = Y(d.v);
    return `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${(F.h - F.pb - y).toFixed(1)}" rx="3" fill="${opt.color}" opacity="${d.v ? .85 : 0}"/>`;
  }).join('');
  let grid = '', labels = '';
  sc.ticks.forEach(v => {
    const y = Y(v);
    grid += `<line class="grid-line" x1="${F.pl}" y1="${y}" x2="${F.w - F.pr}" y2="${y}"/>`;
    labels += `<text x="${F.pl - 7}" y="${y + 3.5}" text-anchor="end">${Math.round(v)}</text>`;
  });
  el.innerHTML = `<svg class="chart" viewBox="0 0 ${F.w} ${F.h}" preserveAspectRatio="xMidYMid meet">${grid}${bars}${labels}
    <text x="${F.pl}" y="${F.h - 8}">${data[0].date.slice(5)}</text>
    <text x="${F.w - F.pr}" y="${F.h - 8}" text-anchor="end">${data[n - 1].date.slice(5)}</text></svg>`;
}

function renderHeat() {
  const days = 84;
  const map = {};
  Store.state.sessions.forEach(s => { map[s.date] = (map[s.date] || 0) + (s.minutes || 0); });
  const end = Store.today();
  const start = Store.addDays(end, -(days - 1));
  let cells = '';
  for (let i = 0; i < days; i++) {
    const d = Store.addDays(start, i);
    const m = map[d] || 0;
    const lv = m === 0 ? '' : m < 15 ? 'l1' : m < 30 ? 'l2' : m < 45 ? 'l3' : 'l4';
    cells += `<i class="${lv}" title="${d} · ${m} 分钟"></i>`;
  }
  $('#heatmap').innerHTML = cells;
  const done = Object.keys(map).filter(d => map[d] > 0).length;
  $('#heatMeta').innerHTML = `<span>${done} / ${days} 天有记录</span>`;
}

/* ---------- 月度基准：词准确率 + 独白留档 ---------- */
function normTokens(s) {
  return String(s || '').toLowerCase()
    .replace(/[^a-z0-9 ]+/g, ' ')
    .split(/\s+/).filter(Boolean);
}
function lcsLen(a, b) {
  const m = b.length;
  let prev = new Array(m + 1).fill(0), cur = new Array(m + 1).fill(0);
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= m; j++) {
      cur[j] = a[i - 1] === b[j - 1] ? prev[j - 1] + 1 : Math.max(prev[j], cur[j - 1]);
    }
    const t = prev; prev = cur; cur = t; cur.fill(0);
  }
  return prev[m];
}
/* 听写准确率：按词算 F1（不多写也不漏写才拿高分），返回 0–100 */
function benchScore(ref, hyp) {
  const R = normTokens(ref), H = normTokens(hyp);
  if (!R.length || !H.length) return { acc: 0, missing: R.slice(0, 12) };
  const l = lcsLen(R, H);
  const p = l / H.length, r = l / R.length;
  const f1 = p + r ? (2 * p * r) / (p + r) : 0;
  const hypSet = new Set(H);
  const missing = [...new Set(R.filter(w => !hypSet.has(w)))].slice(0, 12);
  return { acc: Math.round(f1 * 100), missing };
}

function renderAssess() {
  Store.state.assessments = Store.state.assessments || [];
  const list = Store.state.assessments;
  const last = list[list.length - 1];
  const prompt = ASSESS_PROMPTS[list.length % ASSESS_PROMPTS.length];
  const b = RT.bench = RT.bench || { plays: 0, acc: null };
  const accShown = b.acc == null ? '' : b.acc + '%';

  $('#assessBody').innerHTML = `
    <p class="small sec mb6">第一部分 · 60 秒听写（固定音频，自动算词准确率）</p>
    <p class="xs sec mb10">先听一遍就写，第二遍只能用来补。原文不给你看，只告诉你漏了哪些词——这样每个月的数字才可比。</p>
    <div class="row mb10">
      <button class="btn btn-primary btn-sm" id="benchPlay">▶ 听一遍（<span id="benchPlays">${b.plays}</span>/2）</button>
      <button class="btn btn-outline btn-sm" id="benchReset">重来</button>
      <span class="xs sec" id="benchPlayHint">这一段的语速和口音跟训练材料不同，专测「换个人说还听不听得懂」</span>
    </div>
    <audio id="benchAudio" src="${BENCH.audio}" preload="auto" class="ghost-audio"></audio>
    <textarea id="benchInput" rows="4" placeholder="把你听到的写下来；听不清的地方就写你听到的音（比如 gonna、sumthin）"></textarea>
    <div class="row mt10">
      <button class="btn btn-outline btn-sm" id="benchCheck">比对并算分</button>
      <span class="mono" id="benchScoreText">${accShown}</span>
    </div>
    <div class="xs sec mt6" id="benchDiff"></div>

    <div class="divider"></div>
    <p class="small sec mb6">第二部分 · 90 秒独白（留档，和上个月连着放）</p>
    <p class="mt6" style="font-size:15px;font-weight:600">“${esc(prompt)}”</p>
    <div class="row mt10">
      <button class="btn btn-orange btn-sm" id="asStart">● 开始（90 秒，录音）</button>
      <button class="btn btn-outline btn-sm hide" id="asStop">■ 结束</button>
      <div class="timer" id="asTimer">1:30</div>
    </div>
    <audio id="asAudio" controls class="hide"></audio>
    <div class="xs sec mt6" id="asMicHint"></div>
    <div id="asAnalysis" class="hide"></div>
    <div class="form-row mt10">
      <div class="form-group"><label>独白词数 <span class="badge badge-green">自动识别</span></label><input type="number" id="asWords" placeholder="自动填，也可手改"></div>
      <div class="form-group"><label>&gt;2 秒停顿 <span class="badge badge-green">自动识别</span></label><input type="number" id="asPauses" placeholder="自动填，也可手改"></div>
    </div>
    <div class="row mt10">
      <button class="btn btn-green btn-sm" id="asSave">保存这次基准</button>
      <span class="xs sec" id="asLast">${last ? '上次：' + last.date + ' · ' + (last.dictAcc != null ? '听写 ' + last.dictAcc + '% · ' : '') + last.wpm + ' WPM' : '还没有基准记录'}</span>
    </div>
    <div class="table-wrap mt16">
      <table>
        <thead><tr><th>日期</th><th>听写准确率</th><th>独白 WPM</th><th>停顿</th><th>较上次</th></tr></thead>
        <tbody id="benchBody"></tbody>
      </table>
    </div>`;

  $('#benchPlay').addEventListener('click', () => {
    if (b.plays >= 2) { Toast('这段只给听 2 遍，听完就写'); return; }
    b.plays++;
    $('#benchPlays').textContent = b.plays;
    const a = $('#benchAudio');
    a.currentTime = 0;
    a.play().catch(() => Toast('基准音频没加载出来，检查网络后再试'));
  });

  $('#benchReset').addEventListener('click', () => {
    RT.bench = { plays: 0, acc: null };
    renderAssess();
  });

  $('#benchCheck').addEventListener('click', () => {
    const hyp = $('#benchInput').value.trim();
    if (!hyp) { Toast('先把你听到的写下来'); return; }
    const { acc, missing } = benchScore(BENCH.text, hyp);
    b.acc = acc;
    $('#benchScoreText').textContent = acc + '%';
    $('#benchDiff').innerHTML = missing.length
      ? `漏掉/听错的词：<span class="mono">${missing.map(esc).join(' · ')}</span>　（${acc < 60 ? '先阶段性忽略：这个分数低不代表你英语差，代表你还没习惯这个口音' : '就够了，低于 85% 说明还有几处解码没过去'}）`
      : '全对——这一段对你已经没有信息量了，下次换更难的材料';
    Toast('听写准确率 ' + acc + '%');
  });

  /* 90 秒独白：真录、真计时 */
  let asTimer = null, asRemain = 90;
  const paintAs = () => {
    const t = Math.max(0, asRemain);
    $('#asTimer').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
    $('#asTimer').className = 'timer' + (t <= 10 ? ' danger' : t <= 30 ? ' warn' : '');
  };
  const stopAs = async () => {
    if (asTimer) { clearInterval(asTimer); asTimer = null; }
    $('#asStop').classList.add('hide');
    $('#asStart').disabled = false;
    stopMicWatch();
    const r = await Rec.stop().catch(() => null);
    const bad = Rec.supported ? judgeRecording(r) : '这个浏览器不能录音，只计时';
    if (!bad) {
      const a = $('#asAudio'); a.src = r.url; a.classList.remove('hide');
      AudioDB.put('assess-' + Store.today().slice(0, 7), r.blob).catch(() => {});
      $('#asMicHint').textContent = `已录 ${r.duration} 秒 · 峰值 ${Math.round(r.peak * 100)}%`;
      const box = $('#asAnalysis');
      box.classList.remove('hide');
      box.innerHTML = `<div class="asr-panel"><div class="xs sec" id="asAsrState">正在分析这段独白…</div></div>`;
      const res = await Speech.analyze(r.blob, {
        onProgress: info => { const el = $('#asAsrState'); if (el) el.textContent = asrProgressText(info); }
      });
      if (res && res.ok) {
        $('#asWords').value = res.words;
        $('#asPauses').value = res.pauses2;
        box.innerHTML = asrPanelHTML('90 秒独白 · 自动分析', res);
        Toast(`自动分析好了：${res.words} 词 · ≥2 秒停顿 ${res.pauses2} 次，直接保存即可`);
      } else {
        box.innerHTML = `<div class="asr-panel"><b class="small">这段没分析出来</b><div class="xs sec mt6">${esc(res && res.error ? res.error : '原因不明')}</div><div class="xs sec mt6">手填词数和停顿，或重录一次。</div></div>`;
        Toast('分析没成功，词数需要手填');
      }
    } else {
      $('#asMicHint').textContent = bad;
      Toast(bad);
    }
  };
  $('#asStart').addEventListener('click', async () => {
    if (asTimer) return;
    asRemain = 90;
    paintAs();
    $('#asStop').classList.remove('hide');
    $('#asStart').disabled = true;
    if (Rec.supported) {
      try { await Rec.start(); startMicWatch('#asMicHint'); }
      catch (e) { $('#asMicHint').textContent = '只计时不录音：' + Rec.micErrorName(e); Toast(Rec.micErrorName(e)); }
    } else Toast('这个浏览器不能录音，只计时');
    asTimer = setInterval(() => { asRemain--; paintAs(); if (asRemain <= 0) stopAs(); }, 1000);
  });
  $('#asStop').addEventListener('click', stopAs);

  $('#asSave').addEventListener('click', () => {
    const w = Number($('#asWords').value) || 0;
    const pz = Number($('#asPauses').value) || 0;
    if (b.acc == null) { Toast('先做听写部分并比对'); return; }
    if (!w) { Toast('先填独白词数'); return; }
    const wpm = Math.round(w / 1.5);
    list.push({ date: Store.today(), prompt, words: w, pauses: pz, wpm, dictAcc: b.acc });
    Store.save();
    RT.bench = { plays: 0, acc: null };
    Toast('基准已存：听写 ' + b.acc + '%，独白 ' + wpm + ' WPM');
    renderAssess();
  });

  /* 历史趋势 */
  const rows = list.slice().reverse();
  $('#benchBody').innerHTML = rows.length ? rows.map((r, i) => {
    const prev = rows[i + 1];
    let delta = '—';
    if (prev && r.dictAcc != null && prev.dictAcc != null) {
      const d = r.dictAcc - prev.dictAcc;
      delta = `<span class="badge ${d > 0 ? 'badge-green' : d < 0 ? 'badge-orange' : 'badge-gray'}">${d > 0 ? '+' : ''}${d}</span>`;
    }
    return `<tr>
      <td class="mono">${r.date.slice(5)}</td>
      <td class="mono">${r.dictAcc != null ? r.dictAcc + '%' : '—'}</td>
      <td class="mono">${r.wpm}</td>
      <td class="mono">${r.pauses}</td>
      <td>${delta}</td>
    </tr>`;
  }).join('') : `<tr><td colspan="5"><div class="empty-state"><p>还没有基准记录。第一次做完，这个月就有锚点了</p></div></td></tr>`;
}

function renderHistory() {
  const rows = Store.state.sessions
    .filter(s => s.ring1 || (s.minutes || 0) > 0)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, 30);
  $('#historyCount').textContent = rows.length ? `最近 ${rows.length} 条` : '';
  $('#historyBody').innerHTML = rows.length ? rows.map(s => `
    <tr>
      <td class="mono">${s.date.slice(5)}</td>
      <td>${esc(s.materialTitle || '—')}</td>
      <td>${s.ring1 ? `<span class="badge ${s.ring1.accuracy >= (LEVELS[s.level] || LEVELS.B1).pass ? 'badge-green' : 'badge-orange'}">${s.ring1.accuracy}%</span>` : '—'}</td>
      <td class="mono">${s.ring3 ? s.ring3.wpm : '—'}</td>
      <td class="mono">${s.ring3 ? s.ring3.pauses : '—'}</td>
      <td class="mono">${s.minutes || 0}′</td>
    </tr>`).join('') : `<tr><td colspan="6"><div class="empty-state"><p>还没有训练记录</p></div></td></tr>`;
}

/* ============================================================
   复习
   ============================================================ */
function renderReview() {
  const due = Store.dueCards(Store.state.profile.dailyCards || 8);
  const all = Store.dueCards();
  const nd = Store.nextDue();

  $('#reviewKpi').innerHTML = `
    <div class="dash-card purple"><div class="label">今日到期</div><div class="value">${all.length}<small>张</small></div><div class="sub">本轮安排 ${due.length} 张</div></div>
    <div class="dash-card accent"><div class="label">卡片总数</div><div class="value">${Store.state.cards.length}</div><div class="sub">已进入复习 ${Store.state.cards.filter(c => c.reps > 0).length} 张</div></div>
    <div class="dash-card green"><div class="label">下次到期</div><div class="value" style="font-size:18px">${nd ? nd.slice(5) : '—'}</div><div class="sub">按 SM-2 间隔</div></div>`;
  $('#dueCount').textContent = all.length;
  $('#nextDueHint').textContent = '方向按 3:2 混合：中→英 练提取，英→中 练辨识';

  RT.review.deck = due;
  RT.review.idx = 0;
  RT.review.flipped = false;
  RT.review.dirMap = {};
  renderFlashcard();

  /* 错因分布 */
  const es = Store.errorStats();
  const dom = Store.dominantTag();
  const keys = Object.keys(es);
  if (!keys.length) {
    $('#errorChart').innerHTML = `<div class="empty-state"><p>做完几次听写后，这里会显示你最常漏掉的是哪一类。</p></div>`;
  } else {
    const max = Math.max(...keys.map(k => es[k]));
    $('#errorChart').innerHTML = (dom
      ? `<div class="xs sec mb10">主导错因：<b>${esc(dom)}</b> · 下一段材料会优先挑「${esc(dom)}」密集的</div>`
      : `<div class="xs sec mb10">错因样本还不够（每类满 3 次后开始按错因选材）</div>`) + keys.sort((a, b) => es[b] - es[a]).map(k => `
      <div class="row mb10" style="gap:12px">
        <div class="small" style="width:44px;font-weight:600">${esc(k)}</div>
        <div class="progress" style="flex:1"><i style="width:${Math.round(es[k] / max * 100)}%;background:${k === '弱读' ? '#2563eb' : k === '连读' ? '#7c3aed' : k === '词尾' ? '#ea580c' : '#16a34a'}"></i></div>
        <div class="small mono sec" style="width:34px;text-align:right">${es[k]}</div>
      </div>`).join('');
  }

  $('#phonRules').innerHTML = PHON_RULES.map(r => `
    <div class="mb10">
      <div class="small" style="font-weight:700">${esc(r.t)}</div>
      <div class="xs sec">${esc(r.d)}</div>
    </div>`).join('');
}

function cardDir(c) {
  if (RT.review.dirMap[c.id]) return RT.review.dirMap[c.id];
  /* 语音类卡片（连读/弱读）只能做辨识；其余按 3:2 混合，
     中→英 练“说得出来”，英→中 练“看得懂” */
  const phonetic = /连读|弱读/.test(String(c.tag || ''));
  const n = Object.keys(RT.review.dirMap).length;
  const dir = phonetic ? 'rec' : (n % 5 < 3 ? 'prod' : 'rec');
  RT.review.dirMap[c.id] = dir;
  return dir;
}

function renderFlashcard() {
  const area = $('#flashArea');
  if (Store.state.profile.level === null) {
    area.innerHTML = `<div class="empty-state"><div class="icon">🎯</div><p>先做校准测试，再开始复习。</p></div>`;
    return;
  }
  const deck = RT.review.deck;
  if (!deck.length || RT.review.idx >= deck.length) {
    area.innerHTML = `<div class="empty-state"><div class="icon">✅</div><p>${deck.length ? '这一轮复习完成。' : '今天没有到期卡片。'}</p></div>`;
    return;
  }
  const c = deck[RT.review.idx];
  const dir = cardDir(c);
  const prompt = dir === 'prod' ? c.back : c.front;
  const answer = dir === 'prod' ? c.front : c.back;
  area.innerHTML = `
    <div class="between mb10">
      <span class="badge badge-blue">${esc(c.tag)}</span>
      <span class="xs sec">
        <span class="badge ${dir === 'prod' ? 'badge-orange' : 'badge-gray'}">${dir === 'prod' ? '中→英 产出' : '英→中 辨识'}</span>
        ${RT.review.idx + 1} / ${deck.length}
      </span>
    </div>
    <div class="flash ${RT.review.flipped ? 'flipped' : ''}" id="flash">
      <div class="flash-inner">
        <div class="flash-face flash-front">
          <div class="q">${esc(prompt)}</div>
          <div class="xs sec mt10">${dir === 'prod' ? '先不看答案，把英文说出来，再说一遍例句 → 点一下对照' : '点一下看答案'}</div>
        </div>
        <div class="flash-face flash-back">
          <div class="a">${esc(answer)}</div>
          <div class="ex">${esc(c.ex || '')}</div>
        </div>
      </div>
    </div>
    <div class="row mt16" id="gradeRow" style="${RT.review.flipped ? '' : 'visibility:hidden'}">
      <button class="btn btn-red btn-sm" data-q="0">忘了</button>
      <button class="btn btn-orange btn-sm" data-q="3">勉强</button>
      <button class="btn btn-primary btn-sm" data-q="4">记得</button>
      <button class="btn btn-green btn-sm" data-q="5">轻松</button>
    </div>`;
  $('#flash').addEventListener('click', () => {
    RT.review.flipped = !RT.review.flipped;
    $('#flash').classList.toggle('flipped', RT.review.flipped);
    $('#gradeRow').style.visibility = RT.review.flipped ? 'visible' : 'hidden';
  });
  $$('#gradeRow [data-q]').forEach(b => {
    b.addEventListener('click', () => {
      Store.grade(c, Number(b.dataset.q));
      RT.review.idx++;
      RT.review.flipped = false;
      renderFlashcard();
      if (RT.review.idx % 4 === 0) renderReview();
    });
  });
}

/* ============================================================
   材料库
   ============================================================ */
function renderLibrary() {
  const list = Store.state.materials.slice().sort((a, b) => a.level.localeCompare(b.level));
  $('#libCount').textContent = `${list.length} 段`;
  $('#libBody').innerHTML = list.map(m => {
    const a = m.audio ? (String(m.audio).startsWith('idb:') ? '本机文件' : '网址') : '—';
    return `
    <tr>
      <td>${esc(m.title)}</td>
      <td><span class="badge badge-gray">${m.level}</span></td>
      <td class="mono">${Store.words(m.text).length}</td>
      <td class="mono xs ${m.audio ? '' : 'sec'}">${a}</td>
      <td class="mono">${m.uses || 0}</td>
      <td class="mono xs sec">${m.lastUsed ? m.lastUsed.slice(5) : '—'}</td>
      <td><button class="btn btn-ghost btn-sm" data-del="${m.id}">删除</button></td>
    </tr>`;
  }).join('');
  $$('#libBody [data-del]').forEach(b => {
    b.addEventListener('click', () => {
      const id = b.dataset.del;
      const m = Store.state.materials.find(x => x.id === id);
      if (!confirm(`删除「${m.title}」？`)) return;
      if (m.audio && String(m.audio).startsWith('idb:')) AudioDB.del(String(m.audio).slice(4)).catch(() => {});
      Store.state.materials = Store.state.materials.filter(x => x.id !== id);
      Store.save(); renderLibrary(); Toast('已删除');
    });
  });
}

$('#libAdd').addEventListener('click', async () => {
  const title = $('#libTitle').value.trim();
  const text = $('#libText').value.trim();
  const level = $('#libLevel').value;
  if (!title || text.length < 20) { Toast('标题和正文都要填'); return; }
  const audioUrl = $('#libAudioUrl') ? $('#libAudioUrl').value.trim() : '';
  const file = ($('#libAudioFile') && $('#libAudioFile').files[0]) || null;
  const id = 'u' + Date.now();
  const mat = { id, level, title, text, focus: '自定义', uses: 0, lastUsed: null };
  if (audioUrl) {
    mat.audio = audioUrl;
    mat.audioName = (audioUrl.split('/').pop() || '').split('?')[0] || '网址音频';
  }
  if (file) {
    try {
      mat.audio = await Clip.saveFile(id, file);
      mat.audioName = file.name;
    } catch (e) {
      Toast('音频没存上：' + (e.message || '浏览器拒绝写入'));
    }
  }
  Store.state.materials.push(mat);
  Store.save();
  $('#libTitle').value = ''; $('#libText').value = '';
  if ($('#libAudioUrl')) $('#libAudioUrl').value = '';
  if ($('#libAudioFile')) $('#libAudioFile').value = '';
  renderLibrary();
  Toast(mat.audio ? '已加入材料库（含原声）' : '已加入材料库（无原声，用 TTS）');
});

/* ============================================================
   设置
   ============================================================ */
function renderSettings() {
  const p = Store.state.profile;
  const sc = Sync.cfg;
  if ($('#syncUrl') && !$('#syncUrl').value) $('#syncUrl').value = sc.url || Sync.defaultUrl;
  if ($('#syncKey')) $('#syncKey').value = sc.key || '';
  if ($('#syncMsg')) {
    $('#syncMsg').textContent = Sync.configured()
      ? '已连接 · 版本 ' + (sc.version || 0) + (sc.lastAt ? ' · 上次 ' + new Date(sc.lastAt).toLocaleString('zh-CN') : '')
      : '未连接。数据只在本机。录音文件不参与同步。';
  }
  $('#setLevel').value = p.level || '';
  $('#setMinutes').value = p.minutes;
  $('#setCards').value = p.dailyCards;
  $('#setRate').value = String(p.rate);

  const vs = TTS.voices;
  $('#setVoice').innerHTML = vs.length
    ? vs.map(v => `<option value="${esc(v.voiceURI)}">${esc(v.name)} · ${esc(v.lang)}</option>`).join('')
    : `<option value="">（浏览器未提供英文语音）</option>`;
  if (p.voice) $('#setVoice').value = p.voice;

  if ($('#setAsr')) {
    $('#setAsr').value = Speech.modelKey();
    $('#asrInfo').textContent = ASR_INFO[Speech.modelKey()];
  }

  const pl = p.placement;
  $('#placementInfo').textContent = pl
    ? `上一次校准：${pl.date} · 总分 ${pl.score}% · A2 ${pl.tiers.t1}% / B1 ${pl.tiers.t2}% / B2 ${pl.tiers.t3}% / C1 ${pl.tiers.t4}%`
    : '还没做过校准测试。';

  refreshMicList();
}

/* ---------- 麦克风选择 + 实测 ---------- */
async function refreshMicList() {
  const sel = $('#setMic');
  if (!sel) return;
  const cur = Rec.getDevice();
  const devs = await Rec.listInputs();
  sel.innerHTML = '<option value="">系统默认</option>' + devs.map((d, i) =>
    `<option value="${esc(d.deviceId)}">${esc(d.label || ('麦克风 ' + (i + 1)))}</option>`).join('');
  sel.value = devs.some(d => d.deviceId === cur) ? cur : '';
  if (!devs.length) sel.innerHTML = '<option value="">（浏览器没列出麦克风）</option>';
}

let micTesting = false;
const ASR_INFO = {
  base: '标准模型 base.en：本机转写更准（口音、连读更稳），每 28 秒录音约需 13 秒分析。模型随本站托管（models/ 目录），第一次用会拉进浏览器缓存（约 77MB，只下一次），之后离线可用。',
  tiny: '极速模型 tiny.en：分析快约 2 倍，看词数/停顿趋势够用；口音重时转写与跟读比对会差一些。模型约 41MB，同样随本站托管。'
};
if ($('#setAsr')) {
  $('#setAsr').addEventListener('change', () => {
    Speech.setModel($('#setAsr').value);
    $('#asrInfo').textContent = ASR_INFO[Speech.modelKey()];
    Toast('下次分析改用：' + ($('#setAsr').selectedOptions[0] ? $('#setAsr').selectedOptions[0].textContent : ''));
  });
}
if ($('#setMic')) {
  $('#setMic').addEventListener('change', () => {
    Rec.setDevice($('#setMic').value);
    const name = $('#setMic').selectedOptions[0] ? $('#setMic').selectedOptions[0].textContent : '系统默认';
    $('#micHint').textContent = `已选「${name}」—— 点「测试麦克风」确认有没有声（选系统默认时，设备名要等测试完才能显示）`;
  });

  $('#micTest').addEventListener('click', async () => {
    if (micTesting) return;
    const hint = $('#micHint'), btn = $('#micTest');
    if (!Rec.supported) { hint.textContent = '此浏览器不支持录音，请用 Chrome / Safari'; return; }
    micTesting = true; btn.disabled = true;
    try {
      await Rec.start();
      await refreshMicList();          // 授权后设备名才可读
      hint.textContent = `正在用：${Rec.openedLabel || '系统默认麦克风'} —— 现在对着麦克风说话`;
      startMicWatch('#micHint');
      await new Promise(r => setTimeout(r, 5000));
      const r = await Rec.stop();
      stopMicWatch();
      const bad = judgeRecording(r);
      hint.innerHTML = bad
        ? `<b style="color:var(--red)">${esc(bad)}</b> · 当前设备：${esc(Rec.openedLabel || '系统默认')}`
        : `<b style="color:var(--green)">测试通过</b> · 峰值 ${Math.round((r.peak || 0) * 100)}% · 设备：${esc(Rec.openedLabel || '系统默认')}`;
    } catch (e) {
      stopMicWatch();
      hint.innerHTML = `<b style="color:var(--red)">${esc(Rec.micErrorName(e))}</b>`;
    } finally {
      micTesting = false; btn.disabled = false;
    }
  });
}

$('#setSave').addEventListener('click', () => {
  const p = Store.state.profile;
  p.level = $('#setLevel').value || p.level || null;
  p.minutes = Number($('#setMinutes').value) || 45;
  p.dailyCards = Number($('#setCards').value) || 8;
  p.rate = Number($('#setRate').value) || 1;
  p.voice = $('#setVoice').value;
  TTS.setPrefs({ voiceURI: p.voice, rate: p.rate });
  Store.save();
  renderToday(); Toast('设置已保存');
});

/* ---------- 云端同步 ---------- */
if ($('#syncSave')) {
  $('#syncSave').addEventListener('click', async () => {
    const url = $('#syncUrl').value.trim();
    const key = $('#syncKey').value.trim();
    if (!url || !key) { Toast('地址和密钥都要填'); return; }
    $('#syncMsg').textContent = '连接中…';
    try {
      const h = await Sync.test(url, key);
      $('#syncMsg').textContent = `服务器正常（${h.storage}）· 开始同步…`;
      await Sync.connect(url, key);
      $('#syncMsg').textContent = Sync.status === 'ok' ? '已连接并同步完成' : '已连接，但同步未成功，检查密钥';
      Toast(Sync.status === 'ok' ? '同步成功' : '已保存设置');
      renderToday(); renderSettings();
    } catch (e) {
      $('#syncMsg').textContent = '连接失败：' + (e.message || '地址或密钥不对');
      Toast('连接失败');
    }
  });

  $('#syncNow').addEventListener('click', async () => {
    if (!Sync.configured()) { Toast('先填地址和密钥'); return; }
    $('#syncMsg').textContent = '同步中…';
    await Sync.run();
    $('#syncMsg').textContent = Sync.status === 'ok' ? '同步完成' : '同步失败';
    renderSettings(); renderToday();
  });

  $('#syncOff').addEventListener('click', () => {
    Sync.disconnect();
    $('#syncMsg').textContent = '已断开。数据只在本机。';
    Toast('已断开同步');
  });

  $('#syncChip').addEventListener('click', () => {
    switchTab('settings');
    setTimeout(() => $('#syncCard').scrollIntoView({ behavior: 'smooth', block: 'center' }), 200);
  });
}

$('#btnExport').addEventListener('click', () => Store.exportJSON());
$('#btnExportTop').addEventListener('click', () => Store.exportJSON());
$('#btnImport').addEventListener('click', () => $('#fileImport').click());
$('#fileImport').addEventListener('change', e => {
  const f = e.target.files[0];
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try { Store.importJSON(r.result); Toast('导入成功'); location.reload(); }
    catch (err) { Toast('导入失败：' + err.message); }
  };
  r.readAsText(f);
});
$('#btnReset').addEventListener('click', () => {
  if (!confirm('清空所有训练记录、材料和卡片？此操作不可撤销。')) return;
  Store.reset(); location.reload();
});

/* ============================================================
   同步回调
   ============================================================ */
window.rerenderAfterSync = function () {
  renderToday();
  const active = document.querySelector('#mainTabs .tab.active');
  const tab = active ? active.dataset.tab : 'today';
  if (tab === 'progress') renderProgress();
  if (tab === 'review') renderReview();
  if (tab === 'library') renderLibrary();
  if (tab === 'settings') renderSettings();
  $('#streakChip').textContent = '🔥 ' + Store.streak() + ' 天';
  Sync.paint();
};

/* ============================================================
   启动
   ============================================================ */
(function init() {
  const p = Store.state.profile;
  TTS.setPrefs({ voiceURI: p.voice, rate: p.rate || 1 });
  renderToday();
  /* 语音列表常常异步加载，加载完再刷一次环 2 的可用状态 */
  if (TTS.supported) {
    window.speechSynthesis.addEventListener('voiceschanged', () => {
      TTS.load();
      renderR2Player(getMat());
    });
  }
  if (!p.level) {
    setTimeout(() => Toast('先做一次校准测试，只要 10 分钟'), 600);
  } else {
    $('#ring1').classList.add('open');
  }
  Sync.paint();
  if (Sync.configured()) setTimeout(() => Sync.run(), 700);
  window.addEventListener('online', () => { if (Sync.configured()) Sync.run(); });
  window.addEventListener('beforeunload', () => { TTS.stop(); Rec.cancel(); });
})();
