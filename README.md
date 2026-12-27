# 引路人 · WayPilot AI

> 2026 高德空间智能开发者大赛（形式 B · 独立 AI 应用）参赛作品  
> 线下活动到场指挥系统：从一份活动通知到空间核查、智能布岗、动态推演与双角色二维码发布。

## 在线体验（评委免登录、免配置 Key）

- **在线主入口（推荐 · 自定义域名）**：https://waypilot.dongtao.cloud
- **备用入口（Cloudflare Pages）**：https://waypilot-ai-e4ba83a.pages.dev
- **备用入口（Cloudflare Workers）**：https://waypilot-ai-e4ba83a.hdt996481.workers.dev
- **健康与依赖检查**：`https://waypilot.dongtao.cloud/health`、`https://waypilot.dongtao.cloud/ready`

打开网页后，无需登录或填写任何 API Key，可直接：
1. 粘贴任意真实线下活动通知（或点击「填入示例通知」）运行完整 **DeepSeek + 高德空间智能** 分析闭环；
2. 点击「仲恺研考 · 入口核查」体验历史真实通知 + 高德实时空间核查；
3. 点击「海岚大学 · 临时减员」直接体验有限资源组合求解、双策略切换与双通道二维码演练。

---

## 核心业务闭环

1. **AI 通知解析**：调用 DeepSeek Flash 提取活动名称、城市、校区、指定入口、易误到入口、适用人群、到场时间、到场地点、入场凭证、签到说明、交通调整及值守班次，逐项保留原文引用证据。
2. **高德空间核查**：联动高德 MCP、官方位置服务 Skill 与 Web 服务 API 核查校区/校门候选点，识别周边地铁出入口、公交站与停车场；入口存在歧义时暂停等待人工确认。
3. **智能路口识别**：对每条来路查询三段真实步行路线（直达 $O \to G$、误到 $O \to W$、纠正 $W \to G$），使用 Turf.js 按 5 米采样、15 米邻近、30 米持续分离单调对齐，回溯至转向前提醒点并计算绕行秒数代价（缺段、负值或禁行穿越标记待核，不输出虚假 0 分钟）。
4. **有限资源布岗**：最多 6 个候选岗、精确枚举最多 64 个子集，分别约束志愿者人数（`P`）与指示牌数（`S`），强制校验必守/禁用/互斥规则并按来路去重统计覆盖。
5. **动态决策推演**：支持加减志愿者/指示牌、锁定/禁用/移动岗位、换门预演、切换「优先减少绕行 / 优先覆盖更多来路 / 就近布岗 / 少换岗」策略，以及自然语言指令调整；人数和策略变化 100% 本地求解，零新增模型与地图请求。
6. **志愿者个人任务卡（`/task/{token}`）**：一人一码独立 HMAC 令牌，展示岗号、班次、来向、站位朝向、引导话术、应急联络、一键高德步行导航及两步回执（确认接收 → 我已到岗），组长端实时回收状态。
7. **来宾公共导航卡（`/guest/{publicId}`）**：免登录扫码查看核准后的公开入场信息（严格白名单隔离，不泄露名单与班次），支持一键高德步行导航；换门时可先暂停旧门导航，核准新门后原码原地升级为新版本。
8. **LangGraph.js 智能体编排**：基于 `@langchain/langgraph` 构建 `interpret → locate → investigate → allocate → human` 五节点状态图，由 Cloudflare D1 持久化修订号、检查点与租约，杜绝跨请求内存依赖与并发脏写。
9. **20 元模型预算保护**：服务端原子预留与按实结算 DeepSeek 用量（18 元触发保护线，留 2 元缓冲），单 IP 限流；触发保护后已发布卡片、手工编辑与本地组合推演仍可正常使用。

---

## 高德开放平台运行时能力清单

以下均为系统运行时实际调用的能力（所有调用均可在页面右上角「分析记录」抽屉中查看工具名、耗时与脱敏摘要）：

| 能力模块 | 实际调用接口 / 工具 | 业务用途 | 代码位置 |
| :--- | :--- | :--- | :--- |
| **高德 MCP Server** | `maps_text_search`、`maps_search_detail`、`maps_around_search` | 场地与校门核查、周边地铁/公交候选站点发现 | `worker/amap.ts` |
| **官方位置服务 Skill** | `amap-lbs-skill` (`walkingRoute`) | 批量获取直达 / 误到 / 纠正三段真实步行折线与秒数 | `worker/vendor/amap.js`、`worker/amap.ts` |
| **高德 Web 服务 API** | `v5/place/text`、`v5/place/around`、`v3/direction/walking` | 门址补查、按类型分半径检索出入口、步行规划缺段回退 | `worker/amap.ts` |
| **高德地图 JS API 2.0** | `webapi.amap.com/maps?v=2.0` + `/_AMapService/*` 安全代理 | 工作台地图渲染、多段路线与岗位联动、地图选点、保留底图来源 | `web/Map.tsx`、`worker/index.ts` |
| **高德 URI API** | `https://uri.amap.com/navigation?...&mode=walk&coordinate=gaode` | 志愿者导航至审核站位、来宾导航至核准校门（附复制位置回退） | `web/Cards.tsx` |

---

## 项目结构

```text
├── domain/          # 纯域模型与无网络算法（Turf.js 分岔识别、精确子集求解、回归算例）
├── worker/          # Cloudflare Workers + Hono API、LangGraph.js 编排、DeepSeek 与高德适配器
│   └── vendor/      # 适配 Workers 运行时的 amap-lbs-skill walkingRoute
├── web/             # React 19 + Vite + TypeScript 地图工作台与双角色移动端卡片
├── migrations/      # Cloudflare D1 SQLite 数据库迁移脚本
├── gateway/         # Cloudflare Pages 同源服务绑定网关（支持绑定国内可访问自定义域名）
├── scripts/         # 自动化部署脚本与端到端验收测试脚本
└── tests/           # 域算法与回归用例单元测试（OPT-01 ~ OPT-04 等）
```

---

## 本地运行与测试

### 1. 环境准备

需要 Node.js 20+ 与已配置密钥的 `.dev.vars`（参考 `.dev.vars.example`）：

```env
DEEPSEEK_API_KEY=你的_DeepSeek_API_Key
AMAP_WEB_KEY=你的_高德_Web服务_Key
AMAP_JS_KEY=你的_高德_Web端JS_Key
AMAP_SECURITY_CODE=你的_高德_JS安全密钥
```

### 2. 安装与测试

```bash
npm install
npm test          # 运行 8 项域算法、分岔识别与回归单元测试
npm run build     # TypeScript 类型检查 + Vite 前端构建
```

### 3. 本地联调与端到端验收

```bash
npm run dev       # 构建前端、应用本地 D1 迁移并启动 Wrangler (http://127.0.0.1:8787)
node scripts/acceptance.mjs http://127.0.0.1:8787
```

### 4. 部署到 Cloudflare

```bash
npx wrangler login
npm run deploy    # 自动创建/迁移远程 D1、上传 Secrets 并部署 Worker
```
