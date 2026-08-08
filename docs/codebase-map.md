# Coding Agent 代码库地图

更新时间：2026-07-27

本文帮助 Codex、Claude Code 和其他 Coding Agent 在几分钟内找到正确改动边界。它不是第二份架构事实源：运行行为以[当前架构](architecture.md)为准，未来设计以[重构路线图](refactoring-roadmap.md)为准，协作和验证规则以仓库根目录的 `AGENTS.md` 为准。

## 开始工作前

1. 执行 `git fetch origin`、`git status --short --branch`、`git rev-parse HEAD` 和 `git rev-parse origin/main`。
2. 阅读 `AGENTS.md`、本文、`docs/architecture.md` 和改动领域的契约文档。
3. 从真实调用链追踪行为，不要根据旧对话或文件名猜实现。
4. 先写或找到能证明行为的确定性 smoke，再改代码。

## 一条 Trace 如何流动

```text
pma CLI / adapter
  -> Capture Proxy 或 OTel ingestor
  -> CaptureRecord + provenance
  -> SQLite content blocks / request tree
  -> SourceRepository + domain services
  -> Viewer HTTP API
  -> browser API client + store
  -> feature model/controller/renderer
```

每一层只拥有一类责任：adapter 发现和启动 Agent，capture 层保存证据，Trace Domain 建立语义关系，repository/service 管数据与副作用，HTTP route 做协议适配，Viewer feature 负责展示和交互。

## 按需求定位

