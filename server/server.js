// =============================================================================
// 英语听说训练系统 — 同步后端
// 存储适配：DATABASE_URL（Postgres/Neon/Supabase）或本地 SQLite（node:sqlite）
// 鉴权：单用户共享密钥（X-Sync-Key），比较用常量时间
// 并发：版本号乐观锁，冲突返回 409 + 服务端最新数据，由前端合并
// =============================================================================
const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3001;
const SYNC_KEY = process.env.SYNC_KEY || '';
const DATABASE_URL = process.env.DATABASE_URL || '';
const ROW_ID = 'default';

if (!SYNC_KEY) {
  console.warn('⚠️  未设置 SYNC_KEY，使用开发默认值 "dev-key"。上线前务必在环境变量里改掉。');
}
const ACTIVE_KEY = SYNC_KEY || 'dev-key';

/* ---------------------------------------------------------------- 存储层 */
function maskUrl(u) {
  return u.replace(/:\/\/([^:]+):[^@]+@/, '://$1:***@');
}

async function initPg() {
  const { Pool } = require('pg');
  const pool = new Pool({
    connectionString: DATABASE_URL,
    ssl: { rejectUnauthorized: false },
    family: 4,
    max: 4,
    idleTimeoutMillis: 30000
  });
  await pool.query(`
    CREATE TABLE IF NOT EXISTS sync_state (
      id          TEXT PRIMARY KEY,
      version     INTEGER NOT NULL DEFAULT 0,
      updated_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
      data        JSONB
    )`);
  console.log('✓ 存储：Postgres', maskUrl(DATABASE_URL));

  return {
    kind: 'postgres',
    async read() {
      const r = await pool.query('SELECT version, updated_at, data FROM sync_state WHERE id = $1', [ROW_ID]);
      if (!r.rows.length) return null;
      const row = r.rows[0];
      return { version: row.version, updatedAt: row.updated_at, data: row.data };
    },
    async cas(data, baseVersion) {
      if (baseVersion === 0) {
        const r = await pool.query(
          `INSERT INTO sync_state (id, version, updated_at, data)
           VALUES ($1, 1, now(), $2)
           ON CONFLICT (id) DO NOTHING
           RETURNING version, updated_at`,
          [ROW_ID, JSON.stringify(data)]
        );
        return r.rows[0] ? { version: r.rows[0].version, updatedAt: r.rows[0].updated_at } : null;
      }
      const r = await pool.query(
        `UPDATE sync_state SET version = version + 1, updated_at = now(), data = $2
         WHERE id = $1 AND version = $3
         RETURNING version, updated_at`,
        [ROW_ID, JSON.stringify(data), baseVersion]
      );
      return r.rows[0] ? { version: r.rows[0].version, updatedAt: r.rows[0].updated_at } : null;
    }
  };
}

function initSqlite() {
  const { DatabaseSync } = require('node:sqlite');
  const dir = path.join(__dirname, 'data');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const db = new DatabaseSync(path.join(dir, 'sync.db'));
  db.exec(`
    CREATE TABLE IF NOT EXISTS sync_state (
      id          TEXT PRIMARY KEY,
      version     INTEGER NOT NULL DEFAULT 0,
      updated_at  TEXT,
      data        TEXT
    )`);
  console.log('✓ 存储：本地 SQLite  ' + path.join(dir, 'sync.db'));

  return {
    kind: 'sqlite',
    async read() {
      const row = db.prepare('SELECT version, updated_at, data FROM sync_state WHERE id = ?').get(ROW_ID);
      if (!row) return null;
      return { version: row.version, updatedAt: row.updated_at, data: row.data ? JSON.parse(row.data) : null };
    },
    async cas(data, baseVersion) {
      const now = new Date().toISOString();
      if (baseVersion === 0) {
        const exists = db.prepare('SELECT version FROM sync_state WHERE id = ?').get(ROW_ID);
        if (exists) return null;
        db.prepare('INSERT INTO sync_state (id, version, updated_at, data) VALUES (?, 1, ?, ?)')
          .run(ROW_ID, now, JSON.stringify(data));
        return { version: 1, updatedAt: now };
      }
      const info = db.prepare(
        'UPDATE sync_state SET version = version + 1, updated_at = ?, data = ? WHERE id = ? AND version = ?'
      ).run(now, JSON.stringify(data), ROW_ID, baseVersion);
      if (!info.changes) return null;
      return { version: baseVersion + 1, updatedAt: now };
    }
  };
}

/* ---------------------------------------------------------------- 应用 */
(async function main() {
  const store = (/^postgres(ql)?:\/\//.test(DATABASE_URL)) ? await initPg() : initSqlite();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '8mb' }));

  /* 常量时间比较 */
  function safeEqual(a, b) {
    const ab = Buffer.from(String(a));
    const bb = Buffer.from(String(b));
    if (ab.length !== bb.length) return false;
    return crypto.timingSafeEqual(ab, bb);
  }

  function auth(req, res, next) {
    const key = req.headers['x-sync-key'];
    if (!key || !safeEqual(key, ACTIVE_KEY)) {
      return res.status(401).json({ error: '密钥不正确' });
    }
    next();
  }

  app.get('/', (req, res) => {
    res.type('text/plain').send(
      '英语听说训练系统 · 同步 API\n\n' +
      'GET  /api/health\n' +
      'GET  /api/state     (需要 X-Sync-Key)\n' +
      'PUT  /api/state     (需要 X-Sync-Key)\n'
    );
  });

  app.get('/api/ping', (req, res) => {
    res.json({ ok: true, service: 'eng-sync', storage: store.kind });
  });

  app.get('/api/health', async (req, res) => {
    try {
      const row = await store.read();
      res.json({ ok: true, storage: store.kind, hasState: !!row, version: row ? row.version : 0, time: new Date().toISOString() });
    } catch (e) {
      res.status(500).json({ ok: false, error: e.message });
    }
  });

  app.get('/api/state', auth, async (req, res) => {
    try {
      const row = await store.read();
      if (!row) return res.status(204).end();
      res.json({ version: row.version, updatedAt: row.updatedAt, data: row.data });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/state', auth, async (req, res) => {
    try {
      const body = req.body || {};
      const data = body.data;
      const base = Number.isInteger(body.baseVersion) ? body.baseVersion : 0;
      if (!data || typeof data !== 'object' || !data.profile) {
        return res.status(400).json({ error: 'data 缺失或格式不对' });
      }
      const out = await store.cas(data, base);
      if (!out) {
        const cur = await store.read();
        return res.status(409).json({
          error: 'conflict',
          version: cur ? cur.version : 0,
          updatedAt: cur ? cur.updatedAt : null,
          data: cur ? cur.data : null
        });
      }
      res.json({ ok: true, version: out.version, updatedAt: out.updatedAt });
    } catch (e) {
      console.error('PUT /api/state', e);
      res.status(500).json({ error: e.message });
    }
  });

  app.listen(PORT, () => {
    console.log(`▶ 同步后端已启动：http://localhost:${PORT}`);
    console.log(`  鉴权：${SYNC_KEY ? '已配置 SYNC_KEY' : '使用 dev-key（仅本地）'}`);
  });
})().catch(e => {
  console.error('启动失败：', e);
  process.exit(1);
});
