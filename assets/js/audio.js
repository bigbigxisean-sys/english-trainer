/* ============================================================
   Audio — 语音合成 / 录音 / 语音识别 / 本地音频库
   ============================================================ */
const TTS = (function () {
  let voices = [];
  let voiceURI = '';
  let rate = 1.0;
  let queue = [];
  let idx = 0;
  let speaking = false;
  let hooks = {};

  function load() {
    if (!('speechSynthesis' in window)) return [];
    voices = speechSynthesis.getVoices().filter(v => /^en(-|_|$)/i.test(v.lang) || /english/i.test(v.name));
    voices.sort((a, b) => {
      const pref = v => (/US|United States/i.test(v.lang + v.name) ? 0 : /GB|United Kingdom/i.test(v.lang + v.name) ? 1 : 2);
      return pref(a) - pref(b);
    });
    return voices;
  }
  if ('speechSynthesis' in window) {
    load();
    speechSynthesis.onvoiceschanged = load;
  }

  function pickVoice() {
    if (!voices.length) load();
    if (voiceURI) {
      const v = voices.find(x => x.voiceURI === voiceURI);
      if (v) return v;
    }
    return voices.find(v => /Google US English|Microsoft Aria|Samantha|Zira/i.test(v.name)) || voices[0] || null;
  }

  function setPrefs(o) {
    if (o.voiceURI !== undefined) voiceURI = o.voiceURI;
    if (o.rate !== undefined) rate = Number(o.rate) || 1;
  }

  function splitSentences(text) {
    return (text || '').match(/[^.!?]+[.!?]*/g)?.map(s => s.trim()).filter(Boolean) || [];
  }

  function playSentence(text, opts) {
    return new Promise(resolve => {
      if (!('speechSynthesis' in window)) { resolve(); return; }
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      const v = pickVoice();
      if (v) u.voice = v;
      u.lang = v ? v.lang : 'en-US';
      u.rate = (opts && opts.rate) || rate;
      u.pitch = 1;
      u.onend = () => { speaking = false; resolve(); };
      u.onerror = () => { speaking = false; resolve(); };
      speaking = true;
      speechSynthesis.speak(u);
    });
  }

  function speakAll(text, opts) {
    return new Promise(resolve => {
      if (!('speechSynthesis' in window)) { resolve(); return; }
      speechSynthesis.cancel();
      const parts = splitSentences(text);
      queue = parts; idx = 0;
      const next = () => {
        if (idx >= queue.length) { speaking = false; resolve(); return; }
        const u = new SpeechSynthesisUtterance(queue[idx]);
        const v = pickVoice();
        if (v) u.voice = v;
        u.lang = v ? v.lang : 'en-US';
        u.rate = (opts && opts.rate) || rate;
        u.onend = () => { idx++; next(); };
        u.onerror = () => { idx++; next(); };
        speechSynthesis.speak(u);
      };
      speaking = true;
      next();
    });
  }

  function stop() {
    if ('speechSynthesis' in window) speechSynthesis.cancel();
    speaking = false;
  }

  return {
    load, setPrefs, pickVoice, splitSentences, playSentence, speakAll, stop,
    get voices() { return voices; },
    get rate() { return rate; },
    get speaking() { return speaking; },
    get supported() { return 'speechSynthesis' in window; }
  };
})();

/* ---------- 录音 ---------- */
const Rec = (function () {
  let mediaRecorder = null, chunks = [], stream = null, startedAt = 0;
  let supported = !!(navigator.mediaDevices && window.MediaRecorder);

  async function start() {
    if (!supported) throw new Error('此浏览器不支持录音');
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    chunks = [];
    const mime = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
    mediaRecorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
    mediaRecorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
    startedAt = Date.now();
    mediaRecorder.start();
  }

  function stop() {
    return new Promise(resolve => {
      if (!mediaRecorder || mediaRecorder.state === 'inactive') { resolve(null); return; }
      mediaRecorder.onstop = () => {
        const blob = new Blob(chunks, { type: chunks[0]?.type || 'audio/webm' });
        const duration = Math.round((Date.now() - startedAt) / 1000);
        if (stream) stream.getTracks().forEach(t => t.stop());
        resolve({ blob, url: URL.createObjectURL(blob), duration });
      };
      mediaRecorder.stop();
    });
  }
  function cancel() {
    try { mediaRecorder && mediaRecorder.state !== 'inactive' && mediaRecorder.stop(); } catch (e) {}
    if (stream) stream.getTracks().forEach(t => t.stop());
  }
  return { start, stop, cancel, get supported() { return supported; }, get active() { return mediaRecorder && mediaRecorder.state === 'recording'; } };
})();

