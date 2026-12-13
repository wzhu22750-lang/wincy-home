# Wincy · 极简黑白日记个人主页（Next.js + Supabase + Vercel）

基于 **Next.js (App Router + TypeScript)** + **Supabase** + **Vercel**，首页采用黑白宋体排版，日记本采用水墨目录和浅色纸纹阅读页，支持 PC 端双栏 / 手机端单栏自适应、单密码登录的在线后台、匿名提问箱以及 X 亮点自动定时同步。

## 路由结构

- `/` — 主页（头像、签名、此刻 / Now、索引、底部匿名留字）
- `/diary` — 日记目录、日历、跨月搜索、随机阅读和那年今日
- `/diary/[id]` — 公开日记和匿名回信
- `/admin/diary` — 站长登录后写日记、恢复草稿、预览和管理
- `/fragments` — 碎碎念归档（支持手动发布 + 自动同步 X 亮点，按时间倒序）
- `/ask` — 匿名提问箱（陌生人匿名投递 + 已公开问答展示）
- `/admin` — 隐藏的站长后台（首页不放入口，单密码登录，密码由环境变量 `ADMIN_PASSWORD` 控制）
- `/api/sync-x` — X 亮点同步接口（由 Vercel Cron 每日自动触发，也可在 `/admin` 一键触发）

## 上线步骤（约 3 分钟）

### 1. 初始化 Supabase
1. 在 [Supabase](https://supabase.com) 新建项目。
2. 打开 **SQL Editor**，粘贴运行 `supabase/schema.sql`（无需再配置任何邮箱登录用户）。
3. 在同一项目中执行一次 [日记迁移](supabase/migrations/20261212171312_diary.sql)。已有站点只执行这份迁移，无需重跑初始化脚本。迁移会新建两张表，为 messages 添加日记关联和私密回信约束。请先完成迁移再发布代码。
4. 在 **Project Settings -> API** 复制：
   - `Project URL`
   - `anon public` key
   - `service_role` key

### 2. 部署到 Vercel
1. 在 Vercel 导入仓库 `wzhu22750-lang/wincy-home`（自动识别为 **Next.js**）。
2. 在 Vercel 项目的 **Settings -> Environment Variables** 添加环境变量（对照 `.env.example`）：
   - `ADMIN_PASSWORD` = 你的后台访问密码
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `CRON_SECRET`（任意随机字符串，用于保护 Vercel Cron）
   - `X_HIGHLIGHTS_FEED_URL`（你的 `@wincy66` X 亮点页 RSS / Atom / JSON Feed 地址）
3. 点击 **Deploy** 上线，访问 `https://你的域名/admin` 直接输入密码即可管理内容。

### 3. 本地开发
```bash
npm install
npm run dev
```
访问 `http://localhost:3000` 预览，访问 `http://localhost:3000/admin` 输入 `.env.local` 中的密码进入后台。


## 写日记

在 `/admin` 登录，点击「管理日记」。新建日记使用北京时间，可补写、同日多篇。每篇可附一张压缩照片和一幅手写笔迹，保存在日记记录中。日记数据由服务端凭据读写，未使用端到端加密。

| 可见性 | 访客看到的内容 |
| --- | --- |
| 私密 · 留锁页（默认） | 日期与锁页提示，包括日历标记 |
| 私密 · 完全隐藏 | 不显示 |
| 草稿 | 不显示 |
| 公开 | 标题、正文、附件和回信入口 |

编辑时自动保存一份独立的恢复草稿，只有点击完成或确认公开后才更新原文。站点共用一个恢复位置，多篇未完成的日记可分别将可见性设为「草稿」并保存。出现版本冲突时，先复制保留当前修改，再刷新核对。删除日记不可撤销。已公开的内容可能已被读者保存。

读者在文末寄信，站长在收件箱点日期可查看原文。匿名回信仅允许私密回复。删除原文后，回信和投递时对应的日记日期保留，读者可通过提问箱或回执链接查看回复。
