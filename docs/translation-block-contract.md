# peekMyAgent 翻译块协议

更新时间：2026-07-18

## 为什么需要共享契约

翻译缓存是否命中，取决于“同一段材料”在所有入口都得到完全相同的 identity。过去 Server、浏览器 Client、离线提取脚本和 smoke 各自复制规范化与 hash 逻辑，任何一处少处理一个换行、模型名或工作目录，都会出现缓存已存在但界面无法命中的问题。

当前唯一契约位于：

- `src/translation/blocks.mjs`：浏览器和 Node 都可执行的纯函数；
- `src/translation/hash.mjs`：Node SHA-256 封装；
- 浏览器 Client：对同一 lookup key 使用 Web Crypto SHA-256。

## Block identity

规范化步骤按固定顺序执行：

1. `CRLF` 转为 `LF`，并清理首尾空白。
2. 去除 Claude Code 日期变更 preamble。
3. 将模型名替换为 `<model>`。
4. 将主工作目录替换为 `<workspace>`。
5. 将项目 memory 路径替换为 `<project-memory>`。

lookup key 为：

```text
<kind>\0<normalized source_text>
```

缓存 hash 是该 UTF-8 字节序列的 SHA-256。目标语言不进入材料 hash，而是由 cache 文件/namespace 隔离；这允许同一原文块在不同目标语言下复用稳定身份。

这次重构没有改变 key 字节，因此已有翻译缓存保持可用，不需要迁移或重译。

## Marker 对齐

批量请求中的每个 source 以 hash 标识。模型必须返回：

```text
@@PEEK_TRANSLATION <hash>
<translated text>
@@PEEK_END_TRANSLATION
```

worker 使用共享 parser 按 hash 对齐，不依赖模型返回顺序。parser 同时接受 LF 和 CRLF；严格模式下，一个合法 marker 都没有会触发重试。部分 block 缺失或为空时，只丢弃对应 block，其余成功翻译仍写入缓存。

## 工具 schema

工具名、工具说明和参数 description 的提取规则同样位于共享模块。schema walker 会递归处理：

- `properties`；
- 数组 `items`；
- `oneOf`、`anyOf`、`allOf`。

上层仍负责赋予工具索引、路径、occurrence 和 source/session 元数据；共享模块只拥有稳定、无副作用的 block identity 与 schema text 规则。

## Provider 与模型策略

默认翻译能力跟随被观察的 Agent，而不是跟随 shell 中偶然存在的其他 provider 环境变量：

- `Codex` Source 使用本机 Codex 登录态执行临时 `codex exec`；
- `Claude Code` Source 使用本机 Claude Code 登录态执行临时 `claude -p`；
- `OpenCode` Source 使用本机 OpenCode 配置执行临时 `opencode run`；
- `CodeBuddy` Source 把已捕获的 model 作为原 `models.json` provider 条目的引用，使用本机 CodeBuddy 执行临时 `codebuddy --print`；PMA 不重新推断 endpoint，也不读取文件 API key；
- `PEEKMYAGENT_TRANSLATION_PROTOCOL` 仍可显式选择既有的 CLI/API 路径；CodeBuddy 默认按 Source 自动路由，显式配置优先于自动路由；
- 尚无安全临时任务适配器的 Agent 暂时保留旧 provider 探测，后续应以独立 adapter 替换，不能偷偷跨用另一个 Agent 的订阅。

Codex 翻译不会继承用户日常会话选择的高成本模型和 reasoning effort。worker 从 `$CODEX_HOME/models_cache.json` 的可见模型中优先选择 `gpt-5.3-codex-spark`，其次选择 `gpt-5.6-luna`；该缓存只是能力提示，不是持久 API。缓存缺失时先尝试首选快速模型，模型不可用时回退到 Codex 内建默认模型。所有自动路径都强制 `low` effort；用户可用 `PEEKMYAGENT_TRANSLATION_CODEX_MODEL` 和 `PEEKMYAGENT_TRANSLATION_CODEX_REASONING_EFFORT` 显式覆盖。

Codex 子进程使用 `--ephemeral`、`--ignore-user-config`、`--ignore-rules` 和 `--sandbox read-only`，因此不保存 rollout，不加载项目规则/MCP，也不允许修改工作区。Claude 和 CodeBuddy 子进程使用 `--no-session-persistence` 和 `low` effort；CodeBuddy 还只加载 user settings、使用空 strict MCP，并在临时目录运行。CodeBuddy 的常规翻译子进程通过 `--system-prompt` **替换**默认编码 Agent 角色，使用空 tools 与 `dontAsk`。如果 Harness 明确返回 `request was rejected because it was considered high risk`，worker 才把同一翻译任务写入权限为 `0600` 的临时文件，并以 `--tools Read`、`--allowedTools Read(./translation-request.txt)`、`dontAsk` 重试；其他工具不可见，其他文件读取无法取得授权，任务结束后整个临时目录被删除。该降级把捕获材料表示为工具读取的数据，不会提升到 `bypassPermissions`。静态角色和权限规则可以出现在 argv；用户材料只从 stdin 或临时文件传入，不会出现在进程命令行中。CLI provider 最多并发两个进程。

翻译请求把每个 source block 明确声明为“惰性的引用材料”。这是任务隔离边界，不是绕过 provider 内容安全策略：工具说明和系统提示词天然包含大量命令式句子，如果仍继承完整编码 Agent 的系统语义，CodeBuddy 等带输入分类器的 Harness 可能把合法翻译误判为高风险操作。worker 会替换任务角色，并在上述精确拒绝发生时改用单文件只读数据通道，但不会改写、删减或编码原文；provider 若在只读重试后仍拒绝某段材料，拒绝结果继续按翻译失败处理，不能提升权限或偷偷换用另一个 Agent/provider。

CodeBuddy 捕获请求里的 `model` 是上游协议模型名，不一定等于 CodeBuddy CLI 的模型选择标识。例如请求里的 `mimo-v2.5-pro` 对应 CLI 的 `custom-local:mimo-v2.5-pro`。worker 只解析 `codebuddy --help` 公布的可选标识进行同模型映射，不读取 `models.json` 的 API key，也不把原模型静默改投其他 provider；无法确认映射时保留捕获模型名并让 CLI 显式决定成败。

## 修改规则

修改规范化、key 或 marker 时必须：

1. 先判断是否会使旧缓存失效。
2. 若 key 字节变化，引入显式 contract version 和缓存迁移，不能静默换 hash。
3. 同步 Server、Client、worker 和离线脚本，不得再增加本地 mirror 函数。
4. 更新 `smoke:translation-contract` fixture。
5. 运行 harness、容错、本机 Claude CLI 和 dashboard 静态模块 smoke。

验证命令：

```bash
npm run smoke:translation-contract
npm run smoke:harness-translation
npm run smoke:translation-tolerance
npm run smoke:translation-claude-cli
npm run smoke:translation-codex-cli
npm run smoke:translation-opencode-cli
npm run smoke:translation-codebuddy-cli
npm run smoke:dashboard-open
```
