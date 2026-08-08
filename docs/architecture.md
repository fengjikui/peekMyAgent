# peekMyAgent 当前架构

更新时间：2026-07-27

本文描述当前代码真实运行方式。它是维护者和贡献者理解仓库的事实源，不是未来架构愿景；需要快速定位改动位置的 Coding Agent 先读[代码库地图](codebase-map.md)，演进计划见[重构路线图](refactoring-roadmap.md)。

## 产品边界

peekMyAgent 是一个本机优先的 Coding Agent Trace 观测工具。它通过代理或 Agent 自带的调试/遥测能力获取模型请求和回复，将其持久化为可检索的 Trace，并在浏览器中展示 system prompt、tools schema、messages、`tool_use`、`tool_result`、response、子 Agent 关系和原始 JSON。

默认安全边界是“用户信任的本机”：daemon 和 capture proxy 只绑定 loopback。浏览器跨站访问会被拒绝，但 intent header 只是误调用防护，不是对本机恶意进程的身份认证。

## 运行时全景

```mermaid
flowchart LR
    CLI["pma CLI"] --> D["Viewer daemon<br/>127.0.0.1:43110"]
    CLI --> A["Claude Code / Codex / OpenClaw"]
    CLI --> M["Version-matched Codex App Server"]
    CD["Codex Desktop"] -->|"tokenized loopback WebSocket"| R["App Server relay"]
    R --> M
    M -->|"selected thread HTTP Responses"| P
    A -->|"proxy capture"| P["Capture Proxy<br/>127.0.0.1:43111"]
    A -->|"OTel raw bodies"| O["OTel ingestor"]
    P --> S["SQLite store"]
    O --> S
    C["Selected Codex rollout"] -->|"read-only semantic events"| D
    D --> S
    B["Browser Viewer"] -->|"local HTTP API"| D
    D --> T["Translation provider or local Claude CLI"]
    D --> X["Sanitized Trace export/import"]
```

daemon、Viewer HTTP API 和静态资源服务由同一个 `startViewerServer()` 实例提供。共享 Capture Proxy 在配置了 capture port 时由该进程一并启动，但监听独立端口。

Viewer 的 Source 列表已经通过 `SourceRepository` 汇聚 live、SQLite、file/demo、import 和显式选择的 Codex rollout 等 provider。左侧导航先按观察对象隔离 Claude Code、Codex、OpenClaw 和导入 Trace，一次只渲染一类来源。`ViewerRouter` 按共享 API contract 处理 URL、method、intent、body 和响应，将解析后的输入交给 `server.mjs` 注入的显式 operations；SourceSummary、单请求详情以及完整/compact/cursor Timeline 响应均在 Server 序列化前和浏览器解析后执行同一版本化 DTO 契约。`WatchRuntimeService` 拥有 active watch registry、new/reuse/restore、pause/resume/stop、共享/独立代理和 Capture 回调，Server 只装配 shared proxy、Store、metadata 与 presenter 端口。rename、pin、archive、delete 和项目批量操作继续由 `SourceLifecycleService` 执行，该 service 只通过 runtime、SQLite、metadata 和 imports 端口产生副作用。模型下行 JSON/SSE、上行消息语义以及请求协议/provider/source 画像已由 Trace Domain 统一解释；`ViewerTraceProjector` 将这些领域契约统一投影为完整加载、单请求详情和 cursor 分页共用的 Viewer DTO。

## 源码地图

