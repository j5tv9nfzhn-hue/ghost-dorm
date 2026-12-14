# 猛鬼宿舍 · Web 版

把床铺好，把门焊死，活到天亮。手机和电脑共用一套操作，单人能存档，双人用房号私密联机。

**线上地址：https://ghostdorm.magpie-artex.de5.net**（Cloudflare Worker + 自定义域名；`*.workers.dev` 在国内 DNS 被污染，只作备用）

- **单人守夜**：无限波，床产金币、门升级、三个炮位、闪光/铁门两个技能。刷新、断网、关标签页都能接着上一局。
- **入室**：门被撞开不是立刻结束——鬼会走进屋里，趴在床边一点点吸你的命；这十秒里你动不了，只能看着自己撑多久。
- **配乐**：没有音频文件，主菜单、房间、战斗、结算各有一套现场合成的背景音乐，战斗会跟着波数和门血变紧。
- **双人私密联机**：6 位房号的房间，最多两人。房主的浏览器跑这一局，Cloudflare Durable Object 只做房间和消息中转；谁的先被破门谁输。
- **数据持久化**：本地 `localStorage` 即时保存；可选 Supabase 云存档，用一串存档码在任意设备接回记录。
- **自适应**：桌面是「画面 + 右侧操作栏」，手机竖屏是「画面上 + 底部大按钮」，横屏自动改成左右布局。

## 快速开始

```bash
npm install
npm run dev        # wrangler dev：静态资源 + 联机 WebSocket，http://127.0.0.1:8787
```

只想玩单机、不测联机：

```bash
npm run dev:static # 纯静态服务器，http://127.0.0.1:8788
```

想让同一 Wi-Fi 下的手机直接连这台电脑：

```bash
npx wrangler dev --ip 0.0.0.0 --port 8787   # 然后在手机上开 http://<电脑局域网 IP>:8787
```

`npm run dev` 用的是 Cloudflare 的本地运行时（workerd），Durable Object、房间码、双人同步全部与线上一致，不需要登录 Cloudflare。

## 部署到 Cloudflare

```bash
npx wrangler login          # 浏览器里授权一次
npx wrangler deploy         # 输出 https://ghost-dorm.<你的子域>.workers.dev
```

`wrangler.jsonc` 里已经配好：

- 静态资源：`public/`（同一个 Worker 直接托管，不需要另外的 Pages 项目）
- Durable Object：`RoomDO`，用 6 位房号做 `idFromName`，一个房间一个实例
- 路由：`/api/room/<code>/ws` 走 WebSocket，其余交给静态资源

如果要用自己的域名，在 Cloudflare 控制台 → Workers → ghost-dorm → Settings → Domains & Routes 里绑定即可。

## 线上部署现状

| 项目 | 值 |
| --- | --- |
| Worker 名 | `ghost-dorm`（账户 `151ba5486fc6e9e9eef7bd321c101ed0`） |
| 自定义域名 | `ghostdorm.magpie-artex.de5.net`（AAAA `100::` + Worker 路由） |
| 备用地址 | `https://ghost-dorm.nekoha-dorm.workers.dev` |
| Durable Object | `RoomDO`（6 位房号 `idFromName`）+ 单例 `HubDO`（房间注册表、封禁、公告、审计） |
| Supabase | `https://zpfbmxyakixtqqjjbuys.supabase.co`（URL / publishable key 存在 Worker secret） |

重新部署就是 `npx wrangler deploy`；`wrangler.jsonc` 里的 `routes` 会把域名一起带上。

## 配置 Supabase 云存档（可选）

不配也能玩，只是记录只存在当前浏览器里。

1. 建一个 Supabase 项目，打开 **SQL Editor**，把 [`supabase/schema.sql`](supabase/schema.sql) 整段执行（包含末尾的 `revoke` / `grant`：表对匿名角色完全关闭，只能凭存档码调函数）。**已经在跑的项目也要重跑一次**，否则旧的开放策略还在。
2. 打开 **Project Settings → API**，复制 `Project URL` 和 `anon public` key。
3. 让 Worker 读到这两个值，二选一：
   - 直接写进 `wrangler.jsonc` 的 `vars`（anon key 本身是公开的，真正的防线是表不可枚举、只能凭码调函数）；
   - 或者 `npx wrangler secret put SUPABASE_URL` / `npx wrangler secret put SUPABASE_ANON_KEY`。
4. 本地开发复制 `.dev.vars.example` 为 `.dev.vars`，填入同样的值。

前端通过 `GET /api/config` 拿到这两项，`public/src/cloud.js` 用原生 `fetch` 调 Supabase 的 `dorm_saves_get` / `dorm_saves_put` 两个函数（`/rest/v1/rpc/...`），没有引入 SDK。

改完 SQL 可以本地验一下权限（只读，不写数据）：

```bash
node tools/cloud-live-check.mjs
```

> 存档码是唯一的凭据：10 位、32 进制随机（约 1.1e15 种），知道码就能读写那一行；不知道码既列不出表，也读不到别人的记录。别把码公开贴出去；丢了码，云端记录就找不回来。

## 管理员后台

地址：`https://ghostdorm.magpie-artex.de5.net/admin`，密码是 Worker secret `ADMIN_PASSWORD`（改密码：`npx wrangler secret put ADMIN_PASSWORD`）。

