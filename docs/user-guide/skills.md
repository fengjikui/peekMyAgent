# 阅读本机 Skill，并看懂它在轨迹中的加载

Skill 和工具解决的不是同一个问题。工具提供可执行能力，例如读取文件或运行命令；Skill 提供一组按需加载的工作方法，告诉 Agent 在某类任务中应该怎样使用这些能力。PMA 既可以把本机已安装的 Skill 当作独立资料库阅读，也可以把“可发现信息、加载动作、完整正文、后续工具调用”放回同一条请求链中核对。

## 先从 Skills 库直接阅读

点击 Viewer 左栏底部的 `Skills`。PMA 会扫描当前项目和当前用户可发现的 Claude、Codex、OpenCode 与共享 Skill 目录，但目录阶段只读取 `SKILL.md` 的名称和简短说明，不加载完整正文。库标题、数量、搜索和分类都在左栏；右侧只保留一行文件、语言、翻译与复制工具，正文获得其余空间。左侧先按项目/用户与来源折叠；Codex Plugins 还会按插件包名继续分组。同名 Skill 来自多个插件缓存版本时，列表只补充精简的版本号，完整来源保留在条目说明中，不再反复占用阅读空间。搜索会临时展开所有匹配分组。

选择一个 Skill 后，Viewer 才会读取它的 `SKILL.md`。顶部文件选择器会用 `./references/guide.md` 这样的 Skill 内相对路径列出安全可读的 `references/`、`templates/`、`examples/`、`scripts/` 和其他文本资源，因此同名文件仍能明确区分所在目录。选择某个文件只读取该文件，不会执行脚本，也不会修改本地内容。

`原文` 与 `译文` 可以随时切换，阅读工具栏可以全选当前正文，并按当前模式复制原文或译文。打开文档本身不会调用模型；只有点击 `翻译为…` 时，当前文件正文才会发送给当前 Source 已识别的 Agent/provider，并写入现有的本地翻译缓存。PMA 不会因为系统里恰好存在另一套凭据而替换已识别的 provider。如果当前没有可用 Source，应先捕获或打开一条能够正常调用模型的 Source，再发起翻译。

为避免把 Skills 库变成任意文件浏览器，PMA 不跟随符号链接，不显示隐藏文件、凭据类文件或二进制文件，并对目录深度、文件数量和单文件大小设置上限。Codex plugin cache 中同时存在多个缓存版本时，它们可能分别显示；列表中的来源与相对位置用来区分这些副本。

Skills 库回答的是“本机有什么、文件写了什么”。下面的轨迹检查回答的是“某次 Agent 运行实际看到了什么、何时加载、之后做了什么”。本机文件不能替代已捕获的协议证据。

## 再从轨迹理解真实加载

本章使用 Claude Code 2.1.220 的真实 CLI，通过 PMA Capture Proxy 连接确定性本地 Anthropic Messages 假上游。项目、Skill、模型回复和文件内容都是公开虚构数据；这组证据验证的是 Claude Code 的请求组装与 PMA 的观察能力，不代表真实远端模型质量，也不保证后续版本永远保持相同的 wire shape。

## 先建立四层模型

一次 Skill 使用可以分成四层：

1. **发现**：模型先看到 Skill 名称和简短 description，知道什么时候可以使用它；
2. **选择**：模型或用户触发通用 `Skill` 工具，并传入具体 Skill 名称；
3. **加载**：Harness 把加载回执与完整 Skill 正文放进后续模型请求；
4. **执行**：正文指导模型继续调用 `Read`、`Bash` 或其他普通工具，真正访问本地资源。

Skill 正文本身不会读取文件。它提供流程知识，真正的本地动作仍由 Harness 执行工具。

## 第一次请求：先看到 description

在 Request 1 打开 `详情`，进入 `System`，搜索 `project-summary`。当前真实轨迹中，System 的可用 Skill 清单包含名称和一行 description，但完整步骤尚未进入这里。