| 路径 | 职责 |
| --- | --- |
| `bin/peekmyagent.mjs` | CLI 命令路由、daemon 生命周期、Claude/OpenCode/CodeBuddy/OpenClaw wrapper、doctor、维护和卸载编排 |
| `src/core/capture-proxy.mjs` | HTTP 转发、请求/响应截获、Content-Encoding 捕获副本解码、wire/decoded 大小和请求边界 |
| `src/core/upstream-http-transport.mjs` | loopback/HTTPS 上游转发、代理环境与原始字节请求边界 |
| `src/core/otel-capture.mjs` | 扫描 Claude Code OTel raw-body dump、关联 request/response 并生成 capture |
| `src/core/otel-events.mjs` | 提取 OTel raw-body log events 和 trace/span 关联字段 |
| `src/core/provenance.mjs` | Capture 内容来源与关联置信度运行时契约 |
| `src/core/persistence-store.mjs` | SQLite 连接生命周期、migration 装配、写事务、维护操作与兼容 facade |
| `src/persistence/migrations/` | SQLite schema version、顺序 migration runner 和结构校验 |
| `src/persistence/repositories/sqlite-capture-read-repository.mjs` | persisted Capture 的分页/窗口查询、request tree 重建与 response blob 水合 |
| `src/core/normalize.mjs` | 归一化 capture 的基础结构，目前主要由 CLI/实验脚本使用 |
| `src/core/platform.mjs`、`src/core/app-paths.mjs`、`src/core/process-tools.mjs` | 跨平台路径、命令、进程和本机运行环境 |
| `src/core/redaction.mjs` | Trace 导出等路径使用的敏感内容脱敏 |
| `src/server/http.mjs` | Viewer method/intent/body/loopback 安全边界与统一 HTTP 响应 |
| `src/contracts/viewer-api.mjs` | 浏览器与 Server 共用的 Viewer API pathname/method、lookup/分页上限、`SourceSummary` 和 `TraceRequestDetail` 运行时契约 |
| `src/contracts/lazy-payload.mjs` | 浏览器与 Server 共用的字段级占位、payload response 校验和 Client 水合原语 |
| `src/server/viewer-router.mjs` | HTTP URL/query/body/intent/响应适配；通过显式 operations 调用业务能力 |
| `src/server/viewer-translation-adapter.mjs` | Viewer Source/Request 到翻译材料的适配、Harness 注入提取与 TranslationService 装配 |
| `src/server/agent-send-service.mjs` | 页面独立发送的输入限制、Claude/OpenClaw 命令、跨平台执行、临时配置清理与脱敏响应 |
| `src/server/otel-ingest-service.mjs` | OTel body-event 有界缓冲、incremental/final 配对策略、watch DTO 与 Store 幂等写入 |
| `src/server/watch-runtime-service.mjs` | Proxy watch active registry、新建/复用/恢复、暂停/停止、动态路由、Capture 回调与代理资源关闭 |
| `src/server/source-repository.mjs` | live、SQLite、file/demo、import source 的汇聚、校验与解析门面 |
| `src/server/*-source-provider.mjs`、`source-text.mjs` | live、file/demo、portable Trace、SQLite provider 与共享 Source 文本约束 |
| `src/server/source-metadata.mjs` | Source 稳定别名、title/pin/hidden 元数据、原子 sidecar 持久化与统一展示装饰 |
| `src/server/source-lifecycle-service.mjs` | 单 source/项目级 rename、pin、archive、delete 编排及 imported Trace 目录边界 |
| `src/server/source-capture-reader.mjs` | live/SQLite/file 的首屏、请求窗口与导出 captures 统一读取协议 |
| `src/server/json-array-file-index.mjs` | file/import JSON array 的私有 sidecar、指纹失效、byte-range 页面与请求窗口读取 |
| `src/server/trace-bundle-service.mjs` | Trace 导出脱敏压缩、导入验证、provenance 和私有落盘边界 |
| `src/server/timeline-view-projector.mjs` | 完整 Viewer Trace DTO 到首屏/时间线轻量 DTO 的纯投影、截断和遗漏元数据契约 |
| `src/server/timeline-cursor-service.mjs` | Source 绑定不透明 cursor、TTL/session 上限、分页 reader 生命周期和 live tail 续读 |
| `src/server/timeline-page-assembler.mjs` | 跨页 Context/Agent 状态、compact request、Turn patch 和 Agent entity delta 组装 |
| `src/server/lazy-payload-service.mjs` | 单请求图片/大型工具结果的占位投影、引用验证、大小/hash/图片尺寸元数据与按字段读取 |
| `src/server/viewer-trace-projector.mjs` | Capture 到 Viewer request/Turn/Agent/stats/workbench DTO 的无 I/O 单一投影边界 |
| `src/trace/content-parts.mjs` | 上行/下行共用的 content、thinking、tool use 与 tool result 最小协议原语 |
| `src/trace/tool-call-semantics.mjs` | 从已捕获工具名和参数中提取高置信嵌套工具派发与 Skill 指令读取证据；不改写原始调用 |
| `src/trace/evidence-profile.mjs` | request/response/semantic event 的来源、完整度、关联方式和限制条件统一证据画像 |
| `src/trace/capture-semantic-event.mjs` | 上下文、Agent 与 Harness 生命周期事件的版本化领域契约；事件不伪装成 HTTP 请求 |
| `src/trace/message-semantics.mjs` | 真实用户输入、命令、Harness 注入、工具结果与任务/子 Agent 回流语义 |
| `src/trace/request-profile.mjs` | System 提取、协议/provider 能力画像以及 main/subagent/parent-spawn/metadata/background 来源提示 |
| `src/trace/request-attribution.mjs` | 跨 Harness 的 actor/relation/operation/evidence 归因结构与低敏证据规范化 |
| `src/trace/request-composition.mjs` | System、Tools、参数、历史消息、工具交互与回复规模的字符近似诊断 |
| `src/trace/protocol-exchange.mjs` | OpenAI Responses/Chat、Anthropic Messages、Google GenerateContent 上下行条目和工具生命周期的协议优先投影；完整/compact DTO 边界见[Protocol Exchange 契约](protocol-exchange-contract.md) |
| `src/trace/model-response-normalizer.mjs` | Anthropic/OpenAI-compatible JSON/SSE 流事件、usage、stop reason 与完整回复 DTO 归一化 |
| `src/trace/message-equivalence.mjs`、`context-delta.mjs`、`turn-timeline.mjs`、`subagent-graph.mjs` | 消息等价、context chain、历史复用、Turn 编组与多 Agent 血缘图协议 |
| `src/translation/blocks.mjs`、`hash.mjs`、`materials.mjs` | 跨 Server/Client/脚本共享的翻译块规范化、key、marker、schema 遍历、材料去重与限额 |
| `src/translation/service.mjs` | 翻译材料/manifest 私有落盘、缓存 alias 查找、并发/force 参数与翻译脚本编排 |
| `src/adapters/claude-otel.mjs` | Claude Code OTel 数据归一化 |
| `src/adapters/codex-desktop-discovery.mjs`、`codex-rollout-normalizer.mjs` | Codex 会话元数据发现、显式单会话选择和 rollout 语义归一化 |
| `src/adapters/codex-desktop-installation.mjs`、`codex-desktop-managed-session.mjs`、`codex-app-server-relay.mjs` | Codex Desktop 版本/能力检测、受管 App Server、双 capability loopback relay、优雅重启与恢复边界 |
| `src/adapters/codex-exact-proxy.mjs` | Codex first-party 路由白名单、zstd 安全解码副本和精确捕获适配 |
| `src/adapters/opencode-config.mjs`、`codebuddy-config.mjs`、`codebuddy-model-config-hook.cjs` | OpenCode effective provider/runtime override；CodeBuddy 子进程模型映射，以及不接触凭据的 `models.json` 内存 URL 覆写 |
| `src/adapters/openclaw-config.mjs`、`openclaw-normalize.mjs` | OpenClaw profile 配置和协议归一化 |
| `src/adapters/trae-cn-integration.mjs` | Trae CN 配置发现、启停、漂移检查和稳定路由 |
| `src/viewer/server.mjs` | Viewer daemon composition root、shared proxy/Store/Service/Router 装配与公开 DTO presenter |
| `src/viewer/client.js` | 浏览器应用装配、共享状态、数据加载和尚未迁出的 feature renderer |
| `src/viewer/api-client.js` | 浏览器 `/api/*` URL、method、intent header、body、错误协议与共享响应 DTO 断言门面 |
| `src/viewer/client-store.js` | source/Turn/request、Raw、语言、外观主题、布局和 latest-only 的最小可订阅状态边界 |
| `src/viewer/pane-layout-model.js` | 三栏宽度上下限、可用空间和内容占比的纯几何模型 |
| `src/viewer/pane-layout-controller.js` | 三栏折叠、宽度偏好、键盘/指针拖动和窗口变化的长期 DOM Controller |
| `src/viewer/theme-controller.js` | `system/light/dark/studio` 外观偏好的水合、持久化、根节点应用和双语选择器 |
| `src/viewer/ui-i18n.js` | Viewer 中英文 UI 资源、默认语言、fallback 与占位符插值纯函数 |
| `src/viewer/evidence-view-model.js` | Source/request/response 证据完整度到侧栏、时间线与 Raw 文案的共享纯 View Model |
| `src/viewer/trace-timeline-model.js` | Trace 查询分类、命中 Turn、结果上限、latest-only 与中栏窗口的纯 View Model |
| `src/viewer/trace-timeline-renderer.js` | Trace 查询栏、空状态、窗口边界和 Turn 容器编排的依赖注入 HTML renderer |
| `src/viewer/trace-timeline-controller.js` | Timeline 查询输入法生命周期、单次事件委派、活动态同步与应用动作端口 |
| `src/viewer/turn-story-model.js` | Turn 内用户请求、工具/Skill、子 Agent 生命周期、结果回传、最终回答和 Harness 生命周期的共享机制流程 View Model |
| `src/viewer/turn-story-renderer.js` | 可点击回到请求证据的紧凑机制流程 HTML renderer |
| `src/viewer/request-card-model.js` | 请求身份、上行类别/摘要、跨请求工具事件配对与来源 request 证据、Assistant 正文/思考折叠的纯 View Model |
| `src/viewer/request-card-renderer.js` | 用户气泡、Assistant 回复、工具调用/回传摘要和证据详情入口的纯 HTML renderer |
| `src/viewer/agent-graph-model.js` | Turn 内子 Agent 分支、真实昵称、稳定身份颜色/glyph、选中分支与关联证据 View Model |
| `src/viewer/agent-graph-renderer.js` | 多 Agent 摘要、child tabs、单一选中分支 timeline 容器和关联证据的纯 HTML renderer |
| `src/viewer/upstream-detail-model.js` | System、Tools、历史消息、当前新增消息/子 Agent 回流与厂商 token 口径的上行详情 View Model |
| `src/viewer/upstream-detail-renderer.js` | 上行详情折叠区的纯 HTML renderer；普通文本转义，子 Agent 结果使用受限 Markdown |
| `src/viewer/agent-composer-model.js` | 底部 Agent 发送的 source 能力、目标、警示、发送结果与表单状态 View Model |
| `src/viewer/agent-composer-renderer.js` | Agent Composer 的纯 HTML renderer |
| `src/viewer/agent-composer-controller.js` | 按 source 隔离草稿/发送状态，长期管理 Enter/IME 和 detached resume 发送生命周期 |
| `src/viewer/session-navigator-model.js` | 左栏 Source 的 Agent/项目分组、跨平台项目名、活动态、可用性和菜单 View DTO |
| `src/viewer/session-navigator-renderer.js` | Session Navigator 项目组、会话项和动作菜单的纯 HTML renderer |
| `src/viewer/session-navigator-controller.js` | 长期管理根事件委派、菜单互斥、外部关闭和项目折叠持久化 |
| `src/viewer/raw-view-model.js` | Raw Inspector 上行、下行、Harness、Metadata 的纯 section 数据与方向约束 |
| `src/viewer/metadata-view-model.js` | 请求身份、传输事实、OpenAI/Anthropic 短生成参数、厂商 usage、上行构成和捕获证据的纯 Metadata DTO |
| `src/viewer/metadata-renderer.js` | Metadata 原文/整理切换及分来源统计的纯 HTML renderer |
| `src/viewer/raw-search-model.js` | Raw 搜索条目构建、过滤、摘要命中分段与导航索引的纯模型 |
| `src/viewer/raw-search-controller.js` | Raw 搜索输入法生命周期、延迟重绘、当前命中、高亮和滚动控制器 |
| `src/viewer/raw-inspector-controller.js` | Raw 请求选择、详情懒加载、竞态失效、面板状态与重绘生命周期控制器 |
| `src/viewer/raw-inspector-renderer.js` | Raw 请求/响应导航、搜索控件与结果、详情状态和来源提示的纯 HTML renderer |
| `src/viewer/protocol-exchange-view-model.js`、`protocol-exchange-renderer.js` | 完整 `protocol_exchange` 到可跳回 Raw 证据的协议上下行视图；不读取全局状态、不重新解释 provider Raw |
| `src/viewer/system-diff-model.js` | System 文本的精确行级 diff 门限、块级退化策略与有界 View DTO |
| `src/viewer/system-diff-renderer.js` | System diff 行/块摘要的双语、安全 HTML renderer |
| `src/viewer/message-view-model.js` | History、Message、Response 三类会话信息的切分，role/type 协议推断、同次模型回复分组、请求链编号映射、工具调用/结果投影和长文本截断 DTO |
| `src/viewer/messages-renderer.js` | History、Message、Response 共用的原文/整理切换、时间线编号、安全 Markdown、推理与工具交换语义化 renderer |
| `src/viewer/tool-call-view-model.js`、`tool-call-renderer.js` | Anthropic/OpenAI 原生工具调用形状到紧凑参数 DTO、命令代码块和安全 HTML 的整理视图 |
| `src/viewer/active-source-controller.js` | Source 清单、首屏/后台分页、live polling、翻译等待和迟到 UI 提交拒绝的应用编排 |
| `src/viewer/translation-language-catalog.js` | UI/翻译目标语言目录、alias 解析、系统语言推荐与无效值回退纯契约 |
| `src/viewer/language-preferences-controller.js` | 语言偏好水合/持久化、选择器绑定、静态 i18n 与目标语言切换副作用编排 |
| `src/viewer/translation-cache-controller.js` | Source/目标语言翻译缓存、lookup、自动刷新去重与旧异步结果失效 |
| `src/viewer/translation-action-controller.js` | 翻译生成、块/整段/完整工具复制、完整工具重译、动作注册与 Source/语言切换后的副作用失效 |
| `src/viewer/translation-action-model.js` | 翻译块/Tools 整段剪贴板结构和生成结果文案的纯模型 |
| `src/viewer/translation-generation-operation.js` | 翻译生成的详情准备、provider、cache reload 三阶段异步编排与逐阶段失效校验 |
| `src/viewer/translation-view-model.js` | 翻译材料分组、结构化搜索排序、缓存命中统计与展示 DTO |
| `src/viewer/translation-renderer.js` | 翻译工具栏、System/Harness 块、单工具一体化 schema 与本次调用筛选的依赖注入 HTML renderer |
| `src/translation/request-materials.mjs` | Node/浏览器共享的 System、Tools schema 与 Harness 翻译材料投影、去重和 Harness 语义提取 |
| `src/translation/materials.mjs` | 服务端翻译材料 hash、occurrence、metadata 清洗和大小限制 Collector |
| `src/viewer/translation-materials.js` | 将共享翻译材料投影与 content text 原语接入浏览器模块图的薄适配层 |
| `src/viewer/request-detail-cache.js` | compact request 的完整详情按需加载、并发去重、错误和 source 生命周期缓存 |
| `src/viewer/source-timeline-controller.js` | Source generation、渐进首屏/cursor/live refresh、normalized Store 提交与旧异步结果失效控制器 |
| `src/viewer/timeline-entity-store.js` | `TimelineEntityStore`：cursor 页面中的 request/Turn/Agent normalized map、缓存快照、详情覆盖与原子 annotation patch |
| `src/viewer/turn-rail.js` | Turn Rail 可见窗口、悬停层级、跳转和滚动激活控制器 |
| `src/viewer/request-rail.js` | 长 Turn 的 Request Rail 显示门限、窗口、跳转和滚动激活控制器 |
| `src/server/viewer-static-assets.mjs` | Viewer 浏览器资源白名单、文件解析与 content type manifest |
| `src/viewer/markdown.js` | 受限、安全的 Markdown 渲染 |
| `src/viewer/styles.css` | 三栏应用和所有 Viewer 组件样式 |
| `integrations/` | Claude Code slash command 和 OpenClaw plugin 集成 |
| `scripts/` | 安装、卸载、确定性 smoke、真实集成实验、翻译与发布门禁 |

## Harness 权限模式边界

PMA 不定义一套跨 Harness 的虚拟权限，也不会因为开始捕获而提升自身或 Agent 的权限。`pma codex`、`pma claude`、`pma opencode` 和 `pma codebuddy` 将原生 Harness 参数交给对应子进程；完全权限、自动审批和显式 deny 的最终语义仍由该 Harness 的当前版本决定。OpenClaw 的完整工具 profile 与 host exec policy 写入 PMA 明确命名的 `peekmyagent` 隔离 profile，不改写默认 profile。Codex Desktop 的权限由 Desktop UI 管理，CLI 的 bypass 参数不会跨到 Desktop。

快速和高级 CLI help 都必须同时给出各 Harness 的原生命令、不能被 bypass 覆盖的策略边界，以及仅在受信任外部隔离环境中使用的风险提示。该 help 由 `scripts/cli-smoke.mjs` 固定为发布契约。

## 通用 Harness 协议桥

`pma observe --name <label> --base-url-env <env> -- <command...>` 是不依赖 Harness 身份的精确协议入口。CLI 在启动前读取指定环境变量或显式 `--target-base-url`，调用 `WatchRuntimeService` 新建 `kind=protocol_proxy_exact` 的独立 watch，再只在 child env 中把该变量替换为 watch proxy URL。其他环境变量、认证 header、stdio、信号和退出码沿用共享 wrapper；正常退出、非零退出和 spawn error 都通过 `runChildWithWatchCleanup()` 停止 watch 并保留 Trace。该入口不写用户配置、不复用历史 watch，也不打印 child argv。