/* ---------- 语音识别（可选，用于自动算 WPM）---------- */
const SR = (function () {
  const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null, text = '', running = false;

  function start(onUpdate, onEnd) {
    if (!Ctor) { onEnd && onEnd('unsupported', ''); return false; }
    text = '';
    rec = new Ctor();
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = e => {
      let fin = '';
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) fin += e.results[i][0].transcript + ' ';
      if (fin) text += fin;
      onUpdate && onUpdate(text.trim() || e.results[e.results.length - 1][0].transcript);
    };
    rec.onerror = e => { running = false; onEnd && onEnd(e.error, text.trim()); };
    rec.onend = () => { running = false; onEnd && onEnd('end', text.trim()); };
    try { rec.start(); running = true; return true; } catch (e) { return false; }
  }
  function stop() { try { rec && rec.stop(); } catch (e) {} running = false; }
  return { start, stop, get supported() { return !!Ctor; }, get text() { return text; } };
})();

/* ---------- IndexedDB 存录音 ---------- */
const AudioDB = (function () {
  const DB = 'eng_trainer_audio', STORE = 'clips';
  let dbp = null;
  function open() {
    if (dbp) return dbp;
    dbp = new Promise((res, rej) => {
      const r = indexedDB.open(DB, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore(STORE); };
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    return dbp;
  }
  async function put(key, blob) {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(blob, key);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }
  async function get(key) {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readonly');
      const rq = tx.objectStore(STORE).get(key);
      rq.onsuccess = () => res(rq.result || null);
      rq.onerror = () => rej(rq.error);
    });
  }
  async function del(key) {
    const db = await open();
    return new Promise((res, rej) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).delete(key);
      tx.oncomplete = res; tx.onerror = () => rej(tx.error);
    });
  }
  return { put, get, del };
})();

/* ---------- 真实音频：引用解析 + A–B 循环 ---------- */
const Clip = (function () {
  /* 材料.audio 支持两种写法：
     - https://…/clip.mp3     任意可直链的音频网址（跨设备可用）
     - idb:clip-<materialId>  本机上传的文件，存在 IndexedDB（不参与云同步） */
  function ref(mat) {
    if (!mat || !mat.audio) return null;
    const v = String(mat.audio).trim();
    if (!v) return null;
    if (v.startsWith('idb:')) return { kind: 'idb', key: v.slice(4), name: mat.audioName || '本机音频' };
    return { kind: 'url', src: v, name: mat.audioName || v.split('/').pop().split('?')[0] };
  }

  async function srcFor(mat) {
    const r = ref(mat);
    if (!r) return null;
    if (r.kind === 'url') return { src: r.src, name: r.name };
    try {
      const blob = await AudioDB.get(r.key);
      if (!blob) return { missing: true, name: r.name };
      return { src: URL.createObjectURL(blob), name: r.name };
    } catch (e) {
      return { missing: true, name: r.name };
    }
  }

  function fmt(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00';
    const m = Math.floor(sec / 60), s = Math.floor(sec % 60);
    return m + ':' + String(s).padStart(2, '0');
  }

  /* 带一位小数：A–B 打点要看得见 0.4 / 1.2 这种差别 */
  function fmtPrecise(sec) {
    if (!isFinite(sec) || sec < 0) return '0:00.0';
    const m = Math.floor(sec / 60), s = sec % 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  /* 存上传的文件，返回可写进材料的引用串 */
  async function saveFile(matId, file) {
    const key = 'clip-' + matId;
    await AudioDB.put(key, file);
    return 'idb:' + key;
  }

  return { ref, srcFor, fmt, fmtPrecise, saveFile };
})();