![在 System 中找到 Skill 名称和 description](../../assets/demo/source/claude-skill/recording/real-cli/review-1920/02e-skill-description.jpg)

再进入 `Tools`。这次请求声明了一个通用 `Skill` 工具和 `Read` 等普通工具，没有为 `project-summary` 额外生成一个同名专用工具。模型随后返回：

```json
{
  "name": "Skill",
  "input": {
    "skill": "project-summary"
  }
}
```

这只证明本例选择了 `project-summary`。由于用户明确要求使用这个 Skill，本轨迹不用于证明模型能够自主选中它。

## 第二次请求：完整正文按需进入

点击 Request 2 的 `详情`，在 `完整请求` 中搜索 `Base directory for this skill`。当前轨迹把两块内容放在同一条 user message 中：

1. `content[0]` 是与上一次调用匹配的 `tool_result`，内容为加载回执；
2. `content[1]` 是渲染后的完整 Skill 正文，包含目录、标题和具体步骤。

![在 Raw 中定位按需加载的完整 Skill 正文](../../assets/demo/source/claude-skill/recording/real-cli/review-1920/06c-skill-body.jpg)

PMA 会把这一请求整理为 Skill / Harness 注入，同时保留底层 user role、content block 顺序和来源 Request。整理视图用于快速理解，精确事实仍以协议视图与 Raw 为准。

## 用协议视图核对原生顺序

切到 Request 2 的 `协议视图`，可以直接核对 Anthropic Messages 顺序：前一条 assistant content 中出现 `tool_use`，后一条 user message 先携带匹配的 `tool_result`，再携带 Skill 正文文本。

![在协议视图中核对 Skill 调用、回执和正文顺序](../../assets/demo/source/claude-skill/recording/real-cli/review-1920/07c-protocol-order.jpg)

本例中可核对的路径是：

```text
$.messages[2].content[1]  assistant / tool_use / Skill
$.messages[3].content[0]  user / tool_result
$.messages[3].content[1]  user / Skill 正文文本
```

如果你在开发自有 Harness，这里最值得检查的是 tool use id 是否匹配、角色是否正确、正文与回执是否按预期进入同一次请求，以及 adapter 的整理有没有改变原始顺序。

## 正文之后仍要看普通工具闭环

加载完成后，模型依据 Skill 正文发起独立的 `Read` 调用。Claude Code 执行读取，再把匹配的 tool result 放进 Request 3；固定假上游最后按照 Skill 要求返回三条摘要。

因此不要只在时间线看到“Skill 已加载”就结束检查。继续确认：

1. Skill 正文要求了什么；
2. 后续到底调用了哪个工具和哪些参数；
3. 工具结果是否真实回到模型；
4. 最终回答是否同时符合 Skill 约束和文件证据。

工具调用的通用检查方法见[看懂工具调用、工具结果与迟到回传](tools-results.md)，完整字段检查见[查看原始协议与调试异常](protocol-raw.md)。

## 生命周期边界

这条轨迹只证明 Claude Code 2.1.220 在一次明确触发中的可见行为。不要据此写成：

- 所有 Harness 都用相同方式发现和加载 Skill；
- Skill 正文永远只加载一次；
- 压缩、恢复或子 Agent 一定继承相同正文；
- PMA 负责发现、加载或执行 Skill。

PMA 负责观察和关联已捕获证据。不同版本、压缩阶段和子 Agent 配置仍应重新查看实际请求。

## 本章复核清单

- System 中的名称和 description 是否真的存在；
- Tools 中是通用 `Skill` 入口，还是某个专用工具；
- 模型或用户实际选择了哪个 Skill；
- 加载回执、完整正文的 role、顺序和字段路径是什么；
- 正文之后的普通工具是否真实执行并回传；
- 最终回答是否同时遵守 Skill 与工具证据；
- 结论是否限制在当前 Harness、版本和 Capture 范围内。