目标 URL 必须是无 userinfo、query 和 fragment 的 HTTP(S) URL。Capture Proxy 的 path-prefix 保留逻辑负责把 OpenAI 常见的 `/v1` target 与 child 发出的 `/responses` 组合为 `/v1/responses`；认证 header 照常转发，但持久化副本继续脱敏。Viewer、Trace Domain 和 response normalizer 只根据 wire path/body 识别 OpenAI Responses/Chat 或 Anthropic Messages，不根据 `--name` 改写协议事实。

通用桥只证明“这个子进程的模型 HTTP 交换被精确捕获”，不证明 Harness 的权限、命令、Skill、压缩、会话恢复或子 Agent 语义。只有真实 fixture 提供稳定证据时，这些信息才通过 `src/adapters/` 与共享 Trace contract 扩展。`scripts/observe-wrapper-smoke.mjs` 使用 loopback 假上游同时锁定两种优先协议、child-only env、认证透传/持久化脱敏、响应投影、隐私输出和失败清理。

## Claude Code 捕获路径

### Proxy 模式

当 CLI 能找到 Claude Code 的可配置上游 base URL 时，`pma claude`：

1. 调用 `/api/watch/start` 创建或复用 watch。
2. 将子进程的 `ANTHROPIC_BASE_URL` 指向该 watch 的稳定代理地址。
3. Capture Proxy 转发原始 HTTP 请求与响应 wire 字节，并在请求开始和响应完成时分别写入 SQLite；响应捕获副本会在有界范围内按 `Content-Encoding` 解码后再生成 `body_text/body_json`。
4. Claude Code 仍直接运行在用户终端，stdin/stdout 由子进程继承。

该路径最接近网络层原始证据，但仍可能受 provider 协议差异影响。

Proxy watch 的新建、自动/显式复用、daemon 冷恢复、pause/resume/stop 和 Capture 回调统一由 `WatchRuntimeService` 管理。共享代理只负责 HTTP 转发和 request counter；运行时 service 在恢复前注入历史 captures，并通过 lossless Store watch 记录保持身份与状态。详细边界见 [Watch Runtime Service 契约](watch-runtime-service-contract.md)。

### OTel 模式

Claude Code 的订阅/OAuth 请求可能拒绝经过改写代理。此时 CLI：

1. 为 Claude Code 注入 OTel raw-body dump 环境变量，不修改上游 URL。
2. 周期性读取临时 dump 目录。
3. 通过 `/api/capture/otel` 将新增请求和回复写入同一 SQLite store。
4. Agent 退出后完成最后一次 ingest，并删除临时目录。

OTel 的 body 来源是 Agent 官方遥测输出。wrapper 同时启用增强 OTel tracing，并把 raw-body log events 发送到 daemon 的固定 loopback 入口；watch 归属通过 `x-peekmyagent-watch-id` header 传递，不依赖 OTLP exporter 对 endpoint 查询参数的兼容性。`api_request_body` 与 `api_response_body` 若携带相同的 `traceId + spanId`，会以该关联键精确配对；同一 span 内存在多个 request attempt 时，成功 response 归属事件序号最靠后的 attempt，并标为 `high`，较早 attempt 保持无 response。旧 Claude Code、事件丢失或 exporter 不可用时，仅在进程退出的最终 ingest 中按文件写入顺序兼容回退，并明确标为 `heuristic`。

上述有状态流程由 `OtelIngestService` 管理：事件解析与文件配对仍属于 `core/otel-*` 纯协议层，Service 只维护有界 watch 事件缓冲、选择 incremental/final 策略、生成 watch DTO 并幂等写 Store。Router 继续承担 loopback、intent、Content-Type、body 与 watch header 校验。详细边界见 [OTel Ingest Service 契约](otel-ingest-service-contract.md)。

Capture 内的 `provenance` v1 将两个概念分开，完整字段与来源矩阵见 [Capture Provenance 契约](provenance-contract.md)：

- request/response artifact 的 `fidelity` 表示 JSON 正文是否来自 Agent 原始遥测文件；
- `association.confidence` 表示 request 与 response 的配对证据强度。

因此，OTel request body 可以是 `exact`，但其 response 关联仍可能是 `heuristic`。不能再用一个笼统的 `capture_confidence` 同时表达这两件事。Proxy 在请求开始时记录 request `exact`/response `missing`，响应结束后以同一 capture 生命周期更新为精确关联；响应正文若被大小上限截断、编码未知或解码失败，则 fidelity 为 `partial`。Proxy 保持下游响应 wire 字节不变，`raw_body_length` / `captured_body_length` 记录压缩前未解码的 wire 字节，`decoded_body_length` 记录捕获副本成功解码后的字节；response blob 和 `body_json` 是可读的 decoded 表示，provenance 使用 `http_response_decoded_body`，不得称为逐字 raw wire body。

当 `-c/--continue` 或 `-r/--resume` 选择复用已有监听时，OTel wrapper 会继续使用同一 `watch_id`；新一轮 dump 的 request index 从该 watch 当前最大值继续递增，从而与 proxy capture 保持一致的会话归属语义。

## OpenCode 捕获路径

`pma opencode [OpenCode args...]` 创建 `opencode_proxy_exact` watch，读取 OpenCode effective config 中当前 model/provider/baseURL，只在随后启动的 OpenCode 子进程内通过 `OPENCODE_CONFIG_CONTENT` 覆盖 provider `baseURL`。用户的配置文件、driver、模型目录、认证和其他 provider options 均保持不变；真实 OpenCode 参数原样透传，退出后 watch 停止并保留 Trace。`-s/--session` 直接提供原生 session id；`-c/--continue` 会通过 OpenCode 的 `session list --format json` 只读解析当前工作区最近 session，再按 Agent、mode、workspace 和 conversation id 查找既有 watch。交互式终端默认询问是否继续写入，`--watch reuse` 可显式复用；`--fork` 因原生 session identity 会变化而始终新建 watch。

当前已经由真实 OpenCode `1.18.4`、隔离 loopback upstream 和真实 provider 证明 `@ai-sdk/openai-compatible` driver 使用 OpenAI Chat Completions streaming，并在 title-generation、主 Agent 和 child Agent 请求上携带 `x-session-id`。Capture Proxy 先计算 request header/route/fallback 合并后的 effective Agent，再仅在它明确为 OpenCode 时把该 header 作为 conversation id；因此第一轮尚无 `--session` 参数也能在请求到达时精确归属，其他 Harness 的同名 header 不会被泛化解释。title-generation 请求由结构指纹和 Agent provenance 共同标为 Harness metadata，不进入用户对话主线。

OpenCode 发送累计 message history，但 leading system 可能因 Skill 搜索路径或运行时能力顺序发生微小变化。共享 Context Delta 因而把 leading system/developer 当作固定上下文槽位按 role 对齐，同时继续通过 fingerprint 报告 System changed；进入真实对话区后仍逐消息严格比较。这样不会丢失固定上下文变化，也不会把旧 assistant/tool history 重复标为本轮新增。

OpenCode 的自定义 command 在 wire 上可能只表现为普通 user message。`pma opencode ... --command <name>` 因而会在子进程 provider 配置中增加一次性的 `x-peek-opencode-command` 本地证据头；Capture Proxy 保存该证据，并在转发上游前剥离所有 `x-peek-*` header。Harness 整理与翻译据此把 command 展开后的 prompt 额外投影为命令注入，但原 message 继续保留在 History/Message。普通用户文本即使以 `/` 开头也不会触发该分类；没有原生命令参数、生命周期事件或已验证精确模板时仍保持普通 Message/unknown。

真实场景已经验证 `read`、`skill` 和 `task` tool loop 可以直接复用共享 tool/response/subagent 语义；OpenCode 专用逻辑不进入 Viewer renderer。TUI `/compact` 对应的 server summarize 会发出独立模型请求，随后持久化 compaction boundary 与 `summary: true` assistant message；当前版本的精确 anchored-summary 模板额外投影到 Harness，原 message 仍留在 History/Message。`opencode run --command compact` 只是 generic command，不等价于 summarize。其他 provider driver、任意 TUI slash 和复杂多 child lifecycle 未经验证时保持 Raw/unknown，不从 OpenAI-compatible 单一实例外推。

## CodeBuddy Code 捕获路径

`pma codebuddy [CodeBuddy args...]` 创建 `codebuddy_proxy_exact` watch。默认读取 OpenCode effective config 中非敏感的 model/provider/base URL，并只在当前 CodeBuddy 子进程中设置 `CODEBUDDY_BASE_URL` 以及 main/lite/reasoning/subagent 四个模型环境变量。用户既可以使用环境认证，也可以把 provider URL 与凭据放在 CodeBuddy 原生用户级或项目级 `models.json` 中。

CodeBuddy 2.131.0 对自定义 model 的完整 `url` 赋予高于 `CODEBUDDY_BASE_URL` 的优先级。为避免请求绕过 Capture Proxy，adapter 通过当前 CodeBuddy Node 子进程的静态 preload hook 拦截精确的两个 `models.json` 读取路径，只在返回的内存 JSON 中改写选中 model 的 URL；原文件、`apiKey`、其他模型字段和其他进程均不改变。PMA 不把文件凭据导出到父进程或持久化，不读取 OpenCode 认证文件，也不把密钥从一个 Harness 搬运到另一个 Harness。`CODEBUDDY_AUTH_TOKEN`、`apiKeyHelper`、文件 `apiKey` 与 `CODEBUDDY_API_KEY` 的优先级仍由 CodeBuddy 决定。

CodeBuddy 2.131.0 的真实安装包与隔离假上游证明该路径使用 streaming OpenAI Chat Completions，并以 `x-conversation-id` 传递原生 session identity；Read 工具循环、同步 Explore 子 Agent 和原生 resume 多轮均保持标准 Chat history。该 identity 只在 effective Agent 明确为 CodeBuddy 时参与 watch 归属，原 header 在持久化前脱敏。主请求通常带 `x-codebuddy-request`，真实子 Agent 请求可能不带该标记；因此受限语义提取由 effective CodeBuddy attribution 兜底限定。`subagent:<name>` / `custom_agent:<name>` 只保存类别，原始 `x-agent-purpose` 整项脱敏，request/conversation/message id 只保留存在性或脱敏占位符。

CodeBuddy purpose 是观测到的 Header hint，不是脱离正文即可成立的归属事实。2.131.0 的异步 prompt suggestion 会暂时修改共享 session purpose，普通请求可能在竞态窗口内携带 `prompt_suggestion`。归属层因此使用 Header 与 body semantic shape 交叉验证：`<user_query>`、tool/result 和子 Agent 上下文等正文证据冲突时优先保留实际主/子 Agent 流程；真正 suggestion/title 才进入 Harness metadata；仅 Header 支持的后台推断标为 medium confidence。历史中的 reminder 也不会覆盖其后已经发生的 tool continuation。

CodeBuddy 把当前用户内容包在顶层 `<user_query>` 中，并可能附加通用 `<system-reminder>`。共享 message semantics 只在精确匹配这两个已验证边界时剥离包装，原始 request 仍完整保留在 Raw。协议、response normalizer、Protocol Exchange、Metadata、工具循环和子 Agent 图继续走共享层，不增加 CodeBuddy 专用 renderer。未知 purpose 和其他 provider driver 保持 Harness/unknown；详细证据与限制见 [CodeBuddy Code 适配计划](codebuddy-code-adaptation-plan.md)。

