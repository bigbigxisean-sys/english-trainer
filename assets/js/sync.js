/* ============================================================
   Sync — 本地优先 + 后台同步（多设备共用同一进度）
   ============================================================ */
const Sync = (function () {
  const CFG_KEY = 'eng_sync_cfg';
  const DEFAULT_URL = 'https://investment-system-api.onrender.com/api/eng';
  let cfg = { url: '', key: '', version: 0, lastAt: null };
  try { cfg = Object.assign(cfg, JSON.parse(localStorage.getItem(CFG_KEY) || '{}')); } catch (e) {}

  let status = 'off';        // off | syncing | waking | ok | error
  let timer = null;
  let running = false;
  let applying = false;      // 正在应用远端数据，期间不触发上传

  function saveCfg() { try { localStorage.setItem(CFG_KEY, JSON.stringify(cfg)); } catch (e) {} }
  function configured() { return !!(cfg.url && cfg.key); }
  function normUrl(u) { return (u || '').trim().replace(/\/+$/, ''); }

  function setStatus(s, msg) {
    status = s;
    paint(msg);
  }
  function paint(msg) {
    const chip = document.getElementById('syncChip');
    if (!chip) return;
    const map = {
      off: ['未配置', 'dot-off'],
      syncing: ['同步中', 'dot-sync'],
      waking: ['唤醒服务器…', 'dot-sync'],
      ok: ['已同步', 'dot-ok'],
      error: ['同步失败', 'dot-err']
    };
    const [txt, cls] = map[status] || map.off;
    chip.innerHTML = `<span class="dot ${cls}"></span><span class="txt">${msg || txt}</span>`;
    chip.title = cfg.lastAt ? '上次同步 ' + new Date(cfg.lastAt).toLocaleString('zh-CN') : '点击设置云端同步';
  }

  /* ---------------- 合并策略 ---------------- */
  const RINGS = ['ring1', 'ring2', 'ring3', 'ring4'];
  function ringCount(s) { return s ? RINGS.filter(k => s[k]).length : 0; }
  function totalMin(s) { return s ? (s.minutes || 0) : 0; }
  function pickSession(a, b) {
    const ra = ringCount(a), rb = ringCount(b);
    if (ra !== rb) return ra > rb ? a : b;
    if (totalMin(a) !== totalMin(b)) return totalMin(a) > totalMin(b) ? a : b;
    return b;
  }

  function merge(local, remote) {
    if (!remote) return local;
    if (!local) return remote;
    const out = JSON.parse(JSON.stringify(remote));
    const lu = (local.meta && local.meta.updatedAt) || 0;
    const ru = (remote.meta && remote.meta.updatedAt) || 0;

    /* profile：有级别的优先，其次比时间戳。
       新设备首次打开会写入一份空白 profile，绝不能用它覆盖已有级别。 */
    const lp = local.profile || {}, rp = remote.profile || {};
    if (!rp.level && lp.level) {
      out.profile = lp;
    } else if (rp.level && !lp.level) {
      out.profile = rp;
    } else if (lu > ru) {
      out.profile = lp;
    }

    /* sessions：按日期一对一，取完成环数多的那份 */
    const map = {};
    (remote.sessions || []).forEach(s => { map[s.date] = s; });
    (local.sessions || []).forEach(s => { map[s.date] = map[s.date] ? pickSession(s, map[s.date]) : s; });
    out.sessions = Object.values(map).sort((a, b) => a.date.localeCompare(b.date));

    /* cards：按 id，掌握度高的优先；同分取更早到期 */
    const cmap = {};
    (remote.cards || []).forEach(c => { cmap[c.id] = c; });
    (local.cards || []).forEach(c => {
      const cur = cmap[c.id];
      if (!cur) { cmap[c.id] = c; return; }
      if ((c.reps || 0) > (cur.reps || 0)) cmap[c.id] = c;
      else if ((c.reps || 0) === (cur.reps || 0) && String(c.due) < String(cur.due)) cmap[c.id] = c;
    });
    out.cards = Object.values(cmap);

    /* materials：按 id 取并集，远端优先 */
    const mmap = {};
    (remote.materials || []).forEach(m => { mmap[m.id] = m; });
    (local.materials || []).forEach(m => { if (!mmap[m.id]) mmap[m.id] = m; });
    out.materials = Object.values(mmap);

    /* assessments：按 日期+题目 去重 */
    const amap = {};
    [...(remote.assessments || []), ...(local.assessments || [])].forEach(a => {
      amap[a.date + '|' + (a.prompt || '').slice(0, 40)] = a;
    });
    out.assessments = Object.values(amap).sort((a, b) => String(a.date).localeCompare(String(b.date)));

    out.meta = { updatedAt: Math.max(lu, ru) || Date.now() };
    return out;
  }

  /* ---------------- 网络 ---------------- */
  async function request(method, path, body) {
    const ctrl = new AbortController();
    const t1 = setTimeout(() => { if (status === 'syncing') setStatus('waking'); }, 2500);
    const t2 = setTimeout(() => ctrl.abort(), 60000);
    try {
      const res = await fetch(normUrl(cfg.url) + path, {
        method,
        headers: Object.assign(
          { 'Content-Type': 'application/json', 'X-Sync-Key': cfg.key },
          {}
        ),
        body: body ? JSON.stringify(body) : undefined,
        signal: ctrl.signal
      });
      return res;
    } finally {
      clearTimeout(t1); clearTimeout(t2);
    }
  }

  async function push(data, base) {
    const res = await request('PUT', '/state', { data, baseVersion: base });
    if (res.status === 409) {
      const j = await res.json();
      return { conflict: true, version: j.version, data: j.data };
    }
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    return { version: j.version, updatedAt: j.updatedAt };
  }

  async function run(opts) {
    if (!configured()) { setStatus('off'); return false; }
    if (running) return false;
    running = true;
    setStatus('syncing');
    try {
      const res = await request('GET', '/state');

      /* 远端为空：把本地推上去 */
      if (res.status === 204) {
        const r = await push(Store.state, 0);
        if (r.conflict) {
          await applyRemote(r.data, r.version);
        } else {
          cfg.version = r.version; cfg.lastAt = Date.now(); saveCfg();
          setStatus('ok', '已同步');
        }
        return true;
      }
      if (!res.ok) throw new Error('HTTP ' + res.status);

      const j = await res.json();
      const remote = j.data;
      const local = Store.state;
      const merged = merge(local, remote);
      const mergedStr = JSON.stringify(merged);
      cfg.version = j.version;
      cfg.lastAt = Date.now();
      saveCfg();

      if (mergedStr !== JSON.stringify(remote)) {
        /* 本地有远端没有的内容：合并后回写 */
        const r = await push(merged, j.version);
        if (r.conflict) {
          const m2 = merge(merged, r.data);
          await push(m2, r.version);
          await applyRemote(m2, r.version);
        } else {
          cfg.version = r.version; saveCfg();
          await applyRemote(merged, r.version);
        }
      } else if (mergedStr !== JSON.stringify(local)) {
        await applyRemote(merged, j.version);
      }
      setStatus('ok', '已同步');
      return true;
    } catch (e) {
      console.warn('同步失败', e);
      setStatus('error', navigator.onLine ? '同步失败' : '离线');
      return false;
    } finally {
      running = false;
      if (opts && opts.then) opts.then();
    }
  }

  /* 把合并结果写回本地并重绘 */
  async function applyRemote(data, version) {
    if (!data) return;
    applying = true;
    try {
      Store.replaceState(data);
      if (version) { cfg.version = version; saveCfg(); }
      if (window.rerenderAfterSync) window.rerenderAfterSync();
    } finally {
      applying = false;
    }
  }

  /* 本地改动 → 防抖上传 */
  function onLocalChange() {
    if (applying || !configured()) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const snapshot = JSON.parse(JSON.stringify(Store.state));
      push(snapshot, cfg.version).then(r => {
        if (r && r.conflict) return run();
        if (r && r.version) { cfg.version = r.version; cfg.lastAt = Date.now(); saveCfg(); setStatus('ok', '已同步'); }
      }).catch(() => setStatus('error', '同步失败'));
    }, 3500);
  }

  function connect(url, key) {
    cfg.url = normUrl(url);
    cfg.key = (key || '').trim();
    cfg.version = 0;
    saveCfg();
    return run();
  }
  function disconnect() {
    cfg = { url: '', key: '', version: 0, lastAt: null };
    saveCfg();
    setStatus('off');
  }
  function test(url, key) {
    return fetch(normUrl(url) + '/ping', { headers: { 'X-Sync-Key': (key || '').trim() } })
      .then(r => {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(j => {
        if (!j.ok) throw new Error(j.error || '服务异常');
        return j;
      });
  }

  return {
    get status() { return status; },
    get cfg() { return cfg; },
    get ready() { return configured(); },
    configured, run, onLocalChange, connect, disconnect, test,
    merge, paint: () => paint(),
    get defaultUrl() { return DEFAULT_URL; }
  };
})();
