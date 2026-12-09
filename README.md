# Wincy · 极简黑白日记个人主页（Next.js + Supabase + Vercel）

基于 **Next.js (App Router + TypeScript)** + **Supabase** + **Vercel**，严格黑白宋体排版，支持 PC 端双栏 / 手机端单栏自适应、在线后台编辑、匿名提问箱以及 X 亮点自动定时同步。

## 路由结构

- `/` — 主页（头像、签名、此刻 / Now、索引、底部匿名留字）
- `/fragments` — 碎碎念归档（支持手动发布 + 自动同步 X 亮点，按时间倒序）
- `/ask` — 匿名提问箱（陌生人匿名投递 + 已公开问答展示）
- `/admin` — 隐藏的站长后台（首页不放入口，使用 Supabase 管理员账号登录）
- `/api/sync-x` — X 亮点同步接口（由 Vercel Cron 每日自动触发，也可在 `/admin` 一键触发）

## 上线步骤（约 5 分钟）

### 1. 初始化 Supabase
1. 在 [Supabase](https://supabase.com) 新建项目。
2. 打开 **SQL Editor**，粘贴运行 `supabase/schema.sql`。
3. **关键安全设置**：
   - 进入 **Authentication -> Providers -> Email**，关闭 **Allow new users to sign up**；
   - 进入 **Authentication -> Users -> Add user**，手动创建你自己的管理员邮箱与密码（勾选 Auto Confirm User）。
4. 在 **Project Settings -> API** 复制：
   - `Project URL`
   - `anon public` key
   - `service_role` key（仅用于服务端同步接口）

### 2. 部署到 Vercel
1. 将 `wincy-home` 推到 GitHub 并在 Vercel 导入（Framework 自动识别为 **Next.js**）。
2. 在 Vercel 项目的 **Settings -> Environment Variables** 添加环境变量（可对照 `.env.example`）：
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CRON_SECRET`（任意随机字符串，用于保护 Vercel Cron）
   - `X_HIGHLIGHTS_FEED_URL`（推荐：你的 `@wincy66` X 亮点页 RSS / Atom / JSON Feed 地址，如 RSS.app / 自建 RSSHub；如有官方 X API v2 权限也可改填 `X_BEARER_TOKEN` + `X_USER_ID`）
3. 点击 **Deploy** 上线。

### 3. 本地开发
```bash
cp .env.example .env.local
# 可选：在 .env.local 填入 Supabase 配置（不填也会自动用默认数据展示）
npm install
npm run dev
```
访问 `http://localhost:3000` 即可预览，访问 `http://localhost:3000/admin` 进入后台。