## Codex 捕获路径

### Proxy-first 受管精确捕获

`pma codex [Codex args...]` 创建独立 `codex_proxy_exact` watch，并只为随后启动的 Codex CLI 子进程注入一次性 HTTP-only Responses provider。Codex 原生命令直接透传，因此恢复会话使用 `pma codex resume --last` 或 `resume <thread-id>`，配置覆盖仍使用原生 `-c key=value`。旧的 `pma codex capture -- ...` 作为兼容别名使用同一实现。该默认路径观察当前进程真实的网络交换，不依赖 Codex 是否继续保存完整 rollout，也不依赖 rollout 后续采用明文、压缩、裁剪或其他持久化格式。

适配器只允许经过真实转发实验验证的 first-party Codex 路由，将原始 zstd 请求字节不变地转发到 `chatgpt.com`，同时对有界解压副本做 Capture；认证、账号以及 session/thread/turn/window 关联 header 只在内存中转发，持久化前保留字段名并统一替换为脱敏占位符。模型目录请求不进入 Trace，未知路由和不支持的编码直接拒绝。子进程退出后 watch 停止但保留 Trace，用户配置文件不被修改。代理失败会显式返回错误，不静默降级为语义证据。

### 托管 Desktop 精确捕获

`pma codex desktop` 在受支持的 macOS Codex Desktop build 上默认建立 `codex_proxy_exact` watch。adapter 先检查应用 bundle、内嵌 Codex 版本以及 Desktop 是否包含启动时 `CODEX_APP_SERVER_WS_URL` 能力；若 Desktop 已运行，交互式命令必须先说明活跃任务会停止并获得用户同意。若当前 `pma` 本身位于该 Desktop 的进程祖先链下，命令会拒绝重启，防止控制器杀死自身。

同意后，PMA 先启动 Desktop bundle 内嵌、版本匹配的 `codex app-server`。它沿用当前 `CODEX_HOME` 和登录态，但启动参数中不注册 PMA provider，也不改写用户配置。app-server 只监听随机 `127.0.0.1` 端口并要求 capability token；token 写入权限为 `0600` 的临时文件。Desktop 只拿到另一条随机 relay URL capability，relay 验证外层路径、移除客户端自带的 Authorization，再只在内存中注入后端 Bearer token。

启用精确捕获时，relay 使用有界 WebSocket/JSON-RPC middleware，只允许在 `thread/start`、冷态 `thread/resume` 和 `thread/fork` 上为一条目标链路同时注入 `modelProvider` 与 thread-local `config.model_providers.peekmyagent_http` 定义。默认命令选择当前工作区随后创建的第一条新 thread；历史命令显式附加 `--capture exact` 时选择指定 thread。其他 method 与其他 thread 逐字转发，默认 provider 不变。控制连接正文不持久化、不记录日志；模型请求通过现有 HTTP-only Capture Proxy 进入普通 exact CaptureRecord。已加载且仍被订阅的 thread 不能热切换 provider，必须在新 App Server 中冷恢复后才会进入捕获链路。

基础设施就绪后才请求现有 Desktop 优雅退出；不会 force-kill。PMA 直接启动原生 Desktop executable，并仅在该进程环境中设置 relay URL。Desktop 退出后 relay、app-server、token 文件和 active watch 被清理，Trace 保留。若启动或 app-server 运行失败，PMA 先清除捕获基础设施，再尝试无 override 地正常重开 Desktop；旧实例拒绝退出时不会再启动第二个实例。当前产品化支持集中在 macOS adapter，其他平台或不支持该 override 的 build 在 `auto` 模式下明确说明原因并退回 rollout；显式 `--capture exact` 则失败而不伪装证据等级。完整生命周期与威胁边界见[托管 Codex Desktop 精确捕获](codex-desktop-managed-exact-capture.md)。

### Desktop 单会话 rollout 观察

`pma codex desktop --capture rollout` 以当前 `cwd` 为项目，建立带稳定 Source ID 的 `codex_rollout_pending` 观察对象，记录同工作区已有 thread id 基线，再打开 dashboard 和 Desktop 工作区。Viewer 发现第一条基线外可读 thread 后把原 Source 原地绑定为 `codex_rollout_local`；Source ID、URL 和当前选择不跳变。

绑定后 Viewer 增量读取 rollout JSONL；正文继续留在 `CODEX_HOME`，选择文件只保存观察模式、工作区、基线/绑定 thread id 与 provenance，不复制进 peekMyAgent SQLite。`pma codex desktop -c`、`--select`、`--resume` 和 `--list` 都是已有会话的只读 rollout 入口，并隐式选择该模式。rollout reader 是版本化可选 adapter：若上游停止保留相应事件或改变格式，PMA 明确报告该观察入口不可用，不能把语义重建冒充 wire request。

OpenAI Responses 的 `instructions`、`tools`/`additional_tools` 和 `input` 已映射到共享请求语义；Responses JSON/SSE 的 reasoning、message、function/custom/program tool call、MCP list/approval、compaction/reference、usage、status 和终止响应由共享协议层解析。`src/shared/request-payload.mjs` 是工具目录的单一递归解析边界：顶层 tools 是 `declared`，有序 input 中的 `additional_tools` 是 `added`，`tool_search_output` 与 `mcp_list_tools` 是 `loaded`；`type=namespace` 只保留容器身份、描述和路径，不计为可调用工具，任意深度叶子都生成限定名与精确 Raw JSONPath。`protocol-exchange.mjs`、Viewer 请求摘要、Tools 翻译材料和动态工具发现整理视图共同消费该目录，而原文 Raw 仍保留厂商容器树。Request Tree 同样保留容器节点并把每个叶子 schema 独立成 blob。官方协议规定 `additional_tools` 以 `role=developer` 出现在 input 中，工具只在该位置之后生效；因此它不能被渲染为空 Developer message。Anthropic Messages 同一层识别 client/server tool、tool search/reference、mid-conversation system、resource 和 SSE citation delta。所有已识别协议条目保留 `schema_known` 与机制类别，未知官方类型进入显式漂移计数；协议事实不根据 Agent 名称改写。覆盖规模、取舍与完整边界见 [Schema 覆盖与用户信息模型](protocol-schema-coverage.md)和 [Protocol Exchange 契约](protocol-exchange-contract.md)。

精确代理会把 `/responses/compact` 识别为 Harness 上下文压缩交换、把 `/alpha/search` 识别为 Codex 内置搜索交换，二者都保留完整 request/response Raw，但不会伪装成新的用户 Turn 或普通 Assistant 回复。下行 normalizer 同时维护两层数据：协议原生的完整响应供 Raw Inspector 使用，统一的 `text`、`thinking`、`tool_calls` 摘要供时间线和整理视图使用；统一摘要不得再写回 Raw 响应形成第二份字段。Anthropic 的 Raw 保留 `tool_use`，OpenAI Responses 的 Raw 保留 `function_call`、`custom_tool_call`、`tool_search_call` 等原始类型。`x-openai-subagent` 以及父 thread 标识都会在持久化前脱敏；redaction 记录保留的字段存在性证据可把独立模型请求标记为 Codex 子 Agent，而私有 marker/thread id 本身不会持久化。Codex rollout 的语义重建同样只保留规范 `input`，需要 role 语义的共享模块再统一投影 message，不在 Raw body 中复制第二份 `messages`。存储层将 instructions、单工具 schema、单条 input/message 和工具结果分别写入内容寻址 blob，同一会话后续请求复用相同 hash。

部分 Harness 会通过一个外层工具执行内部工具路由，例如 Codex rollout 中的 `exec` 参数包含 `tools.web__run(...)` 或 `tools.exec_command(...)`，Skill 加载也可能表现为读取 `skills/<name>/SKILL.md`。`tool-call-semantics.mjs` 只依据捕获到的工具名与参数添加 `semantic` 观察证据，同时完整保留原始工具名和参数。默认 Timeline 必须区分“模型选择的外层工具”和“参数中观测到的内部派发”，例如显示“模型调用 `exec`（内部派发 `web__run`）”，不能把两者压成一个未经解释的工具名；该标注不证明未出现在 Trace 中的服务器端调用，也不能替代 Raw 证据。

Codex 会把部分 Harness 信息包在 XML-like 标签中，但原始 role 仍可能是普通 message。共享消息语义层只识别经过验证的白名单标签：运行环境与界面状态、Skills/Apps/Plugins 能力注入、协作/权限与多 Agent 启动策略、内部目标、Turn 生命周期和子 Agent 通知。提取器使用白名单平衡标签扫描，而不是非贪婪正则；因此正文中用于解释机制的同名标签示例不会截断外层注入块。无标签 developer 正文只在命中真实 rollout 验证过的强指纹时识别为 Memory 注入或多 Agent 编排，否则保留通用类型。Harness 整理视图按 `runtime`、`capability`、`policy`、`memory`、`orchestration`、`internal`、`lifecycle`、`subagent` 分类并接入现有分块翻译缓存。

右侧会话信息明确拆成三个范围：`History` 是当前上行请求携带的历史对话，只保留真实对话、模型回复、推理、工具调用和工具结果，不重复 System、Harness 注入与 Tools schema；`Message` 是相对上一条上下文请求新增的上行 message；`Response` 是当前请求对应的真实下行回复。三者共用同一语义 renderer，并各自支持左侧“原文”、右侧“整理”切换；该切换与分类标签、当前区块搜索共同固定在 Raw Inspector 顶部。整理层按 Responses API 条目类型补全缺失 role：`reasoning`、`function_call` 归为 assistant，`function_call_output` 归为 tool；沿同一上下文的 `previous_request_index` 链对齐主时间线编号，把一次模型回复中的 reasoning、Markdown 文本和多个调用合并显示，并把对应工具结果映射到下一次上行请求。Response 优先使用持久化的完整归一化响应内容，以保留文本与工具调用顺序；摘要字段只作为旧数据兜底。完整请求标签仍是逐字上行证据的最终入口，三个范围的“原文”只表示该范围内未经 Markdown 重排的源条目。未知标签不做泛化 XML 猜测，避免把真实用户文本误判为 Harness 注入。

主时间线按真实交换方向交错组织，而不是把每张请求卡都解释为用户输入：一次 capture 先展示该请求相对上一上下文真正新增的上行事件，再展示该请求对应的模型下行；上行事件可以是用户消息、工具结果或 Harness 通知，下行可以是文本、推理或工具调用。中栏是可扫读的对话与执行摘要：用户输入以右侧气泡表达，Assistant 正文、淡化的可折叠思考、工具名称和工具回传占满内容宽度；工具参数、完整结果、原始响应和 token/finish 统计只通过详情入口进入右侧证据栏。已经在上一模型回复中展示过的工具调用即使随后出现在下一请求的历史 `input` 中，也不会再次冒充新增上行；与之对应的工具输出只在下一次上行显示，并按 `call_id` 回看此前请求恢复工具名。匹配到历史调用时，结果行显示 `来源 #N`，点击打开来源 request 的 Response/tool calls；右栏显式返回动作恢复结果 request 的 `tool_results`。未匹配 id 不生成来源关系。Responses API 的动态 `*_call` 类型和 `tool_search_output` 使用共享协议语义参与这一差分。多 Agent 看板继续作为子 Agent 关系的聚合视图，不替代主时间线的方向证据。

