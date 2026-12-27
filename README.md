# 引路人 · WayPilot AI

> 2026 高德空间智能开发者大赛（形式 B · 独立 AI 应用）参赛作品  
> 线下活动到场指挥系统：从一份活动通知到空间核查、智能布岗、动态推演与双角色二维码发布。

## 在线体验（评委免登录、免配置 Key）

- **在线主入口（推荐 · 自定义域名）**：https://waypilot.dongtao.cloud
- **备用入口（Cloudflare Pages）**：https://waypilot-ai-e4ba83a.pages.dev
- **备用入口（Cloudflare Workers）**：https://waypilot-ai-e4ba83a.hdt996481.workers.dev
- **健康与依赖检查**：`https://waypilot.dongtao.cloud/health`、`https://waypilot.dongtao.cloud/ready`

打开网页后，无需登录或填写任何 API Key，可直接：
1. 粘贴任意真实线下活动通知（或点击「中大 · 单门」或「广工 · 多门」）运行完整 **DeepSeek + 高德空间智能** 分析闭环；
2. 点击「仲恺研考 · 入口核查」体验历史真实通知 + 高德实时空间核查；
3. 点击「海岚大学 · 临时减员」直接体验有限资源组合求解、双策略切换与双通道二维码演练。

---

## 工作台操作提示

- 地图默认突出业务路线。入口圈保留彩色，圈外降饱和。点击右上角「图层」中的「原始地图」可恢复标准底图与兴趣点，保留推演结果。
- 浅色虚线框根据场地中心和附近入口的坐标估算，只作范围示意。缺少可靠锚点时不画，框线不代表官方校界或可通行区域。
- 在桌面拖动左面板右侧的手柄调整宽度，或使手柄取得焦点后按左右键。双击或按 Enter 恢复默认。手机继续使用折叠面板。
- 发布后点击「下载导航卡」或「下载任务卡」生成带品牌和二维码的 PNG。个人卡含姓名、班次、岗位、朝向和话术，请单独发送给本人。换门后扫码查看最新版本，已保存的图片文字需重新导出。
- 工作台的路线来自当前活动。首页路线图为示意，海岚大学为合成训练，不提供真实导航。

## 核心业务闭环

0. **产品理念首页与多工作区漫游**：首页通过仲恺研考的路线示意图解释入口误走风险；工作区自动云端持久化 90 天（关闭重开不丢失），并支持一键切换多用户工作区与跨设备通行码漫游。
1. **AI 通知解析**：调用 DeepSeek Flash 提取活动名称、城市、校区、指定入口、易误到入口、适用人群、到场时间、到场地点、入场凭证、签到说明、交通调整及值守班次，逐项保留原文引用证据。
2. **高德空间核查与双模式校门识别（单门管控 + 多门就近分流）**：
   - **单门管控**：联动高德 MCP（含 `maps_geo` 兴趣点门址编码）与罗盘方位校验，自动揪出「搜校名高德默认落点偏离指定门」的空间陷阱；
   - **无固定校门 · 多门就近分流**：当通知仅给出校区地址（如「广东工业大学（大学城校区）」）未限制单一校门时，自动识别校区南北东西各向开放入口，按地铁口、各向公交站与自驾来向自动匹配最近校门并计算少走弯路时间，来宾扫码即可按到达站点点选最近校门一键导航。
3. **多方式路口识别与时间/距离双维量化**：支持 **步行** 与 **共享单车/骑行**（`v4/direction/bicycling`）实时切换及网约车/自驾精准落客提示；使用 Turf.js 按 5 米采样找出走错前最后可拦截分岔点，并在地图路线上直接标注绕行耗时与绕行距离（`+X 分钟 · +Y 米`）。
4. **有限资源布岗（明确区分 P 人岗 / S 牌岗）**：最多 6 个候选岗、精确枚举 64 个子集，明确区分 **`P` 真人志愿者岗（分流答疑）** 与 **`S` 指示牌立牌岗（单向清晰指引）**，强制校验必守/禁用/互斥规则并按来路去重统计覆盖。
5. **动态决策推演与真 DeepSeek 空间顾问**：支持加减人牌、切换策略（100% 本地毫秒级重算，零额外地图开销），并内置 **DeepSeek 实时现场指挥顾问**，基于当前真实站点距离、绕行秒数与管制信息自由回答任何提问并联动改岗。
6. **志愿者个人任务卡（`/task/{token}`）**：一人一码独立 HMAC 令牌，展示岗号、班次、来向、站位朝向、引导话术、应急联络、一键高德步行导航及两步回执（确认接收 → 我已到岗）。
7. **来宾公共导航卡（`/guest/{publicId}`）**：免登录扫码查看核准入口与凭证要求，支持 **高德步行导航 + 共享单车骑行导航 + 自驾落客定位复制**；历史回放案例亦开放 **30 分钟限时沙盒体验码** 供完整扫码演练。
8. **LangGraph.js 智能体编排**：基于 `@langchain/langgraph` 构建 `interpret → locate → investigate → allocate → human` 五节点状态图，由 Cloudflare D1 持久化修订号、检查点与租约，杜绝跨请求内存依赖与并发脏写。
9. **20 元模型预算保护**：服务端原子预留与按实结算 DeepSeek 用量（18 元触发保护线，留 2 元缓冲），单 IP 限流；触发保护后已发布卡片、手工编辑与本地组合推演仍可正常使用。

---

## 高德开放平台运行时能力清单

以下均为系统运行时实际调用的能力（所有调用均可在页面右上角「分析记录」抽屉中查看工具名、耗时与脱敏摘要）：

| 能力模块 | 实际调用接口 / 工具 | 业务用途 | 代码位置 |
| :--- | :--- | :--- | :--- |
| **高德 MCP Server** | `maps_geo`、`maps_text_search`、`maps_search_detail`、`maps_around_search` | 门址地理编码核准、场地核查、周边地铁/公交候选站点发现 | `worker/amap.ts` |
| **官方位置服务 Skill** | `amap-lbs-skill` (`walkingRoute`) | 批量获取直达 / 误到 / 纠正三段真实步行折线、距离与秒数 | `worker/vendor/amap.js`、`worker/amap.ts` |
| **高德 Web 服务 API** | `v3/geocode/geo`、`v5/place/text`、`v5/place/around`、`v3/direction/walking`、`v4/direction/bicycling` | 门址地理编码回退、分类型站点检索、步行缺段回退与共享单车骑行路线规划 | `worker/amap.ts` |
| **高德地图 JS API 2.0** | `webapi.amap.com/maps?v=2.0` (`amap://styles/normal`) + `/_AMapService/*` 安全代理 | 极简高对比度底图、目标门焦点光圈、路线绕行气泡与 P/S 岗位联动 | `web/Map.tsx`、`worker/index.ts` |
| **高德 URI API** | `https://uri.amap.com/navigation?...&mode=walk\|ride&coordinate=gaode` | 志愿者步行到岗导航、来宾步行/共享单车双模式导航（附网约车落客定位复制） | `web/Cards.tsx` |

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
npm test          # 运行布岗求解、分岔识别、标注避让与卡片字段回归测试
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
