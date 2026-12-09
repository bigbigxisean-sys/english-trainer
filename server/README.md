# 同步后端

给前端提供「多设备同一进度」的存储。只有一个用户、一份状态，逻辑刻意做得极简：
**整份 JSON + 版本号乐观锁**，冲突时把服务端最新数据交回前端合并。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查，返回存储类型与当前版本 |
| GET | `/api/state` | 取状态。空库返回 204 |
| PUT | `/api/state` | 写状态。body: `{data, baseVersion}`；版本不符返回 409 + 最新数据 |

除 health 外都需要请求头 `X-Sync-Key`。

## 存储

- 有 `DATABASE_URL`（`postgres://…`）→ 用 Postgres（Neon / Supabase / 自建）
- 没有 → 用本地 SQLite（`node:sqlite`，文件在 `server/data/sync.db`）

同一份代码，本地开发和线上部署不用改。

## 本地跑

```bash
cd server
npm install
SYNC_KEY=testkey PORT=3001 node server.js
```

前端「设置 → 云端同步」填 `http://127.0.0.1:3001` 和 `testkey`。

## 部署（Render + Neon，免费且数据不丢）

> ⚠️ 不要只把 SQLite 放在 Render 免费实例上：免费实例的磁盘是临时的，重新部署就清空。
> 免费方案必须用外部 Postgres。

1. **Neon**（neon.tech，免费，不需要信用卡）→ New Project → 复制 `postgresql://…` 连接串。
2. **Render** → New → Blueprint → 选本仓库 → 它会读 `server/render.yaml`。
   （或 New → Web Service → Root Directory 填 `server`，Build `npm install`，Start `node server.js`）
3. 环境变量：
   - `SYNC_KEY`：自己定一个长随机串（Blueprint 会自动生成，去 Dashboard 复制）
   - `DATABASE_URL`：粘贴 Neon 连接串
4. 部署完访问 `https://<name>.onrender.com/api/health`，应返回 `{"ok":true,"storage":"postgres"}`。
5. 前端「设置 → 云端同步」填地址和密钥，三台设备各填一次。

免费实例空闲 15 分钟会休眠，首次请求要 20–40 秒唤醒。前端是本地优先：先显示本机数据，后台再同步，所以不会被这个延迟卡住。

## 不参与同步的东西

录音文件（IndexedDB）只在各自设备上，不上传。要跨设备听自己的录音，需要另做对象存储，成本不划算。