Codex 精确代理把已识别子请求的 `client_metadata.thread_id` 投影为共享 `agent_instance_id`，用 `spawn_agent` 成功回执中的 `agent_id` 关联父级启动，再以 `wait_agent` 终态输出或 `subagent_notification` 关联结果回流。若这些调用经 `exec` 的 nested tool runtime 派发，Trace Domain 只在调用 semantic 明确包含 `spawn_agent`/`wait_agent` 且对应工具结果包含可解析的完整 JSON 时，提取精确 `agent_id`、nickname 与终态；父级调用 request、结果 request 和 child `thread_id` 三段证据分别保留，不从自然语言总结猜昵称或生命周期。失败的 spawn 尝试保留统计证据但不建立分支；子线程自己的 Responses 请求、工具调用和工具结果按 request index 进入同一分支。若一个上行增量同时携带完成工具结果与 Harness 通知，主时间线优先显示真实 tool result，通知仍可在 Harness 详情查看。

rollout 观察与网络代理并不提供同一种证据。`captureEvidenceProfile()` 将 request artifact、response artifact、关联方式、限制条件以及 System、Tools、Messages、Harness 四类整理区块的来源和范围投影成共享 `summary.evidence`；`evidence-view-model.js` 再把该领域证据投影为 Source 侧栏、请求卡和 Raw 整理视图文案。语义来源在侧栏直接标记“语义重建”，请求卡显示“展开/折叠重建上行”和“重建上行详情”；exact 来源继续显示普通“上行”。对于 rollout，整理视图会分别说明当前 Turn 已观测输入增量、会话动态工具清单和 PMA 派生分类，避免把它们误认成逐字的线上完整请求；共享上行详情也按 Messages scope 区分完整 History 与当前 Turn 观测输入增量，后者不会再重复渲染为“本轮新增消息”。exact 请求的普通区块不重复增加提示，只有 Harness 派生分类和 Response 旁的上行 Tools 参考会标明来源。Raw 同样由该证据决定显示“完整请求 / Response”还是“重建上行 / 重建下行”，不能仅根据持久化层是否重建 JSON 作判断。`context_compacted` 等没有模型 HTTP 交换的记录使用版本化 semantic event，时间线展示 Harness 生命周期，Raw 只提供“事件原文 / 事件 Metadata”，不会附带 System、Tools 或 Response 标签。当前完整边界、Codex 字段映射和未来 Harness adapter 约束见 [Codex rollout 证据与 Viewer 契约](codex-rollout-evidence-and-viewer-contract.md)。

## 页面独立发送

Viewer 底部 Composer 的发送不是对原终端 PTY 写入，而是启动一次 detached Agent CLI。`AgentSendService` 负责消息限制、Claude Code/OpenClaw 命令、跨平台执行、输出上限、命令诊断脱敏和临时 Claude settings 清理；active/persisted watch 查找与恢复由 `WatchRuntimeService.resolveForSend()` 通过显式端口注入。原终端不会显示这条消息，也不会让后续终端输入继承这次独立上下文。详细边界见 [Agent Send Service 契约](agent-send-service-contract.md)。

## OpenClaw 与其他来源

OpenClaw wrapper 会复制/补丁 profile，把选定 provider 的 base URL 临时指向 watch proxy，并在子进程退出后恢复配置。其 normalizer 保留 Capture Proxy 写入的 provenance；老 proxy capture 缺少该字段时按实际 capture 结构补齐。Trae CN 集成通过本机 `workspaceStorage`/`state.vscdb` 查找模型配置并提供可逆 patch。

Codex rollout、debug/evidence 文件、demo fixture 和导入 Trace 也能成为 Viewer source。导入 Trace 会保留已有合法 provenance；旧 bundle 没有 provenance 时补充 `trace_import`，并把同一导入 capture record 的 request/response 关联保守标为 `high`，不反推原始捕获方式。尚未形成 CaptureRecord 的来源仍通过 source 类型和分析报告区分，不能假定为网络层原始证据。

## 持久化与内容寻址

SQLite 使用 WAL，核心实体为：

- `watches`：一次监听/运行上下文及其状态。
- `model_requests`：capture 的请求元数据、请求其余字段和响应摘要。
- `content_blobs`：按 hash 去重的 system、tool、message 内容块。
- `request_tree_nodes`：父子请求和 Agent 树关系。
- `response_blobs`：较大的响应内容。

Anthropic 风格请求的顶层 `system`、`tools`、`messages`，以及 OpenAI Responses 风格请求的 `instructions`、`tools`/`additional_tools`、`input`，都会按语义块拆成 blob 引用，从而避免长会话重复保存完整上下文。历史数据可通过 `pma compact` 迁移到该布局。

请求首次写入和迟到 response 更新分别使用独立的 `BEGIN IMMEDIATE` 事务。response 更新中的 content blob、request-to-blob 关联、refcount、Capture JSON 和 watch 时间必须整体提交或整体回滚，契约见 [Capture Response 写入事务](capture-response-transaction-contract.md)。

数据库使用 `PRAGMA user_version` 记录 schema 版本，当前版本为 1。打开数据库时，migration runner 会先在单个事务中顺序执行所有 pending migration，再校验必需表和字段，成功后才切换 WAL；未标版本的现有数据库会以不重写业务数据的方式认领 v1。任一步失败会整体回滚，高于当前程序支持版本的数据库会被拒绝打开，避免旧版本误写新 schema。新增或修改表结构必须增加新 migration，不再直接把 DDL 塞回 store 构造函数。维护流程见 [数据库迁移指南](database-migrations.md)。

当前边界：

- OpenAI Responses 的 `input` 以原始单 item 为缓存粒度，不做去 id、路径或时间字段的语义归一化；带易变字段的 item 会自然形成新 hash。
- response 更新会重新计算 blob refcount，长库写入有进一步优化空间。
- imported/file-backed source 首次线性建立私有 sidecar，后续页面和请求窗口按 byte range 水合；冷启动索引和 deep-link 查找仍有继续优化空间。

详见 [Block cache 存储设计](block-cache-storage.md)。

## Viewer 数据路径

```mermaid
sequenceDiagram
    participant UI as Browser
    participant API as Viewer Server
    participant Store as SQLite/File Source
    UI->>API: GET /api/sources
    UI->>API: GET /api/view?initial=1&compact=1
    API->>Store: 读取 source manifest 和首批 capture
    API-->>UI: 首屏 compact Trace
    loop cursor 有下一页
        UI->>API: GET /api/view?cursor=opaque&compact=1
        API->>Store: 只 hydrate 当前 capture 页面
        API-->>UI: request + Turn/Agent entity delta
    end
    UI->>UI: 按稳定 id 合并 compact 时间线
    UI->>API: GET /api/request?id=...
    API->>Store: 当前 capture + 必要前序上下文
    API-->>UI: Raw/detail DTO
```

达到渐进加载门限的 Source 首屏默认只取前 32 个请求，后续以最多 100 条为一页继续读取，不再后台下载一份完整 compact Trace。Server cursor 保留跨页 Context Delta、Turn 和子 Agent 血缘所需状态；后续页只发送新增 request、旧 request annotation patch、变化的 Turn 和 Agent entity。live Source 到达当前尾部后保留 refresh cursor，新增 capture 只续读增量；Codex rollout 的最后一条请求属于可变快照，Source revision 变化时会重读该尾项并按稳定 request id 覆盖，使稍后到达的回复进入现有卡片而不制造重复请求。时间线超过阈值时只渲染一个窗口，点开 Raw/细节再按 request 获取详细内容。

cursor 是 daemon 内存中的 Source 绑定不透明 token，具有 TTL 和 session 数量上限；它不是持久化 id，也不向浏览器暴露 SQLite 或文件 offset。file/import Source 的原始 Trace 保持只读，私有 sidecar 只保存对象 byte range 并由源文件指纹自动失效。完整/compact snapshot 和 cursor delta 的 envelope 由共享 `TraceTimelineResponse` 契约约束，内部 Turn/Agent 实体仍由领域协议拥有。完整协议和失效回退见 [Viewer API DTO 契约](viewer-api-dto-contract.md)、[Timeline Cursor 分页契约](timeline-pagination-contract.md)与 [JSON Array File Index 契约](json-array-file-index-contract.md)。旧 `/api/view?compact=1` 完整响应继续保留兼容。

`compact=1` 的 DTO 由 `timeline-view-projector.mjs` 从完整 Viewer Trace DTO 纯投影得到。它集中管理预览长度、历史/Raw/完整 Response 的省略规则和 `*_omitted` 元数据，不拥有 Trace 语义、Source 读取或 HTTP 生命周期；完整详情仍以 `/api/request` 为事实源。详细边界见 [Timeline 轻量投影契约](timeline-view-projection-contract.md)。

`/api/request` 的详情还会经过第二级字段投影：图片 data URL/带明确 MIME 的 base64，以及达到门限的大型工具结果，被替换为带大小、hash、MIME 和可得尺寸的一行占位。用户点击后，浏览器才通过 `/api/request/payload` 读取同 source/request 下的单个合格字段；Server 会重新验证引用路径和字段资格，Client 只水合 `RequestDetailCache` 中的 marker 并局部刷新 Raw。图片仅允许受限 raster MIME，并在本地还原为 `data:` URL，不上传、不在未点击时进入 DOM。当前仍会在 Server 语义投影阶段短暂重建完整 request window，节省的是详情传输、浏览器解析和 DOM 成本；更深的 blob skeleton 直读尚未实现。完整边界见 [Viewer 字段级懒加载契约](lazy-payload-contract.md)。

浏览器中的 Source 数据生命周期由 `SourceTimelineController` 所有。它为每次 Source 加载分配 generation token，在持久的 `TimelineEntityStore` 上合并首屏、cursor page 和详情覆盖，并在临时 Store 中完成 live refresh 或过期 cursor 回建后原子提交。旧 Source/旧 cursor 的迟到结果会被拒绝；progressive cursor 工作期间自动刷新会跳过该周期，避免两个异步写入者竞争同一 Store。DOM、URL、滚动、翻译和活动选择仍由 `client.js` 装配。完整边界见 [Source Timeline Controller 契约](source-timeline-controller-contract.md)。

折叠状态是实际渲染边界，而不只是 CSS 隐藏：幕后请求时间线和 multi-Agent 看板在展开前都不创建 request card。multi-Agent 看板显式展开后才显示 child tabs，并只为一个选中分支生成完整 request card timeline；从因果关系跳入 child 会自动展开。同一 Turn 内折叠看板或切换 child tab 只原位替换该 Agent 区域，不重建整条 Timeline，避免不可见子分支阻塞长 Trace 的主线程。