| 要修改的行为 | 首先阅读 | 通常不应直接修改 |
| --- | --- | --- |
| CLI 命令、wrapper、进程退出、安装卸载 | `bin/`、`src/core/platform.mjs`、`src/core/app-paths.mjs`、`src/core/process-tools.mjs` | Viewer renderer |
| Proxy 请求/回复捕获、响应 Content-Encoding 解码和 wire/decoded provenance | `src/core/capture-proxy.mjs`、`provenance.mjs`、[模型回复归一化契约](model-response-normalizer-contract.md) | UI 文案、把 decoded JSON 称为逐字 wire body、对未知/失败编码强行 UTF-8/JSON 解析 |
| Watch 新建/复用/恢复、暂停/停止、共享代理和动态路由 | `src/server/watch-runtime-service.mjs`、[Service 契约](watch-runtime-service-contract.md) | 在 Router、wrapper、Source service 或 Agent send 各维护一份 watch Map/恢复策略 |
| Claude Code OTel 关联与入库 | `src/core/otel-capture.mjs`、`otel-events.mjs`、`src/server/otel-ingest-service.mjs`、`src/adapters/claude-otel.mjs`、[Service 契约](otel-ingest-service-contract.md) | 在 HTTP route 复制配对算法，或让 core 解析层直接写 Store |
| Codex Desktop 受管精确捕获、thread 选择性路由、等待/绑定与 rollout 观察 | `src/adapters/codex-desktop-installation.mjs`、`codex-desktop-managed-session.mjs`、`codex-app-server-relay.mjs`、`codex-app-server-protocol.mjs`、`codex-desktop-session.mjs`、`codex-desktop-discovery.mjs`、`codex-rollout-normalizer.mjs`、`codex-exact-proxy.mjs`、`src/server/codex-pending-capture-reader.mjs`、`codex-rollout-capture-reader.mjs`、[托管精确捕获](codex-desktop-managed-exact-capture.md)、[证据与 Viewer 契约](codex-rollout-evidence-and-viewer-contract.md) | 扫描并导入全部 Codex 历史、把 rollout 冒充 wire request、热切换已加载 thread、持久化 App Server JSON-RPC/认证值，或把订阅认证转发到非 first-party host |
| 页面向 Agent 独立发送消息 | `src/server/agent-send-service.mjs`、`src/viewer/agent-composer-*`、[Service 契约](agent-send-service-contract.md) | renderer 启动进程、Service 直接拥有 watch 恢复，或暗示消息会进入原终端上下文 |
| OpenCode、CodeBuddy、OpenClaw、Trae 或新 Agent | 已通过标准 OpenAI/Anthropic base URL 的自研 Harness 先从 `bin/peekmyagent.mjs` 的 `runObservedHarness`、`scripts/observe-wrapper-smoke.mjs` 和共享 protocol/response contract 开始；它只提供协议级 exact capture，不推断 Harness 私有语义。OpenCode 专用路径从 `runOpenCodeAgent`、`src/adapters/opencode-config.mjs` 和 `scripts/opencode-*-smoke.mjs` 开始。CodeBuddy 从 `runCodeBuddyAgent`、`src/adapters/codebuddy-config.mjs`、子进程 `codebuddy-model-config-hook.cjs`、`src/core/redaction.mjs` 的 adapter-scoped safe Header semantics、`src/trace/request-profile.mjs` 的 Header/body 交叉归属、`scripts/codebuddy-*-smoke.mjs` 和 `scripts/run-codebuddy-wrapper-smoke.mjs` 开始；真实安装包的 Read/subagent/resume 假上游证据见 `scripts/codebuddy-local-mock-probe.mjs`。通用流程见[新 Harness 适配工作手册](new-harness-adaptation-playbook.md)、[OpenCode 专项计划](opencode-cli-adaptation-plan.md)和[CodeBuddy 专项计划](codebuddy-code-adaptation-plan.md) | 在 SourceRepository、Viewer API、`client.js`、renderer 或翻译策略中增加 `agent/provider` 分支，按展示名定义协议或私有机制，先做 Viewer 再补协议证据，混淆 evidence/source，把 Harness purpose Header 当绝对事实，按 `/` 前缀猜 Harness 注入，或把 server event 冒充 wire request |
| SQLite 连接/写入/维护与 schema migration | `src/core/persistence-store.mjs`、`src/persistence/migrations/`、[Response 写入事务契约](capture-response-transaction-contract.md) | 绕过 migration 直接改 schema、拆散 response 原子写入，或让 read repository 拥有连接生命周期/写事务 |
| persisted Capture 分页、窗口、body 重建与 response 水合 | `src/persistence/repositories/sqlite-capture-read-repository.mjs`、[读取仓库契约](sqlite-capture-read-repository-contract.md) | 在 Source reader、HTTP route 或 Viewer projector 重写 SQLite 查询和 blob 水合 |
| content、thinking、tool use、tool result 基础解析 | `src/trace/content-parts.mjs`、对应 contract smoke | 在上行/下行各维护一份 block 解析 |
| 外层工具中的嵌套工具派发、Skill 指令读取等可验证语义 | `src/trace/tool-call-semantics.mjs`、`scripts/tool-call-semantics-contract-smoke.mjs` | Renderer 解析脚本文本、隐藏原始调用，或根据工具名猜测未被 Trace 观测的服务器端行为 |
| 真实用户输入、slash command、Harness/Codex 标签注入、任务通知 | `src/trace/message-semantics.mjs`、`src/translation/request-materials.mjs`、对应 contract smoke | 在 Server/Turn/标题/UI 各写一套 marker 正则，或用泛化 XML 规则改写 Raw 证据 |
| 请求协议识别、上下行条目/工具生命周期、provider 与 main/subagent/metadata/background 归因 | `src/shared/request-payload.mjs` 统一递归工具目录、限定名和叶子 Raw 路径；`src/trace/request-profile.mjs`、`src/trace/protocol-exchange.mjs`、`src/trace/request-attribution.mjs` 负责协议与归因；见 [Protocol Exchange 契约](protocol-exchange-contract.md)、[官方 Schema 覆盖](protocol-schema-coverage.md)及对应 contract smoke | 在 Server/Viewer/adapter 中散落 model、path、header 或后台任务判断；按 Agent 名称定义协议；把 `additional_tools` 当空 Developer 消息；把 namespace 当可调用工具计数；让 Renderer 重新解析 provider Raw |
| exact/partial/semantic request-response 证据、Viewer 证据文案与 Harness 生命周期事件 | `src/trace/evidence-profile.mjs`、`capture-semantic-event.mjs`、adapter provenance、`src/viewer/evidence-view-model.js`、[证据与 Viewer 契约](codex-rollout-evidence-and-viewer-contract.md) | 用 `body_source` 推断网络完整度、把本地生命周期事件伪装成模型请求，或在 Viewer/renderer 按 Agent 名称重猜证据等级 |
| 请求 System/Tools/消息/工具交互字符构成 | `src/trace/request-composition.mjs`、对应 contract smoke | 在 Viewer Server 或 Renderer 中重新统计 payload |
| 模型下行 JSON/SSE、usage、stop reason | `src/trace/model-response-normalizer.mjs`、对应 contract smoke | 在 Viewer Server/renderer 按 provider 重写解析 |
| Turn、context delta、子 Agent 血缘 | `src/trace/` 和对应 contract smoke | Viewer 中重新猜测关系 |
| Source 列表、读取、重命名/归档/删除 | `src/server/source-*` provider/repository/service | HTTP route 直接操作文件或 SQLite |
| 左侧观察对象、Source/项目导航与菜单 | `src/viewer/session-navigator-*`；应用副作用在 `client.js` | 混排不同 Agent、每次渲染重新绑定按钮或 renderer 直接调用 API |
| Trace 导入导出与脱敏 | `src/server/trace-bundle-service.mjs`、`src/core/redaction.mjs` | 浏览器自行拼 bundle |
| Viewer 翻译材料提取、刷新、Developer/Assistant 文本、Harness 提示词、provider 路由与 occurrence | `src/translation/request-materials.mjs`、`src/translation/materials.mjs`、`src/translation/provider-policy.mjs`、`src/server/viewer-translation-adapter.mjs`、`scripts/translate-materials-zh.mjs`、[材料契约](translation-material-contract.md)、[翻译块协议](translation-block-contract.md)、[Adapter 契约](viewer-translation-adapter-contract.md) | 在 HTTP route 或 `client.js` 重写 System/Developer/Tools/Harness/Response 提取、marker/hash/occurrence；自动发送用户/历史消息；或让已知 Agent 被环境变量静默改投另一个 Agent/provider |
| Viewer 翻译缓存、用户动作、语言偏好、生成异步阶段和语言/Source 竞态 | `translation-cache-controller.js`、`translation-action-controller.js`、`translation-action-model.js`、`translation-generation-operation.js`、`translation-language-catalog.js`、`language-preferences-controller.js`、[Cache Controller 契约](translation-cache-controller-contract.md)、[Action Controller 契约](translation-action-controller-contract.md)、[语言偏好契约](language-preferences-controller-contract.md) | 在 `client.js` 恢复第二份语言目录、localStorage key、cache/action registry、复制格式或生成序列，绕过 operation runner 直接串 provider/cache 副作用，或让任一控制器拥有其他 feature 的 HTML |
| 本机 Skills 目录、主文件/关联资源按需读取与翻译入口 | `src/server/skill-library-service.mjs`、`src/contracts/viewer-api.mjs` 的 Skill DTO、`src/viewer/skill-library-model.js`、`skill-library-renderer.js`、`skill-library-controller.js`、[Skill 用户手册](user-guide/skills.md) | 让浏览器提交任意绝对路径、跟随 symlink、扫描隐藏/凭据/二进制文件、列表阶段读取全文、打开文件即外发翻译，或重新猜测当前 Source 的 provider |
| 大 Trace 首屏、Source 生命周期、file sidecar、cursor 续读、跨页语义和 Client normalized store | `json-array-file-index.mjs`、`source-capture-reader.mjs`、`timeline-cursor-service.mjs`、`timeline-page-assembler.mjs`、`timeline-view-projector.mjs`、`active-source-controller.js`、`source-timeline-controller.js`、`TimelineEntityStore`（`timeline-entity-store.js`）、[Active Source 契约](active-source-controller-contract.md)、[Source Timeline 契约](source-timeline-controller-contract.md) | 修改原始 Trace、在 route 暴露 reader offset、每页重复完整 Turn/Agent 图，在应用层维护第二份 generation/cursor/Store，绕过 catalog version gate 覆盖 Source 清单，或重新下载整条 compact Trace |
| 单请求中的图片/base64 与大型工具结果按字段加载 | `src/contracts/lazy-payload.mjs`、`src/server/lazy-payload-service.mjs`、`request-detail-cache.js`、`client.js` 装配、[字段级懒加载契约](lazy-payload-contract.md) | Renderer 自行猜 base64/工具结果、把 ref 变成任意 JSON path 读取器、未点击即把内容或图片写入 DOM、允许 SVG/远程上传，或把当前实现描述为零 Server 水合 |
| Capture 到 Viewer request/Turn/Agent/stats DTO | `viewer-trace-projector.mjs`、`src/trace/*`、[投影器契约](viewer-trace-projector-contract.md) | 在 HTTP route、Source provider、详情或 cursor 路径分别拼 DTO |
| Viewer HTTP 安全和 API | `src/contracts/viewer-api.mjs`、`http.mjs`、`viewer-router.mjs`、[DTO 契约](viewer-api-dto-contract.md)、[Router 契约](viewer-router-contract.md)、`src/viewer/api-client.js` | 在 `server.mjs` 重新写 URL/method/intent 分支、分别解释 Source/request detail/Timeline envelope，或让 feature renderer 发 `fetch` |
| 中栏 Timeline、Turn/Request 两级导航、Turn 机制流程、请求卡、多 Agent 看板、上行详情 | `trace-timeline-*`、`turn-rail.js`、`request-rail.js`、`turn-story-*`、`request-card-model.js`、`request-card-renderer.js`、`agent-graph-*`、`upstream-detail-*`、[请求卡 View 契约](request-card-renderer-contract.md)；Request 导航是中栏横向 sticky 上下文条，从首次出现起就使用完整固定刻度轨道并复用 Turn Rail 的悬停涟漪，tooltip 只显示编号和截断的上行问题；滚动选择与 Raw request 分离；multi-Agent 看板位于发起请求之后并默认折叠，展开后 child tabs 只渲染一个完整分支时间线；完整参数、结果和统计进入右侧证据栏 | 在 `client.js` 重写请求分类/摘要/工具配对，在机制流程中按 provider 分支，让 renderer 读取全局 `state`/DOM，把 Raw/统计重新塞入中栏，或用 Timeline 滚动状态覆盖 Raw 详情上下文 |
| Raw、Protocol、Metadata、Messages、工具调用与翻译展示 | `raw-inspector-controller.js`、`raw-view-model.js`、`raw-*`、`protocol-exchange-view-*`、`metadata-view-model.js`、`metadata-renderer.js`、`message-*`、`tool-call-view-model.js`、`tool-call-renderer.js`、`translation-*`、[Protocol Exchange 契约](protocol-exchange-contract.md)、[Raw Inspector Controller 契约](raw-inspector-controller-contract.md)、[翻译视图契约](translation-view-renderer-contract.md)、[Raw 搜索浏览器契约](raw-search-browser-contract.md)；Protocol 只展示协议原顺序、工具阶段和 Raw 跳转；Metadata 原文保留上行捕获字段，整理视图明确区分厂商返回、上行请求字段、捕获事实、PMA 规范化和 PMA 计算，并按原生路径有界展示 OpenAI/Anthropic 的模型、推理、采样、输出、工具与执行参数；Tools schema 以一个工具一个整体展示，Assistant 可按当前下行工具名过滤上行参考；工具调用整理保留原生类型/名称/call id，并只把参数改为代码块或紧凑字段；Raw Response 保留厂商协议原始字段，统一摘要只服务整理视图 | `client.js` 新增长段领域 HTML，或绕过 Controller 直接提交异步 Raw 结果；Renderer 重新解析 provider Raw；Raw 搜索只检查截断预览而不检查完整值；把 Tools schema 误称为 Response 内容；把 PMA 计算伪装成协议字段；把大型 schema、prompt、用户 metadata 或加密内容复制进参数摘要；把统一 `text/thinking/tool_calls` 再拼回 Raw Response；为不同 Harness 复制工具调用页面 |
| System 提示词变化与大文本退化 | `system-diff-model.js`、`system-diff-renderer.js`、[System Diff 契约](system-diff-view-contract.md) | 在 `client.js` 重建无上限 LCS 矩阵，或把块摘要称作精确行 diff |
| 三栏折叠、宽度与拖动 | `pane-layout-model.js`、`pane-layout-controller.js`；状态在 `client-store.js` | 在 `client.js` 直接读写 CSS 变量或重复绑定 resizer |
| 外观主题与主题偏好 | `theme-controller.js`、`client-store.js` 的 appearance domain、`styles.css` 根语义 token、`ui-i18n.js` | 在 feature CSS 中添加按主题复制的选择器、写死仅亮色可用的背景，或让主题切换改变 Trace/翻译数据 |
| UI 状态与交互动作 | `client-store.js`、feature controller、`session-navigator-*`、`agent-composer-*`、`client.js` 装配层 | model/renderer 写全局状态 |
| 中英文 UI 文案、UI/翻译目标语言偏好 | `src/viewer/ui-i18n.js`、`translation-language-catalog.js`、`language-preferences-controller.js`、对应 contract smoke | 只改一种 UI 语言、在 feature 内另建词典，或绕过语言控制器直接写持久化偏好 |