- 概览：在线房间 / 在线玩家 / 云端存档数 / 封禁数 / 公告
- 房间：谁在线、房主和室友的名字；踢人、解散房间、封禁房号（被封的码建房和进房都会被拒）
- 云存档：列最近 40 条（需 `SUPABASE_SERVICE_KEY`），看 JSON、删档
- 公告与开关：首页公告条；维护模式下双人联机按钮变灰、新连接一律 503，已开的房间能打完
- 审计：登录、踢人、解散、封禁、改公告、删档都记一条，带时间和 IP

实现上：房间注册表和开关放在单例 Durable Object `HubDO` 里（`worker/hub.js`），后台接口在 `worker/admin.js`，会话是 HMAC 签名的 HttpOnly cookie（退出会递增 epoch，让所有会话立即失效），登录失败 8 次锁 10 分钟。

## 操作

| 事情 | 手机 | 电脑 |
| --- | --- | --- |
| 升级床/门、造炮台 | 点底部按钮 | 点右侧按钮，或按 `1`–`8` |
| 选炮台类型 | 点空炮位 → 选机枪/冰霜/电击 | 同上 |
| 暂停 | 右上角暂停 | `P` / `Esc` |

炮台：机枪单体速射、冰霜命中减速 45%、电击连锁 3 个目标。床给金币，门给血量，修补按门血上限回 30%。

门外来的东西：**裂口**（裂到耳根的嘴和长爪）、**长腿**（细长腿、蒙面、跑得最快）、**缝合**（缝线巨汉，血厚拳头重）。第 7 波后开始混合出现。

## 角色

主菜单最下面一排是可选角色，选中的会被记住（只存在本地档案里，云存档不带角色），并且站进 302 的门口。

| 角色 | 被动 |
| --- | --- |
| 夜班生 | 床的收入 +6% |
| 宿管 | 门血上限 +12% |
| 娃娃 | 炮台伤害 +6% |
| 绷带 | 修补多回 8% |
| 红裙 | 击杀赏金 +12% |
| 礼帽 | 闪光冷却 -20% |
| 护士 | 修补多回 12% |
| 保安 | 开局金币 +20% |

被动在 `public/src/core/state.js` 里统一走 `charMods()`，单人、双人（房主权威）都生效；双人时房主会在开局消息里把两个角色一起发过去。

## 目录

```
public/
  index.html          单页骨架（菜单 / 房间 / 游戏 / 结算 / 存档 / 设置）
  admin.html          管理后台（概览 / 房间 / 云存档 / 开关 / 审计）
  styles.css          手绘夜色主题 + 三套响应式布局
  src/
    main.js           状态机、渲染循环、联机编排
    ui.js             DOM 操作栏、HUD、弹层、页面数据
    menu.js           主菜单的 Canvas 场景（宿舍楼、月亮、灯光、角色站位）
    net.js            WebSocket 客户端（房间探测、重连语义、ping）
    cloud.js          Supabase RPC 客户端（凭码调 dorm_saves_get / dorm_saves_put）
    music.js          程序化背景音乐（和弦、铃音、心跳，全部合成）
    storage.js        localStorage 档案、统计、存档码
    core/
      constants.js    关卡尺寸、炮台/鬼/经济数值
      ink.js          手绘工具（抖动墨线、斜线阴影、纸纹）
      characters.js   六个角色的立绘 + 头像 + 被动表
      state.js        纯游戏逻辑（不碰 DOM，可在 Node 里跑）
      render.js       Canvas 2D 场景绘制（走廊、宿舍、床、炮台、鬼）
      fx.js           粒子、曳光、震屏、横幅
      audio.js        WebAudio 合成的音效（没有音频文件）
worker/
  index.js            Worker 入口：静态资源 + /api/config + 房间路由
  room.js             Durable Object：两人座位、消息转发、掉线通知
  hub.js              单例 Durable Object：房间注册表、封禁、公告/维护、审计
  admin.js            后台接口：HMAC 会话、限流、踢人/解散、云存档管理
supabase/schema.sql   云存档表 + 只允许凭码调用的函数
tools/                模拟、语法检查、云存档测试（浏览器脚本为历史遗留，不再使用）
```

## 数值与平衡

游戏逻辑集中在 `public/src/core/state.js`，不依赖浏览器，所以可以直接在终端里跑：

```bash
npm run sim   # 空闲 / 贪心 / 龟缩 三种打法各跑 5 个种子，输出撑到第几波
```

当前平衡下：完全不动会死在第 2 波；正常打能到 18–20 波（约 8 分钟）；只堆炮台、精打细算能到 23 波左右。

## 中国大陆访问

`*.workers.dev` 在国内经常连不上，Supabase 默认域名也不稳定。要长期给国内的人玩，建议：

- 给 Worker 绑一个自己的域名（Cloudflare 控制台 → Workers → 你的项目 → Settings → Domains & Routes），并确认该域名的解析线路在目标地区可用；
- 或者先只在本地 / 局域网玩，把公网联机当附加能力。

## 已知取舍

- 联机是**房主权威**：房主浏览器算这一局，每 50ms 广播一次状态，室友只发操作。房主掉线这一局就结束（会提示），不做主机迁移。
- 破门之后还有约 10 秒的入室吸血：玩家不能操作，但炮台仍在打走廊里的鬼；这十秒算进存活时间。
- 背景音乐受浏览器自动播放限制，必须有一次点击（开始游戏、点音效）之后才会响；设置里可以单独关掉。
- 房间里只有两个人，没有匹配大厅；房号即隐私。
- 云存档没有账号体系，靠存档码；同一串码在多台设备上会做「取最大值」合并，不会互相覆盖成更差的记录。
- 表对所有匿名请求关闭，只能凭码调函数；拿到码的人可以覆盖那一条记录——码就是密码，别外传。