多 Agent 看板紧跟 Turn 的发起请求，保持“原因在上、分支活动在下”的稳定阅读顺序。收起时只呈现聚合标题和 child 身份 glyph。展开后的第一行是一位 child Agent 一个 tab，tab 只显示稳定 glyph 和真实 spawn nickname/分支 label，选中态使用对应身份色文字与下划线；运行、完成、回流状态只放在选中分支详情行。颜色和几何 glyph 由稳定 `agent_id` 派生，不随显示顺序变化；颜色通过主题语义 token 解析，展开区使用低反差 branch surface，并只在 tab/内容和内容/证据边界保留分隔线，避免长子轨迹成为高反差嵌套卡片。选中 tab 后使用主 Agent 相同的 Request Card/Assistant/Thinking/工具语言展示该 child 的完整有序上行/下行 timeline，每张 request 保留 child owner 与右侧详情动作；parent spawn、启动确认、结果回流和 linkage confidence 放在 timeline 后的次级证据区。已进入 child panel 的 request id 按会话级分支归属从主请求、幕后请求和 request rail 中去除，即使一个 child 分支跨越后续父 Turn 也不会重复出现；显式 Trace 搜索/筛选仍可直接呈现命中的 child 请求。未捕获 child 模型请求时只显示诚实空态，不推断虚构步骤。Trace 顶层搜索索引派生摘要而不是 Raw body，可按异常、慢请求、工具和子 Agent 定位请求。结果以 Turn 为归属、以命中请求为证据，每次最多追加 24 条，避免搜索本身重新制造超大 DOM。主栏使用容器条件适配真实栏宽，三栏拖拽或折叠不会再把标题挤成竖排。

Raw Inspector 的分类标签、当前区块搜索和原文/翻译操作组成同一个粘性控制区。`Protocol` 标签以协议原顺序呈现上下行、工具声明/追加/加载阶段和响应状态，每个条目只提供结构摘要及回到 Raw 证据的入口；它不复制正文，也不把 PMA 语义字段伪装成厂商字段。原文模式只搜索原始 JSON 路径和值；整理/翻译模式只搜索当前可见的结构化 system、developer、harness、工具或 response 文本，并筛选原有块和工具组。匹配计数以可见关键词的实际出现次数为准，上一个/下一个按钮逐词循环定位并强化当前高亮。Tools 的批量复制按工具分组，显式保留工具名、工具说明和参数名，避免脱离界面后失去 schema 归属；单个工具的说明、全部参数、合并原文、复制与重译作为一个视觉及动作单元，底层仍沿用既有块级 hash 缓存。

Raw Inspector 的一次导航由 `RawInspectorController` 串联：更新 Store 中的 `activeRequestId`/section/mode、打开右栏、同步提交已有完整详情或按需读取 compact detail，再通知搜索装饰。中栏滚动与 Request 导航只更新独立的 `activeTimelineRequestId`，不能让正在读取的 Raw operation 失效。控制器使用递增 operation id 和 Raw context 双重校验；用户快速切换证据请求或区块时，旧详情或旧错误即使更晚返回也不能覆盖当前面板。详情返回先绘制，整条 Source 的翻译 lookup 重建在后台调度，不能阻塞首次内容提交。后台同上下文刷新还需经过交互 gate，Raw 搜索正在 IME 组词时不会替换输入框；选词完成后的搜索重绘会消费最新状态。翻译缓存、Raw section 语义、HTML 和搜索算法仍由注入端口及各自 Model/Renderer/Controller 所有。完整边界见 [Raw Inspector Controller 契约](raw-inspector-controller-contract.md)。

搜索的递归条目、大小写无关过滤、特殊字符转义、摘要窗口、高亮分段和循环索引由 `raw-search-model.js` 统一。过滤始终检查完整路径和值；结果摘要必须围绕完整值中的真实命中生成，不能因为前导预览截断而出现“计数已命中、页面无高亮”。DOM 层把可见关键词渲染为 `mark`，按实际可见出现次数计数并滚动到当前命中。纯模型契约之外，隔离 Viewer/Capture Proxy 和真实 Chromium/Edge 的发布 smoke 覆盖中文 IME、长文本尾部命中、计数、高亮、循环导航、区块切换和粘性控件。完整边界见 [Raw 搜索真实浏览器契约](raw-search-browser-contract.md)。

System diff 只在用户按需打开时计算。小输入由 `system-diff-model.js` 使用有总行数、矩阵单元、字符数和单行长度上限的精确行级 LCS；任一上限被触发后，模型线性确认共同前后缀，并在至多 256 个动态内容块上计算指纹摘要，避免大 System 提示词在浏览器创建无界 `行数 × 行数` 矩阵或数千个 DOM 行。Renderer 只消费显式 DTO，并明确区分“行变化”和“内容块变化”；原始结构仍以 System 原文为证据。完整门限和退化语义见 [System Diff View 契约](system-diff-view-contract.md)。

顶部 Trace 搜索和 Raw 区块搜索均遵守浏览器 IME composition 生命周期：中文、日文、韩文等输入法组词期间不替换输入框 DOM，只有选词完成后才触发过滤和重绘。Trace 搜索与事件筛选是顶部主操作；界面语言、翻译语言和独立的 latest-only 图标保留在外层，会话请求数、回复数、子 Agent、工具事件、Raw 体积与捕获方式收进按需展开的会话概览，避免高频操作被低频数字挤出首屏。主题是跨会话外观偏好，以左栏紧凑图标选择器呈现，不占用 Trace 工作区。

Turn Rail 已作为首个 Viewer Client feature 从全局脚本迁出。`client.js` 只注入当前 Turn 集合、active id、上行问题文案和状态回调；窗口密度、边缘提示、悬停层级、点击跳转与滚动激活由 `TurnRailController` 所有。滚动激活线必须真正越过下一 Turn 的起点才切换，不能在超长 Turn 两个起点的中点提前跳走。长 active Turn 另由 `RequestRailController` 提供视觉更安静的第二级 request 导航，主线 request 少于 5 条时不显示，并排除 child Agent panel 已拥有的 request id。Request Rail 从首次出现起就显示本 Turn 全部 request，并统一采用 Turn Rail 横置后的固定间距刻度，不绘制编号按钮或额外基线；精确编号继续保留在当前位置文案、无障碍标签和 tooltip 中。Tooltip 是 Request Rail 的单一浮层，由 Controller 定位到当前刻度，不嵌套在横向滚动轨道内；它使用各主题独立的背景、文字和边线 token，因此不会被轨道裁切，也不会在暗色主题中反向变成突兀的亮色块。悬停时相邻刻度形成涟漪，当前 request 使用着色与克制的呼吸动画并遵守 reduced-motion。Turn/Request tooltip 都只显示截断后的上行用户问题，不混入工具或 Assistant 摘要。滚动同步同时更新活动标记和当前位置文案。两个 rail 共用 Store selection 和滚动同步端口。纯窗口、悬停距离和滚动选择规则有独立契约测试，后续 feature 也应遵循“依赖注入、纯策略可测、应用层只装配”的边界。

Viewer 的浏览器请求统一通过 `ViewerApiClient`。它集中定义 source/view/request/skills/translation/import/export/send/watch API 的 URL 编码、method、Content-Type、intent 和错误传播；它不持有界面状态，也不操作 DOM。Server 继续承担最终的 loopback 与请求意图校验。

独立 Skills 库由 Server 端 `SkillLibraryService` 拥有本地文件边界。Catalog 只在受信任的当前项目/用户级 Claude、Codex、OpenCode、共享 Skill 目录及 Codex plugin cache 中有界扫描 `SKILL.md`，只返回稳定 id、来源、相对显示位置、名称与 description；点击 Skill 后，带显式 `skill-read` intent 的 document API 才读取主文件，并列出同一真实目录内允许的 UTF-8 文本资源。服务不接受绝对路径，不跟随 symlink，拒绝 traversal、隐藏/凭据类文件、二进制、超限文件，并在 API 中隐藏真实绝对路径。浏览器侧由独立 Model/Renderer/Controller 管理搜索、选择、文件切换、原文/译文与异步竞态。文档打开不会触发外发；显式翻译只把当前文件作为 `skill_document` 或 `skill_resource` 材料发送给当前 Source 已识别的 Agent/provider，继续使用既有 hash 与本地缓存。该资料库陈述本机文件事实，不等同于某条 Trace 已经加载这些内容。

Viewer 的核心选择和偏好状态已经由最小 `ViewerClientStore` 所有。当前涵盖 source/Turn、Raw request、Timeline request、Raw section/mode、UI 与目标翻译语言、外观主题、三栏开关/宽度和 latest-only。Store 只提供原子 patch、领域写入约束和带 `changedKeys` 的订阅通知，不访问 DOM、网络或 `localStorage`；`client.js` 暂时复用同一 state 引用读取，并继续装配副作用。受管字段禁止再直接赋值；活动 Turn/Timeline request 由 Store 通知统一同步 DOM、Turn Rail 和 Request Rail，Raw request 保持独立证据上下文。详细契约见 [Viewer Client Store 契约](viewer-client-store-contract.md)。

Source 数据层和应用生命周期现在分层：`SourceTimelineController` 独占 generation/cursor/normalized store；`ActiveSourceController` 编排 Source catalog、渐进首屏、后台 page、自动刷新、snapshot 翻译和 token-gated 可见提交。DOM、selection、URL 和滚动仍由 `client.js` 注入，mutation 返回的 catalog 经 version gate 防止旧轮询覆盖。边界见 [Active Source Controller 契约](active-source-controller-contract.md) 与 [Source Timeline Controller 契约](source-timeline-controller-contract.md)。

语言目录和偏好生命周期不再由 `client.js` 维护。`translation-language-catalog.js` 纯粹规范化语言代码、alias 与系统推荐；`LanguagePreferencesController` 统一水合和持久化 UI/翻译目标语言，绑定选择器并通过注入端口协调翻译 operation 失效、cache reload 和可见 feature 刷新。它不拥有翻译 cache、provider、HTML 或 Source 数据。完整边界见 [Viewer 语言偏好契约](language-preferences-controller-contract.md)。

外观偏好由 `ThemeController` 独立管理。控制器只负责从 `localStorage` 水合 `system/light/dark/studio`、写入 Store 的 appearance domain、设置根节点 `data-theme` 和刷新双语选择器；它不拥有 feature HTML，也不改变 Trace 数据。为兼容已有偏好，持久化 id 保持稳定，但界面将 `light` 呈现为冷中性、蓝色强调的 Codex 主题，将 `studio` 呈现为以 `rgb(249 249 247)` 为主 surface、陶土橙为身份色的 Claude 主题，并将 `dark` 呈现为石墨暗夜主题。Claude 主题遵循其官方帮助界面的色彩分工：中栏与右栏共享近中性的暖灰主色，消息和子 Agent surface 仅用低色度明度差建立层级，陶土橙只承担身份与关键状态，轻量选中态使用低色度浅蓝。CSS 以 canvas、surface、ink、line、accent、status、code、用户消息气泡、子 Agent branch surface/identity 和行内代码等语义 token 定义主题，功能样式不得按主题复制分支。中栏时间线与右栏证据区共享同一 panel surface，左栏保留低一级 surface；两个可拖拽栏位边界由 resizer 唯一绘制全高 1px `pane-divider`，不再叠加面板边框或短装饰线。用户气泡只使用对应主题的低饱和主题层，不制造独立的高反差色块。悬停提示通过同一组主题 token 使用与各主题协调的背景、文字和边线。暗夜主题使用低亮度石墨表面、可辨识细线与独立气泡/代码前景色，不复用只适合亮色背景的硬编码颜色。`system` 通过媒体查询复用 Codex/暗夜契约，用户显式选择则覆盖系统偏好。