## Viewer Feature 约定

新 Viewer 功能优先形成以下边界，而不是继续扩张 `client.js`：

- **Model**：纯数据到 View DTO；不得访问 DOM、网络或全局状态。
- **Renderer**：显式 DTO 到安全 HTML；普通文本必须转义，Markdown 使用受限 renderer。
- **Controller**：长期持有 DOM 节点、做一次事件委派，通过动作端口通知应用层。
- **Application assembly**：读取 store、调用 API/service、注册翻译动作并决定局部重绘范围。

不是每个功能都必须凑齐四个文件。只有存在独立责任、显式输入输出和可直接验证的契约时才拆分。

## 验证与文档

- 开发中先运行改动模块的直接 contract smoke。
- Level 1 低风险代码最多累计 3 个提交；达到阈值或出现跨模块不确定性时进入 Level 2，由 PR 三平台矩阵完成默认完整检查点。
- PR 的只读文档影响链由 `scripts/documentation-consistency-audit.mjs`、`scripts/documentation-impact-summary.mjs` 和 `.github/workflows/release-check.yml` 共同拥有：前者映射 base...head，摘要器校验精确 SHA，工作流只写 Job Summary；不得在这条链上增加隐式发布、PR 写权限或未经去重的外部任务创建。
- CLI、进程、路径、端口、安装、SQLite 和 provider 配置属于高平台风险，必须按 `docs/validation-strategy.md` 执行 Level 2；只有门禁自身变化、平台复现、无托管 CI 或未知影响时才额外运行本机完整 profile。
- 当前行为变化同步更新 `docs/architecture.md`；未来计划只写入 roadmap；复杂修复保留 evidence/retrospective。
- 新增 UI 文案必须同步更新 `ui-i18n.js` 的中英文 key，并运行 `npm run smoke:viewer-i18n-contract`；该门禁同时检查占位符和源码/HTML 的静态 key 引用。

查看可用 smoke：

```bash
npm run release:check:macos:list
npm run release:check:windows:list
npm run release:check:linux:list
```
