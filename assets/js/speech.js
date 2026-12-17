/* ============================================================
   Speech — 本机语音分析（离线 Whisper + 声学测量）
   ------------------------------------------------------------
   两件事，都在浏览器本地完成，音频不上传：
   1) 转写：transformers.js 跑 Whisper（base.en / tiny.en），输出词级时间戳
      → 词数、语速、填充词、与原文的逐词比对（跟读正确度）
   2) 声学：PCM 能量分段 + 自相关基频
      → ≥2 秒停顿次数、有效语速、音高（F0）中位/范围/起伏
   模型的 ONNX 文件第一次用从 hf-mirror（国内镜像）下载，浏览器缓存，之后离线可用。
   ============================================================ */
const Speech = (function () {
  const MODELS = {
    base: { id: 'Xenova/whisper-base.en', label: '标准 base.en（约 77MB）' },
    tiny: { id: 'Xenova/whisper-tiny.en', label: '极速 tiny.en（约 41MB）' }
  };
  const CFG_KEY = 'eng_asr_model';
  let mod = null, pipe = null, pipeKey = null, loadingPromise = null;

  /* ---------- 模型配置 ---------- */
  function modelKey() {
    try { const v = localStorage.getItem(CFG_KEY); return MODELS[v] ? v : 'base'; } catch (e) { return 'base'; }
  }
  function setModel(k) { if (MODELS[k]) { try { localStorage.setItem(CFG_KEY, k); } catch (e) {} } }

  async function loadModule() {
    if (mod) return mod;
    mod = await import('./vendor/transformers.min.js');
    mod.env.allowLocalModels = false;
    mod.env.useBrowserCache = true;
    mod.env.backends.onnx.wasm.wasmPaths = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.5.1/dist/';
    mod.env.backends.onnx.wasm.numThreads = 1;           // 没开跨源隔离时多线程会失败
    return mod;
  }

  /* 模型来源：先本站（models/ 目录，国内直连最稳），失败再退镜像。
     hf-mirror 有时会把大文件 302 回 huggingface.co、也可能 429 限流，所以不能只靠它。 */
  function modelHosts() {
    return [new URL('models/', document.baseURI).href, 'https://hf-mirror.com'];
  }

  async function ensure(onProgress) {
    const key = modelKey();
    if (pipe && pipeKey === key) return pipe;
    if (loadingPromise && pipeKey === key) return loadingPromise;
    pipeKey = key;
    loadingPromise = (async () => {
      const T = await loadModule();
      const hosts = modelHosts();
      let lastErr = null;
      for (let h = 0; h < hosts.length; h++) {
        T.env.remoteHost = hosts[h];
        for (let attempt = 0; attempt < 2; attempt++) {
          try {
            const files = {};
            let lastTick = 0;
            const p = await T.pipeline('automatic-speech-recognition', MODELS[key].id, {
              dtype: 'q8',
              progress_callback: e => {
                if (!onProgress) return;
                if (e && e.status === 'progress' && e.file && e.total) {
                  files[e.file] = { loaded: Math.min(e.loaded, e.total), total: e.total };
                  const now = Date.now();
                  if (now - lastTick < 500) return;
                  lastTick = now;
                  let l = 0, t = 0;
                  Object.keys(files).forEach(f => { l += files[f].loaded; t += files[f].total; });
                  onProgress({ stage: 'download', pct: t ? Math.round(l / t * 100) : 0, file: e.file });
                }
              }
            });
            pipe = p;
            loadingPromise = null;
            return pipe;
          } catch (err) {
            lastErr = err;
            if (attempt === 0) await new Promise(r => setTimeout(r, 1500));
          }
        }
      }
      throw lastErr || new Error('识别模型没加载出来');
    })().catch(err => { loadingPromise = null; pipe = null; pipeKey = null; throw err; });
    return loadingPromise;
  }

  /* ---------- 解码为 16kHz 单声道 PCM ---------- */
  async function decode(blob) {
    const ab = await blob.arrayBuffer();
    const AC = window.AudioContext || window.webkitAudioContext;
    const OAC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
    const ctx = new AC();
    let buf;
    try {
      buf = await new Promise((res, rej) => {
        const p = ctx.decodeAudioData(ab, res, rej);
        if (p && p.catch) p.catch(rej);
      });
    } finally { try { ctx.close(); } catch (e) {} }
    const sr = 16000;
    const len = Math.max(1, Math.ceil(buf.duration * sr));
    const off = new OAC(1, len, sr);
    const src = off.createBufferSource();
    src.buffer = buf;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    return { pcm: rendered.getChannelData(0), sr, dur: buf.duration };
  }

  /* ---------- 声学：能量分段 + 基频 ---------- */
  function acoustic(pcm, sr) {
    const FRAME = Math.round(sr * 0.02), HOP = Math.round(sr * 0.01);   // 20ms 帧 / 10ms 步
    const n = Math.floor((pcm.length - FRAME) / HOP) + 1;
    if (n < 20) return null;
    const db = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const o = i * HOP;
      let s = 0;
      for (let j = 0; j < FRAME; j++) { const v = pcm[o + j]; s += v * v; }
      db[i] = 10 * Math.log10(s / FRAME + 1e-12);
    }
    const sorted = Array.from(db).sort((a, b) => a - b);
    const qt = q => sorted[Math.max(0, Math.min(sorted.length - 1, Math.floor(q * (sorted.length - 1))))];
    const p10 = qt(0.10), p95 = qt(0.95);
    /* 门限：比说话峰值低 26dB，且至少高于底噪 12dB */
    const thr = Math.max(p10 + 12, p95 - 26);
    const voiced = new Uint8Array(n);
    for (let i = 0; i < n; i++) voiced[i] = db[i] >= thr ? 1 : 0;

    let first = -1, last = -1;
    for (let i = 0; i < n; i++) if (voiced[i]) { first = i; break; }
    for (let i = n - 1; i >= 0; i--) if (voiced[i]) { last = i; break; }
    if (first < 0) return { silent: true, dur: pcm.length / sr, thr };

    const step = HOP / sr;                       // 每帧秒数（0.01）
    const span = (last - first + 1) * step;

    /* 静音段 → 停顿；把 <0.12s 的杂音并进停顿里，避免把塞音算成说话 */
    const rawPauses = [];
    let i = first, vCount = 0;
    while (i <= last) {
      if (!voiced[i]) {
        let j = i;
        while (j <= last && !voiced[j]) j++;
        rawPauses.push({ a: i, b: j });
        i = j;
      } else { vCount++; i++; }
    }
    /* 合并：两个停顿之间夹着的说话 <0.12s → 合成一个停顿 */
    const merged = [];
    rawPauses.forEach(p => {
      const prev = merged[merged.length - 1];
      if (prev && (p.a - prev.b) * step < 0.12) { prev.b = p.b; return; }
      merged.push({ a: p.a, b: p.b });
    });
    const pauses = merged.map(p => {
      const len = (p.b - p.a) * step;
      return { t: Math.max(0, (p.a - first) * step), len };
    }).filter(p => p.len >= 0.4);

    const speechSec = Math.max(0.5, vCount * step);
    const pauses2 = pauses.filter(p => p.len >= 2.0).length;
    const pauses1 = pauses.filter(p => p.len >= 1.0 && p.len < 2.0).length;
    const pauses05 = pauses.filter(p => p.len >= 0.5).length;

    /* 基频 F0：降采样到 8k，自相关，只算有声帧 */
    const f0 = pitch(pcm, sr, db, voiced, thr);
    return {
      dur: pcm.length / sr,
      span, speechSec, pauses,
      pauses2, pauses1, pauses05,
      pauseTotal: pauses.reduce((t, p) => t + p.len, 0),
      thr, f0
    };
  }

  function pitch(pcm, sr, db, voiced, thr) {
    const D = 2, fs = sr / D;                    // 8kHz
    const N = Math.floor(pcm.length / D);
    const x = new Float32Array(N);
    for (let i = 0; i < N; i++) x[i] = (pcm[i * D] + (pcm[i * D + 1] || 0)) / 2;
    const W = Math.round(fs * 0.03);             // 30ms 窗
    const H = Math.round(fs * 0.01);             // 10ms 步（与 db 对齐）
    const minLag = Math.floor(fs / 380), maxLag = Math.ceil(fs / 70);
    const vals = [];
    const maxFrames = Math.floor((N - W) / H);
    for (let f = 0; f < maxFrames && f < db.length; f++) {
      if (!voiced[f]) continue;
      const o = f * H;
      let e0 = 0;
      for (let j = 0; j < W; j++) e0 += x[o + j] * x[o + j];
      if (e0 < 1e-7) continue;
      let best = 0, bestLag = 0;
      for (let lag = minLag; lag <= maxLag; lag++) {
        let s = 0, e1 = 0;
        const lim = W - lag;
        if (lim < W * 0.5) break;
        for (let j = 0; j < lim; j++) { s += x[o + j] * x[o + j + lag]; e1 += x[o + j + lag] * x[o + j + lag]; }
        const r = s / Math.sqrt(e0 * e1 + 1e-12);
        if (r > best) { best = r; bestLag = lag; }
      }
      if (best < 0.45 || !bestLag) continue;
      let hz = fs / bestLag;
      if (hz >= 70 && hz <= 400) vals.push({ t: f * 0.01, hz });
    }
    if (vals.length < 20) return null;
    const hzList = vals.map(v => v.hz).sort((a, b) => a - b);
    const q = p => hzList[Math.max(0, Math.min(hzList.length - 1, Math.floor(p * (hzList.length - 1))))];
    const med = q(0.5), lo = q(0.10), hi = q(0.90);
    const ST = hz => 12 * Math.log2(hz / med);
    const sts = vals.map(v => ST(v.hz));
    const mean = sts.reduce((t, v) => t + v, 0) / sts.length;
    const std = Math.sqrt(sts.reduce((t, v) => t + (v - mean) * (v - mean), 0) / sts.length);
    /* 轮廓：按 0.25s 取中位，最多 200 个点 */
    const contour = [];
    const bin = 0.25;
    let curT = null, acc = [];
    const flush = () => {
      if (!acc.length) return;
      const a = acc.slice().sort((x, y) => x - y);
      contour.push([+curT.toFixed(2), +ST(a[Math.floor(a.length / 2)]).toFixed(2)]);
      acc = [];
    };
    vals.forEach(v => {
      const t = Math.floor(v.t / bin) * bin;
      if (curT === null) curT = t;
      if (t !== curT) { flush(); curT = t; }
      acc.push(v.hz);
    });
    flush();
    return {
      median: Math.round(med * 10) / 10,
      lo: Math.round(lo * 10) / 10,
      hi: Math.round(hi * 10) / 10,
      range: Math.round(12 * Math.log2(hi / lo) * 10) / 10,   // 半音
      std: Math.round(std * 10) / 10,                         // 起伏（半音）
      voicedSec: Math.round(vals.length * 0.01 * 10) / 10,
      voicedPct: Math.round(vals.length / Math.max(1, maxFrames) * 100),
      contour: contour.length > 200 ? contour.filter((_, i) => i % Math.ceil(contour.length / 200) === 0) : contour
    };
  }

  /* ---------- 文本工具 ---------- */
  const NUM = { zero: '0', one: '1', two: '2', three: '3', four: '4', five: '5', six: '6', seven: '7', eight: '8', nine: '9', ten: '10', eleven: '11', twelve: '12', thirteen: '13', fourteen: '14', fifteen: '15', sixteen: '16', seventeen: '17', eighteen: '18', nineteen: '19', twenty: '20', thirty: '30', forty: '40', fifty: '50', sixty: '60', seventy: '70', eighty: '80', ninety: '90', hundred: '100', thousand: '1000' };
  function tokenize(text) {
    /* 数字统一成阿拉伯数字：原文写 "six thirty"、识别出 "6.30"，不然会误判成读错 */
    return String(text || '').toLowerCase()
      .replace(/[\u2018\u2019]/g, "'")
      .replace(/[^a-z0-9' ]+/g, ' ')
      .split(/\s+/).filter(Boolean)
      .map(w => NUM[w] || w);
  }
  const FILLERS = ['um', 'uh', 'umm', 'uhh', 'er', 'erm', 'ah', 'emm', 'hmm', 'mm', 'uhm', 'eh'];
  const STOP = new Set(('a an the and or but if so of to in on at for with from by as is are was were be been being am do does did have has had i you he she it we they me him her us them my your his its our their this that these those there here not no yes will would can could should shall may might must just very too also then than when what which who whom how why where all any some more most other into over after before about up down out off again once').split(' '));
  function stem(w) {
    if (w.length > 4 && /ies$/.test(w)) return w.slice(0, -3) + 'y';
    if (w.length > 5 && /ing$/.test(w)) return w.slice(0, -3);
    if (w.length > 4 && /ed$/.test(w)) return w.slice(0, -2);
    if (w.length > 4 && /es$/.test(w)) return w.slice(0, -2);
    if (w.length > 3 && /s$/.test(w) && !/ss$/.test(w)) return w.slice(0, -1);
    return w;
  }
  function contentWords(text) {
    const out = [];
    tokenize(text).forEach(w => { if (w.length > 2 && !STOP.has(w)) out.push(stem(w)); });
    return out;
  }
  /* 复述覆盖率：材料里的实词有多少出现在你的转写里（自由复述用，不是逐词背） */
  function coverage(refText, tokens) {
    const ref = contentWords(refText);
    if (!ref.length) return null;
    const have = new Set(tokens.map(stem));
    const hit = ref.filter(w => have.has(w)).length;
    return Math.round(hit / ref.length * 100);
  }
  function countFillers(tokens) {
    let n = 0;
    tokens.forEach(w => { if (FILLERS.indexOf(w) >= 0) n++; });
    return n;
  }

  /* 逐词比对（Levenshtein，替换算 1 次错）：跟读正确度用 */
  function alignWords(refText, hypTokens) {
    const R = tokenize(refText), H = hypTokens.slice();
    const n = R.length, m = H.length;
    if (!n) return null;
    const dp = new Uint16Array((n + 1) * (m + 1));
    const W = m + 1;
    for (let i = 0; i <= n; i++) dp[i * W] = i;
    for (let j = 0; j <= m; j++) dp[j] = j;
    for (let i = 1; i <= n; i++) {
      for (let j = 1; j <= m; j++) {
        const c = R[i - 1] === H[j - 1] ? 0 : 1;
        const a = dp[(i - 1) * W + j] + 1, b = dp[i * W + j - 1] + 1, c2 = dp[(i - 1) * W + j - 1] + c;
        dp[i * W + j] = Math.min(a, b, c2);
      }
    }
    const ops = [];
    let i = n, j = m;
    while (i > 0 || j > 0) {
      if (i > 0 && j > 0 && dp[i * W + j] === dp[(i - 1) * W + j - 1] + (R[i - 1] === H[j - 1] ? 0 : 1)) {
        ops.push({ t: R[i - 1] === H[j - 1] ? 'same' : 'sub', ref: R[i - 1], hyp: H[j - 1] });
        i--; j--;
      } else if (i > 0 && dp[i * W + j] === dp[(i - 1) * W + j] + 1) {
        ops.push({ t: 'miss', ref: R[i - 1] }); i--;
      } else {
        ops.push({ t: 'extra', hyp: H[j - 1] }); j--;
      }
    }
    ops.reverse();
    const miss = ops.filter(o => o.t === 'miss').map(o => o.ref);
    const sub = ops.filter(o => o.t === 'sub').map(o => ({ ref: o.ref, hyp: o.hyp }));
    const extra = ops.filter(o => o.t === 'extra').map(o => o.hyp);
    const errs = miss.length + sub.length + extra.length;
    const wer = errs / n;
    return {
      ops, miss, sub, extra,
      refCount: n, hypCount: m, errs,
      wer: Math.round(wer * 1000) / 1000,
      accuracy: Math.max(0, Math.round((1 - wer) * 100))
    };
  }

  /* ---------- 转写 ---------- */
  /* 自己切 28 秒窗（重叠 1.5s）逐窗跑：
     transformers.js 自带的 chunk_length_s 会重复输出同一段（实测 76 秒音频词数翻倍），
     而且逐窗跑能报进度、耗时也少一半。 */
  async function transcribe(audio, onProgress) {
    const p = await ensure(onProgress);
    const sr = audio.sr, pcm = audio.pcm, dur = audio.dur;
    const WIN = 28, OVER = 1.5;
    const starts = [];
    for (let s = 0; s < dur - 0.3; s += WIN - OVER) starts.push(s);
    if (!starts.length) starts.push(0);

    const words = [];
    for (let k = 0; k < starts.length; k++) {
      const s = starts[k];
      const a = Math.floor(s * sr), b = Math.min(pcm.length, Math.floor((s + WIN) * sr));
      const slice = pcm.subarray(a, b);
      if (slice.length < sr * 0.4) break;
      if (onProgress) onProgress({ stage: 'transcribe', chunk: k + 1, total: starts.length });
      const out = await p(slice, { return_timestamps: 'word' });
      const keepUntil = k === starts.length - 1 ? Infinity : WIN - OVER;
      (out.chunks || []).forEach(c => {
        const txt = String(c.text || '').trim();
        if (!txt) return;
        const parts = txt.split(/\s+/).filter(Boolean);
        const ts = c.timestamp || [null, null];
        const t0 = ts[0] != null ? ts[0] : (ts[1] != null ? ts[1] : 0);
        const t1 = ts[1] != null ? ts[1] : (ts[0] != null ? ts[0] : 0);
        if (t0 >= keepUntil) return;                    // 落在重叠区，交给下一个窗
        parts.forEach((pt, idx) => {
          const clean = pt.toLowerCase().replace(/[^a-z0-9']/g, '');
          if (!clean) return;
          const st = parts.length > 1 ? t0 + (t1 - t0) * idx / parts.length : t0;
          const en = parts.length > 1 ? t0 + (t1 - t0) * (idx + 1) / parts.length : t1;
          words.push({ w: NUM[clean] || clean, start: Math.round((s + st) * 100) / 100, end: Math.round((s + en) * 100) / 100, raw: pt });
        });
      });
    }
    const tokens = words.map(w => w.w);
    const text = words.map(w => w.raw || w.w).join(' ').replace(/\s+([,.!?;:])/g, '$1').trim();
    return { text, words, tokens };
  }

  /* ---------- 一次完整分析 ----------
     opts: { reference: 原文（跟读/读文本时给）, onProgress(stageInfo) }
     返回统一的结果对象；出错返回 { ok:false, error } */
  async function analyze(blob, opts) {
    opts = opts || {};
    const say = opts.onProgress || (() => {});
    try {
      say({ stage: 'decode' });
      const audio = await decode(blob);
      if (!audio.dur || audio.dur < 1.5) return { ok: false, error: '这段录音太短（不足 2 秒），没法分析' };
      const ac = acoustic(audio.pcm, audio.sr);
      if (!ac || ac.silent) return { ok: false, error: '录音里没有检测到说话声（全是静音）' };

      say({ stage: 'model' });
      const tr = await transcribe(audio, info => {
        if (info.stage === 'download') say({ stage: 'download', pct: info.pct });
      });
      say({ stage: 'finish' });

      const tokens = tr.tokens;
      const words = tokens.length;
      const dur = audio.dur;
      const wpm = dur > 0 ? Math.round(words / (dur / 60)) : 0;
      const articulation = ac.speechSec > 1 ? Math.round(words / (ac.speechSec / 60)) : wpm;
      const res = {
        ok: true,
        model: modelKey(),
        dur: Math.round(dur * 10) / 10,
        span: Math.round(ac.span * 10) / 10,
        speechSec: Math.round(ac.speechSec * 10) / 10,
        words, tokens, text: tr.text, wordTimes: tr.words,
        wpm, articulation,
        pauses2: ac.pauses2, pauses1: ac.pauses1, pauses05: ac.pauses05,
        pauses: ac.pauses.filter(p => p.len >= 0.5).map(p => ({ t: Math.round(p.t * 10) / 10, len: Math.round(p.len * 10) / 10 })),
        pauseTotal: Math.round(ac.pauseTotal * 10) / 10,
        fillers: countFillers(tokens),
        f0: ac.f0
      };
      if (opts.reference) {
        res.align = alignWords(opts.reference, tokens);
        res.coverage = coverage(opts.reference, tokens);
      }
      return res;
    } catch (e) {
      const msg = e && e.message ? e.message : String(e);
      return { ok: false, error: /fetch|network|Failed to fetch|Load model/i.test(msg)
        ? '识别模型没下载成功（' + msg + '）。检查网络后重试；模型只需下载一次'
        : msg };
    }
  }

  /* 只做声学（给原声算音高/参考语速，不跑识别） */
  async function acousticOnly(blob) {
    try {
      const a = await decode(blob);
      const ac = acoustic(a.pcm, a.sr);
      if (!ac || ac.silent) return null;
      return { dur: Math.round(a.dur * 10) / 10, pauses2: ac.pauses2, speechSec: Math.round(ac.speechSec * 10) / 10, f0: ac.f0 };
    } catch (e) { return null; }
  }

  return {
    MODELS, modelKey, setModel,
    ensure, decode, acoustic, acousticOnly, transcribe, alignWords, coverage, tokenize, analyze
  };
})();