三栏布局的状态仍由 `ViewerClientStore` 所有，宽度约束和内容占比由纯 `pane-layout-model.js` 计算，`PaneLayoutController` 只长期管理折叠按钮、resizer、ARIA、CSS 变量和 `localStorage` 偏好。应用层注入 Store 写入端口、翻译函数以及 Turn/Request rail 与窗口回调；Controller 不访问网络或全局 state。中栏继续承担因果时间线导航，右栏承担选中证据的主要阅读，因此默认布局让右栏约占可用内容区的 44%-46%，但不交换两栏；用户手动拖动后的宽度优先保留。折叠左栏时 Raw 栏按中间内容区占比重新分配，指针、鼠标和键盘调整共享同一宽度入口，窗口变化会重新钳制两侧宽度。详细边界见 [Viewer Pane Layout Controller 契约](pane-layout-controller-contract.md)。

Viewer UI 文案由纯 `ui-i18n.js` 集中所有，当前支持 `zh-CN` 与 `en-US`。应用层的 `t()` 只委托语言选择、fallback 和占位符插值，不再持有资源表。`viewer-i18n-contract-smoke.mjs` 检查两种语言键集合与占位符完全一致、值非空，并扫描 Viewer JavaScript 与 HTML 中的静态 key 引用。目标翻译语言仍是另一套独立产品设置，不与 UI 语言资源混用。详细契约见 [Viewer UI 国际化契约](viewer-i18n-contract.md)。

Trace Timeline 的搜索分类、命中计数、结果上限、latest-only 和 Turn 窗口由纯 `trace-timeline-model.js` 计算。查询栏、空状态、窗口边界与 Turn 容器编排由 `trace-timeline-renderer.js` 生成；`TraceTimelineController` 长期持有查询栏和 Timeline 根节点，通过一次事件委派处理 IME、筛选、Raw、tool origin、通用请求证据跳转、Agent tab 选择、折叠与活动态同步。复杂 Turn 在请求卡前增加由 `turn-story-model.js` 生成的“机制流程”：它只消费共享 entry/response/tool result/semantic event/Agent graph DTO，按顺序概括用户请求、工具或 Skill、子 Agent 启动/确认/回流、最终回答和 Harness 压缩事件；简单单请求对话不显示该层。`turn-story-renderer.js` 只负责紧凑呈现，每一步通过统一 `data-request-jump` 回到对应请求，不按 Agent/provider 建第二套分支。请求身份、上行类别/标签/预览、快捷 section、工具事件配对、历史 tool origin 和 Assistant response metadata/折叠由 `request-card-model.js` 生成显式 View DTO，再由 `request-card-renderer.js` 生成请求卡外壳、无重复汇总标题的工具交换行和回复 HTML。Thinking 默认折叠，翻译动作只在展开后出现；翻译开始即锁定并显示进度，按 request 保存的展开状态保证异步重绘不会打断阅读。多 Agent 看板由 `agent-graph-model.js` 按 Trace Domain 已确认的分支关系计算真实昵称、稳定视觉身份和选中分支，再由 `agent-graph-renderer.js` 生成 tabs、单分支 timeline 容器与关联证据；应用层复用普通请求卡生成受信任 timeline 子块，看板不自行推断 parent/child。“子 Agent”Trace 筛选也保留对应看板而不是只留下离散请求卡。上行详情由 `upstream-detail-model.js` 把完整 request 规范成 System、Tools、历史消息、当前新增消息/子 Agent 回流和 provider token DTO，再由 `upstream-detail-renderer.js` 生成 HTML；request-detail cache、展开状态与局部重绘仍由应用层所有。左侧 Session Navigator 由纯 Model/Renderer 与长生命周期 Controller 组成；Controller 持有菜单和折叠偏好，通过动作端口把选择、归档、删除、重命名和导出交回应用层。底部 Agent Composer 同样使用纯 Model/Renderer 与 Controller；Controller 按 source 隔离折叠状态、草稿和发送结果，通过注入的 API/刷新回调执行 detached resume，不读取全局 state。Composer 默认只保留轻量启动按钮，用户显式展开后才显示完整发送表单。应用层只装配详情/展开状态、翻译动作、API 与局部重绘，把纯 Model DTO 和受信任子块交给 Renderer；renderer 不读取全局 state、不注册动作，也不访问 DOM。应用渲染仍分成 Header、Timeline 和 Composer 三个表面：Timeline 内部动作只重建 Timeline，翻译 Raw 块只刷新 Raw，翻译 Thinking 块只刷新 Timeline；source 装载、完整数据刷新、全局错误状态和 UI/目标翻译语言切换仍可使用组合 `renderAll()`。详细契约见 [Viewer Timeline 模型与局部渲染契约](viewer-timeline-contract.md)、[请求/回复卡片 View 契约](request-card-renderer-contract.md)、[多 Agent 看板 View 契约](agent-graph-view-contract.md)、[上行详情 View 契约](upstream-detail-view-contract.md)、[Session Navigator View 契约](session-navigator-view-contract.md)和[Agent Composer View 契约](agent-composer-view-contract.md)。

删除或归档当前 Source 后，Session Navigator 的应用编排依据删除前目录优先选择同一 Agent family 的相邻可用 Source；只有该 family 已无可用 Source 时才跨 Agent 回退。

Trace Domain 根据统一 `source_hint.relation` 把 `independent` 请求从用户 Turn 旁路出来。Viewer 以紧凑“后台机制”节点展示其具体 operation、关系说明、请求/回复摘要和详情入口；该节点不占用 Turn 编号，不进入 Turn Rail、主对话统计或 latest-only 候选。`current_dialogue` 的 Harness 压缩仍留在对应 Turn 内，`child_dialogue` 仍归入父 Turn 的多 Agent 视图，从而同时保留因果关系和后台机制的可观察性。

发生在首条用户消息之前的 `current_dialogue` 内部请求会先暂存，并在首个真实模型 Turn 出现后归入该 Turn，避免连接预热、握手等 Harness 机制凭空占用 Turn 编号。显式 `turn_placement=next_turn` 的预热请求遵循这一规则；`turn_placement=trigger_turn` 的标题生成请求无论出现在主请求之前还是之后，都会归入触发它的用户 Turn。若捕获截止时仍没有真实 Turn，内部请求仍以独立的机制 Turn 暂时可见，后续重投影会自动归并。

内部请求的归因不会删减捕获证据。上下文压缩作为当前对话的重要机制直接进入主时间线，并保留模型下行；独立后台任务显示为旁路机制组；会话命名和预热等低干扰辅助请求收在可展开的幕后请求时间线中，但其已捕获回复仍可查看。

用户输入的请求编号进入与其他上行请求共用的固定编号轨道，一条极淡的 1px 连续线在气泡上缘高度连接编号与右对齐自适应气泡，气泡本身不再为编号预留一列。该轨道属于请求卡 renderer 的视觉语义，不改变 request index 或 Turn 归属。

工具事件与子 Agent 事件筛选会保留所属 Turn 的“机制流程”，避免过滤后只剩离散证据而失去链路语义；异常和慢请求筛选继续保持紧凑。筛选计数统一表示匹配的请求/事件数量，顶部统计则保留子 Agent 实例数、工具调用数与工具结果数，两种口径不混用。纯数字或 `#数字` 查询按精确 request index 解释，避免正文、token 或工具结果里的相同数字造成伪命中；其他查询继续搜索可见语义文本。

compact 首屏后的完整 request 由 `RequestDetailCache` 按需读取。同一 request 的并发展开共享 Promise，失败可重试，source 切换统一清空；首次加载和缓存命中的应用副作用通过回调注入，缓存层不反向依赖 DOM、全局 state 或翻译模块。

Raw Inspector 的请求/响应方向由 `raw-view-model.js` 统一。它从完整上行和 Metadata 移除 response 派生字段，单独组织完整 Response 与 capture facts，并通过调用方注入 Harness 材料，避免 renderer 各自重新解释同一份 DTO。Response 优先展示 Capture Proxy 保存的 `body_json`；capture facts 同时展示 wire/captured/decoded 字节、Content-Encoding、解码状态和正文来源，明确压缩响应的 JSON 是 decoded 表示而非逐字 wire body。流式协议若提供终止响应则展示该协议原生终止对象，否则仅在 normalizer 能保持 Anthropic Messages 或 Chat Completions 原生字段层级时展示协议终态重建。旧版通用 `stream_assembly` 和证据不足的不完整流不再伪装成 Raw。Raw 不展示 SSE 事件序列，也不重复展示 normalizer 的顶层 `text`、`thinking` 或统一 `tool_calls`；单独的调用页直接抽取协议原始调用条目并以原始类型命名。

工具调用区块保留原文与整理两种证据阅读方式。原文继续展示协议条目；整理视图由 `tool-call-view-model.js` 兼容 Anthropic `tool_use.input`、OpenAI Responses `function_call.arguments` 和 Chat Completions `function.arguments`，保留原生类型、工具名和 call id，再由安全 Renderer 将命令/脚本作为代码块、结构化参数作为格式化 JSON、普通标量作为紧凑字段展示。该视图只改变阅读方式，不改写 Raw 或跨 Harness 统一字段名。

Raw Inspector 按数据方向组织证据：请求卡和上行视图只展示 System、Tools、Harness、Messages、历史工具调用与回传结果；“完整请求”和“请求 Metadata”会从 capture 中剔除 response、响应状态以及 response 派生统计。请求侧标签保持单层排列，完整请求在首位、Metadata 在末位。完整 Response 与本次响应的协议原生调用条目只从 Assistant 回复进入“模型下行”视图。Assistant 视图保留独立的“上行参考”Tools schema，并明确它不是 response body 返回内容；当该响应包含工具调用时，可按下行的精确工具名一键过滤上行 schema，这只改变显示范围，不混淆证据方向。

请求 Metadata 同时提供“原文”和“整理”两种视图。原文直接展示剔除下行派生字段后的上行 capture metadata；整理视图把请求身份和 HTTP 传输标为捕获事实，把 token usage 标为厂商返回，把 context delta 等证据标为 PMA 规范化，并把字符数和构成占比标为 PMA 计算。整理视图还按原生 JSONPath 展示 OpenAI Responses、OpenAI Chat Completions 与 Anthropic Messages 中影响单次生成的短请求字段，包括模型、推理/思考强度、temperature/top-p/top-k、token 上限、停止序列、输出格式、工具选择和执行选项；长字符串与长标量数组只显示有界预览，大型 Schema、prompt、用户 metadata 和加密内容仍只留在 Raw。该区段标为“上行请求字段”，不得把字段值伪装成厂商返回或 PMA 计算结果。整理视图不得覆盖原文。

中间时间线与右侧 Inspector 使用不同的信息密度：时间线只消费有界摘要，右侧是完整证据与语义整理入口。右侧 `tool_result` 从本轮原始上行 message 增量读取完整条目，并提供原文/整理切换；例如 `tool_search_output` 会在整理视图中按命名空间展示完整工具描述、参数 schema、参数说明、原始定义与块级翻译操作，不受时间线 800 字预览限制。

Raw Inspector 的结构化翻译视图已经拆为纯 View Model 和 Renderer。View Model 只接收显式材料、查询词、可选工具名范围和译文 lookup 回调，负责工具分组、精确范围过滤、命中排序、缓存统计与展示 DTO；Renderer 只接收 DTO、i18n、Markdown/Pre renderer 和 action id 注册回调。Tools 整理视图消费共享工具目录：叶子工具按限定名保持稳定身份、按原始叶子名显示，namespace 作为次级身份展示；因此 `collaboration` 不会再被显示为一个“零参数工具”。Developer instruction 与 Assistant reasoning/response 复用 Message Renderer 的原文/译文结构；用户消息、历史对话与工具结果保持 source-only。只有用户显式生成/重译时这些材料才进入既有 provider/Harness 翻译边界，单纯打开 Protocol、Developer 或 Response 不会外发内容。Source/目标语言的缓存探测、lookup 重建、自动刷新去重以及旧异步结果失效由 `TranslationCacheController` 所有；应用层继续拥有活动 request/section、翻译生成、复制/重译动作和局部重绘，但生成副作用必须携带控制器签发的上下文 operation token 并在每个异步边界后复核。单工具动作可聚合说明和全部参数材料，却不改变每项材料既有的翻译 hash 与缓存生命周期。详细边界见 [Viewer 翻译视图契约](translation-view-renderer-contract.md)、[Translation Material 契约](translation-material-contract.md)与[Viewer 翻译缓存上下文契约](translation-cache-controller-contract.md)。

大 Trace 已使用真正的 cursor 增量读取：live/SQLite Source 只 hydrate 当前 capture 页面；file/import Source 首次建立结构索引后按 byte range hydrate 当前页，三种后端都不会在首屏完整 `JSON.parse` Trace。后续页面由 `TimelineEntityStore` 合并进 request、Turn 和 Agent 的 normalized map，Raw/detail 仍按 request 懒加载。Store 在状态未变化时复用兼容快照，完整详情只能覆盖对应证据字段，不能反向覆盖 cursor 已确认的 Turn、Context 或 Agent 归属。当前边界是 Store 仍需为旧 View Model 物化完整 compact 数组，尚未实现 page eviction/细粒度订阅；legacy 文件首次索引仍是线性扫描，冷启动 deep link 可能顺序确认 request identity。搜索后台索引、浏览器峰值内存 gate 和更细粒度的局部重绘继续属于下一阶段优化。

## Trace 解释模型

Viewer 会从 capture 中派生：

- 用户可见输入与 harness 注入内容。
- system/tools/messages 结构和上下文占比。
- 当前响应中的 `tool_use`，以及后续上行中的 `tool_result`。
- 完整 response、thinking、stop reason 和 token usage。
- 主 Agent、子 Agent、spawn/return 和事件时间线。
- 相邻上下文的新增消息、system diff 和工具变化。

模型下行的 JSON/SSE、thinking、text、client/server tool use、citation delta 和 stop reason 已由 `src/trace/model-response-normalizer.mjs` 统一归一化，详见[模型回复归一化契约](model-response-normalizer-contract.md)。上行消息分类由 `message-semantics.mjs` 统一解释；请求协议/provider 与来源画像由 `request-profile.mjs` 提供，`protocol-exchange.mjs` 将已识别协议投影为可追溯的上下行条目、机制类别、Schema 漂移状态与工具阶段，`request-attribution.mjs` 再以 `actor`、`relation`、`operation` 和脱敏 `evidence` 表达跨 Harness 归因。三者分别拥有协议事实、Agent 归因和证据来源，不能互相替代。详见[Schema 覆盖与用户信息模型](protocol-schema-coverage.md)、[Protocol Exchange 契约](protocol-exchange-contract.md)和[Trace 请求画像契约](request-profile-contract.md)；请求字符构成由 `request-composition.mjs` 提供，详见[Trace 请求构成契约](request-composition-contract.md)。部分 adapter-specific normalize 仍在后续收敛范围内。

## 翻译缓存

翻译对象被提取为语义块，规范化后以 `kind + "\0" + source_text` 作为 lookup key，并计算 SHA-256。Server、浏览器 Client、离线提取脚本和翻译 worker 共用 `src/translation/blocks.mjs`；Node 路径共用 `hash.mjs`，浏览器对同一 key 使用 Web Crypto，因此已有缓存 key 保持兼容。并发翻译返回通过共享 parser 解析 `@@PEEK_TRANSLATION <hash>` marker，与原块重新对齐，不依赖响应顺序。

系统支持 Markdown 感知的长块拆分、部分成功和块级重译。翻译既可显式使用兼容 API，也可按捕获来源选择该 Harness 自己的本地 CLI：Claude Code 使用无会话持久化的 `claude -p`，Codex 使用 ephemeral/read-only 的 `codex exec`，OpenCode 使用无工具、禁分享的临时 `opencode run` 并在响应后删除 session；CodeBuddy 复用捕获请求的 model 引用，由临时 `codebuddy --print` 回到原用户级 `models.json` provider 条目，PMA 不读取其中的认证。CodeBuddy 翻译任务会以专用 `--system-prompt` 替换默认编码 Agent 角色，常规路径保留空工具、空 MCP、单轮、`dontAsk` 和一次性目录边界；若 Harness 明确把引用材料判为 high-risk，同一任务只通过权限为 `0600` 的临时文件和精确授权的 `Read(./translation-request.txt)` 重试，其他工具及文件访问保持失败关闭，任务结束即删除文件。已知 Harness 不会因环境中恰好存在另一套凭据而静默切换到别的 Agent。Viewer 的整条 Source、单 Request 和显式材料刷新由 `ViewerTranslationAdapter` 统一转成 Translation Material；Harness 提取复用共享 message semantics，单 Request 刷新只调用详情读取端口。浏览器继续负责当前可见结构的展示与搜索，但不重新定义 block identity。维护契约见[翻译块协议](translation-block-contract.md)和[Viewer Translation Adapter 契约](viewer-translation-adapter-contract.md)。

浏览器缓存以 `sourceId + targetLanguage` 为上下文，通过有序 Agent 候选查找首个可用 cache。每次 Source/语言变化都会使旧 cache load、lookup rebuild、生成 operation 和自动刷新 timer 失效；同一上下文重复加载也只有最后一次操作可以提交。compact request 无论在缓存网络等待还是 lookup hash 计算期间被详情补载，都会把当前 lookup 标为 dirty，并在提交前使用最新 request 集合重建。缓存缺失的自动刷新按 `source + agent + language` 去重，`invalidate()` 同时清除 timer 与 attempt，实际生成仍由应用层执行。完整边界见[Viewer 翻译缓存上下文契约](translation-cache-controller-contract.md)。

## Trace 分享

导出接口将 source manifest、captures 和必要元数据组织为版本化 JSON，执行常见 secret/token 脱敏后 gzip。导入会检查格式、压缩/解压大小、capture 数量和路径安全，并把文件保存为只读查看 source。

导出是“降低误分享风险”，不是内容无敏保证：prompt、代码、文件路径和工具结果仍可能包含私密信息，分享前必须人工检查。

## 本地 API 安全边界

Server 的主要路由包括 source/view/request、translation、watch 控制、Agent send、Trace import/export、OTel ingest 和 daemon lifecycle。

当前防护层：

- 默认只允许 loopback host。
- 拒绝跨站 `Origin`、`Referer` 和不合适的 Fetch Metadata。
- 只读/写入接口限制 HTTP method。
- 写入接口要求 JSON content-type。
- 高敏操作要求显式 `x-peekmyagent-intent`。
- 请求、响应、导入包、翻译材料和 OTel 扫描都有大小/数量限制。

当前不承诺防御同一台电脑上的恶意进程。详见 [安全与性能审计纪要](security-performance-audit.md)。

## 测试与发布门禁

`npm run release:check` 组合 140 余项确定性 smoke。每条命令使用隔离的 HOME、状态目录和端口；整套 profile 开始和结束时各做一次 tracked-worktree 快照，只有命令真正创建 Viewer registry 时才启动兜底清理，避免把重复 Git 扫描和空清理进程误当成质量证据。npm package 门禁继续使用严格 allowlist、敏感文件 denylist 与文件数上限；压缩/解压体积采用留有约 1% 正常功能增长空间的取整预算，避免把仅剩数十字节的阈值误当成质量信号。覆盖：

- CLI、doctor、安装、卸载和维护。
- proxy/OTel、watch、pause/resume、request tree 和 block cache。
- Viewer compact/detail、时间线、Markdown、Raw 搜索真实浏览器交互、安全边界和 Agent send。
- Trace import/export、翻译容错、项目级 source action。
- Linux、macOS、Windows 的平台 gate 和 GitHub Actions。

需要真实账号、provider、Claude Code、OpenClaw 或 Codex 的实验单独列在 [手动集成 smoke 矩阵](manual-integration-smoke-matrix.md)，避免让发布门禁依赖外部状态。

日常开发按 [分级测试与批次检查策略](validation-strategy.md) 执行：低风险改动逐次运行聚焦测试，最多累计 3 个代码提交。PR 候选只运行一次 GitHub Actions 三平台完整矩阵；并行的只读 `Documentation impact` job 检出精确 PR head SHA，以 base...head 范围生成结构化影响 JSON，校验 head/base 身份后把必查文档、演示 Source、验证命令和隐私限制写入 Job Summary。它只有 `contents: read`，不会评论、创建 issue、读取 secrets 或替代真实 Viewer 复核。合入 `main` 后运行精确 merge commit 的快速版本、包和治理完整性检查；发布再验证精确 Tag、main ancestry、包内容和 OIDC provenance，不重复相同树的三平台矩阵。本机完整 profile 只用于门禁自身变化、平台复现、无托管 CI 或仍有未知影响的场景。

## 维护约定

- 改动数据结构前先更新数据库迁移设计。
- 改动 API 字段时同步更新共享契约、Server、Client 和对应 smoke。
- 改动 UI 文案时同步检查中英文界面和翻译目标语言。
- 新增 capture source 时必须说明 provenance、关联方式和误判边界。
- 文档中的“当前行为”“实验结论”“未来计划”必须明确标注，避免把设计草案写成已实现能力。
