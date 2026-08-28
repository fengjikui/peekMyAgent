

# peekMyAgent

[中文 README](README.zh-CN.md) · [Interactive demos](https://fengjikui.github.io/peekMyAgent/) · [Chinese five-minute quick start](docs/quick-start.zh-CN.md) · [Chinese user guide](docs/user-guide.md)

peekMyAgent is a local-first dashboard for inspecting what coding agents send to model providers.

It helps you understand how tools such as Claude Code, Codex, OpenCode, and OpenClaw assemble system prompts, user messages, tool definitions, tool results, history, model parameters, and raw request bodies before they reach the remote model.

peekMyAgent is not meant to "steal hidden prompts". It is an observability tool for your own local agent sessions, in environments where you explicitly choose to record and inspect the traffic.

## Visual Overview

[![Trace one user request through tool results, the final answer, and the native protocol](assets/demo/source/quickstart/recording/review-1024/03-overview.jpg)](https://fengjikui.github.io/peekMyAgent/?chapter=quickstart)

The static cover opens the public ten-chapter HTML player with pause, seek, scene navigation, subtitle controls, and fullscreen. GitHub READMEs do not run embedded players, so this page no longer relies on a long looping GIF; see the [Chinese five-minute quick start](docs/quick-start.zh-CN.md), [storyboard player guide](assets/demo/storyboard/README.md), and [visual production guide](docs/visual-usage-guide.zh-CN.md) for the deterministic Source and privacy boundary.

## What You Can Do Today

- Open a local dashboard at `http://127.0.0.1:43110`.
- Start Claude Code through `pma claude ...` and capture its model requests.
- Use the native Codex Desktop UI with managed exact Responses capture on supported macOS builds, fall back explicitly to zero-copy rollout observation, or start Codex CLI behind the exact proxy.
- Start OpenCode through `pma opencode ...` and capture only that CLI/TUI process through an exact, reversible proxy overlay.
- Start OpenClaw through `pma openclaw ...` and capture its model requests.
- Switch the sidebar's observed Agent so Codex, Claude Code, OpenCode, OpenClaw, and imported traces stay separate.
- Inspect requests as a timeline with user input, system summaries, tools, tool calls, tool results, responses, token usage, and raw JSON.
- Inspect a provider-first Protocol Exchange for OpenAI Responses/Chat, Anthropic Messages, and Google GenerateContent, with ordered instructions, messages, tool stages, calls/results, reasoning, responses, and links back to Raw evidence.
- Expand recursively nested `namespace` tool catalogs into qualified callable leaves such as `collaboration.followup_task`; namespace containers remain visible structure and are not counted as callable tools.
- Inspect Claude Code subagent traffic and group child-agent requests.
- Open the dashboard from inside Claude Code with `/peekmyagent`.
- Pause, resume, stop, or clear a current recording from Claude Code slash commands.
- Send a message to a watched Agent directly from the dashboard.

## Requirements

- macOS, Windows, or Linux.
- Node.js 24 or newer. peekMyAgent currently uses Node's built-in `node:sqlite` runtime for its local store.
- Claude Code, Codex, OpenCode, and/or OpenClaw already installed and working for the integration you want to use.
- Your model provider configuration should already work in the terminal where you run the Agent.

If `claude` does not work by itself, fix that first:

```bash
claude --version
claude -p --output-format text "Reply OK"
```

## Install

Install the public alpha globally from npm:

```bash
npm install --global peekmyagent@next
```

This installs both `pma` and `peekmyagent`; the examples use the shorter `pma` command. Verify the installation:

```bash
pma doctor
pma --help
```

Run the same npm command again to update to the newest public alpha. After the first stable release, `npm install --global peekmyagent` will install and update the stable channel.

If your npm client uses a mirror that has not synchronized the package yet, target the official registry explicitly:

```bash
npm install --global peekmyagent@next --registry=https://registry.npmjs.org/
```

### Install From Source

Contributors can clone the repository and run the source installer:

```bash
git clone https://github.com/fengjikui/peekMyAgent.git
cd peekMyAgent
node scripts/install.mjs
```

The source installer runs:

```bash
npm install
npm install -g .
pma doctor
```

To preview the source-install plan without changing your machine:

```bash
node scripts/install.mjs --dry-run
```

For active development, `npm link` is still available. You can also run the CLI without installing it globally:

```bash
node bin/peekmyagent.mjs --help
```

All examples below use `pma`. The full `peekmyagent` command remains available and behaves the same.

## Observe Your Own Harness

If a custom Harness already reads an OpenAI- or Anthropic-compatible base URL from an environment variable, PMA can capture it without a Harness-specific adapter:

```bash
# OPENAI_BASE_URL should contain the real upstream URL, commonly ending in /v1.
pma observe --name my-agent --base-url-env OPENAI_BASE_URL -- my-agent run

# Anthropic-compatible example.
pma observe --name my-agent --base-url-env ANTHROPIC_BASE_URL -- python agent.py
```

`pma observe` reads the original URL before launch, creates a fresh exact-capture watch, and overrides only the named variable in the child process. API-key variables, authentication headers, stdin/stdout, signals, and the child exit code are preserved. The original base path is retained, so an OpenAI `/v1` URL still forwards `/responses` to `/v1/responses`. PMA prints a direct Trace link but omits all child arguments from its own startup output.

Use `--conversation-id <id>` to attach a stable non-secret test identity, or `--target-base-url <url>` when the named environment variable is intentionally unset. Upstream URLs containing credentials, query parameters, or fragments are rejected.

This generic bridge auto-detects and organizes OpenAI Responses/Chat and Anthropic Messages fields. It does not infer private Harness behavior such as permission policy, commands, compaction, or parent/child Agent relationships; those require a fixture-backed adapter. If the Harness cannot override its base URL per process, follow the [new Harness adaptation playbook](docs/new-harness-adaptation-playbook.md) instead.

## Quick Start With Claude Code

Open the dashboard:

```bash
pma open
```

Start Claude Code through peekMyAgent:

```bash
cd <your-project>
pma claude
```

Then use Claude Code normally. Captured requests will appear in the dashboard.

Claude Code capture uses `auto` mode by default: peekMyAgent uses proxy capture when Claude Code has a configurable upstream base URL, and falls back to OTel raw-body capture for subscription/OAuth sessions. Advanced users can force a mode with `pma --proxy claude ...`, `pma --otel claude ...`, or `pma --capture otel claude ...`.

If you intentionally want to run Claude Code with permission prompts disabled, put Claude Code's flag after `claude`:

```bash
pma claude --dangerously-skip-permissions
```

Use this only in repositories you trust. The flag belongs to Claude Code, not peekMyAgent, and it bypasses Claude Code's normal permission checks.

To open the dashboard again later:

```bash
pma open
```

To print the dashboard URL without opening a browser:

```bash
pma open --print
```

Check the local installation and resolved cross-platform paths:

```bash
pma doctor
pma doctor --json
```

The dashboard runs locally by default:

```text
http://127.0.0.1:43110
```

## Quick Start With Codex

From the project you want to inspect, start Codex behind a one-process exact proxy:

```bash
cd <your-project>
pma codex
```

Send messages in the Codex TUI in that terminal. The dashboard shows the verbatim request/response, tool schemas, calls, and results. PMA does not edit `~/.codex/config.toml` or depend on a persisted rollout.

Pass ordinary Codex arguments directly:

```bash
pma codex resume --last
pma codex exec "Inspect this repository"
pma codex --dangerously-bypass-approvals-and-sandbox
```

The last command bypasses approvals and sandboxing; use it only in a trusted isolated environment. In Codex CLI, `-c` means config override, not continue.

Codex CLI's uppercase `-C <dir>` / `--cd <dir>` selects its working root. It is unrelated to permissions or conversation resume. Claude Code, OpenCode, and CodeBuddy instead use lowercase `-c` / `--continue` for their most recent conversation; omit it when starting a fresh session.

To keep the native Codex Desktop interaction surface and inspect the exact wire request on a supported macOS build, run this command from an **external Terminal**:

```bash
cd <your-project>
pma codex desktop
```

If Codex Desktop is already running, PMA explains that active tasks will stop and asks before one graceful restart. It then starts the embedded, version-matched Codex App Server and injects a temporary capture-provider definition only into the first new thread created in the current workspace. The App Server's global configuration and every other Desktop thread remain untouched. PMA reuses the existing Codex/ChatGPT login in memory and does not rewrite `~/.codex/config.toml`, install a certificate, or persist authentication values.

Do not start the restart flow from a Terminal embedded in the Codex Desktop task being captured. PMA detects that self-interruption case and refuses it. To pre-approve the restart in a script, use `pma codex desktop --capture exact --restart`.

Use semantic rollout observation when you do not want to restart or when managed exact capture is unavailable on the host:

```bash
pma codex desktop --capture rollout
pma codex desktop -c
pma codex desktop --select
```

`desktop -c` observes the current directory's latest session, while `--select` lists selectable sessions from that directory; `--resume` and `--list` remain advanced history tools. Rollout mode is read-only semantic evidence, not a complete wire request, and PMA does not copy rollout text into SQLite. `pma codex capture -- ...` remains a compatibility alias for exact Codex CLI capture.

To capture an existing Desktop session exactly, select it explicitly and open that conversation after the managed restart so Codex cold-resumes it through the capture provider:

```bash
pma codex desktop --resume <thread-id> --capture exact
pma codex desktop --select --capture exact
```

An already loaded thread cannot switch provider in place. PMA reports whether the selected thread was actually cold-resumed and routed; it never labels an untouched thread as exact capture.

## Quick Start With OpenCode

From the project you want to inspect, start OpenCode behind a process-local exact proxy:

```bash
cd <your-project>
pma opencode
```

Continue using the native OpenCode TUI in that terminal. PMA preserves OpenCode's normal stdin/stdout and passes its arguments through:

```bash
pma opencode --continue
pma opencode --session <session-id>
pma opencode --model <provider/model>
```

PMA only overrides the wrapped process's `baseURL`; it does not change config, read `auth.json`, or capture other sessions. An explicit `baseURL` is required.

For `-c/--continue` and `-s/--session`, PMA resolves OpenCode's public session identity and offers to append to the matching existing recording. Press Enter to reuse it, choose option 2 for a separate recording, or use `pma --reuse opencode -c` to skip the prompt. `--fork` always starts a new recording because OpenCode creates a new session identity.

## Quick Start With CodeBuddy Code

Install CodeBuddy and provide its upstream credential in the shell. PMA deliberately does not read or copy OpenCode authentication:

```bash
npm install -g @tencent-ai/codebuddy-code
export CODEBUDDY_API_KEY='<your-provider-key>'
cd <your-project>
pma codebuddy
```

By default PMA maps CodeBuddy's main, lite, reasoning, and subagent model slots to the current OpenCode model and OpenAI-compatible endpoint. Only the wrapped CodeBuddy process receives the proxy and model environment overrides; user configuration files remain unchanged.

```bash
pma codebuddy --continue
pma --reuse codebuddy --continue
pma codebuddy --resume <session-id>
```

The current adapter is verified against CodeBuddy 2.130.0 and OpenAI Chat Completions. See the [CodeBuddy adaptation evidence](docs/codebuddy-code-adaptation-plan.md) for exact scope and limitations.

## Full-Permission Modes

These switches and settings belong to the underlying harness. PMA passes them through or uses the named isolated OpenClaw profile; it does not grant itself additional permissions.

Codex CLI can skip both approvals and its sandbox for one captured process:

```bash
pma codex --dangerously-bypass-approvals-and-sandbox
```

Claude Code can bypass its permission checks for one captured process:

```bash
pma claude --dangerously-skip-permissions
```

CodeBuddy Code can bypass its permission checks for one captured process:

```bash
pma codebuddy --dangerously-skip-permissions
```

OpenCode can auto-approve requests that would otherwise ask:

```bash
pma opencode --auto
```

`--auto` does not override an explicit `deny`. If you intentionally need all OpenCode permissions allowed, put this in the trusted project's `opencode.json`, then run `pma opencode`:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "permission": "allow"
}
```

OpenClaw uses PMA's isolated `peekmyagent` profile. Run and exit `pma openclaw chat` once so PMA can initialize that profile, then remove the tool-profile restriction and select OpenClaw's synchronized no-prompt host-exec preset:

```bash
openclaw --profile peekmyagent config set tools.profile full
openclaw --profile peekmyagent exec-policy preset yolo
pma openclaw chat
```

Managed settings, explicit `deny` rules, or per-agent policies can still restrict OpenCode and OpenClaw. Codex Desktop permissions are selected in the Desktop UI and are not changed by the Codex CLI flag.

All of these modes can let an Agent modify files, execute commands, access configured tools, or send network requests without a confirmation prompt. Use them only in a trusted project, preferably inside an externally isolated or disposable environment.

## Resume A Claude Code Session

Resume a specific Claude Code session:

```bash
pma claude -r <session-id>
```

Continue the last Claude Code session:

```bash
pma claude -c
```

When Claude Code uses `-c/--continue` or `-r/--resume`, peekMyAgent may find an existing recording for the same project/session. In an interactive terminal it asks whether to reuse that recording or create a new one. Pressing Enter accepts option 1 and continues writing to the same recording in both proxy and OTel capture modes; choose option 2 when a separate recording is intentional.

Use these flags to choose explicitly:

```bash
pma --reuse claude -c
pma --ask claude -r <session-id>
```

## Install Claude Code Slash Commands

Install the Claude Code skill and slash-command templates:

```bash
pma install-claude-skill --commands
```

This installs:

- `~/.claude/skills/peekmyagent-control/SKILL.md`
- `~/.claude/commands/peekmyagent.md`
- `~/.claude/commands/peekmyagent-status.md`
- `~/.claude/commands/peekmyagent-pause.md`
- `~/.claude/commands/peekmyagent-resume.md`
- `~/.claude/commands/peekmyagent-stop.md`
- `~/.claude/commands/peekmyagent-clear.md`

Inside Claude Code you can then run:

```text
/peekmyagent
/peekmyagent-status
/peekmyagent-pause
/peekmyagent-resume
/peekmyagent-stop
/peekmyagent-clear
```

Command meaning:

- `/peekmyagent`: open or print the dashboard URL.
- `/peekmyagent-status`: associate the current Claude Code session with the dashboard and print capture instructions.
- `/peekmyagent-pause`: keep forwarding requests but stop saving request bodies.
- `/peekmyagent-resume`: resume saving request bodies.
- `/peekmyagent-stop`: stop the current recording and keep existing captures.
- `/peekmyagent-clear`: stop and remove the current recording from the dashboard list.

Important: slash commands cannot retroactively change the environment of an already-running Claude Code process. For exact provider request capture, start or resume Claude Code through `pma claude ...`.

## Clear Or Uninstall

Shrink older stored traces without deleting sessions. This removes duplicate full raw request bodies when the same request can be reconstructed from block-cache blobs, then compacts the SQLite file:

```bash
pma compact
```

`pma compact` briefly stops the local dashboard daemon to avoid concurrent writes. The dashboard can be opened again with `pma open`.

Stop the local dashboard daemon without deleting captured sessions:

```bash
pma shutdown
```

Remove stored captured sessions after stopping the local daemon:

```bash
pma clear --all-sessions
```

Uninstall the `pma` / `peekmyagent` CLI, remove peekMyAgent-installed Claude Code helpers, and stop the daemon while keeping local capture data:

```bash
pma uninstall --keep-data
```

Uninstall the CLI, remove helpers, and delete peekMyAgent-owned local state:

```bash
pma uninstall --remove-data
```

If you installed from a cloned source tree, you can run the source uninstaller from that clone. It performs the same cleanup and then removes the global npm link:

```bash
node scripts/uninstall.mjs --keep-data
node scripts/uninstall.mjs --remove-data
```

`uninstall` removes the global CLI plus peekMyAgent-owned helpers and data. `--remove-data` deletes known peekMyAgent files such as the session store, viewer registry, IDE integration registry, and translation cache; it only removes the state directory when it becomes empty. It does not rewrite Agent provider configuration; future global proxy takeover adapters must provide their own explicit restore flow.

## Dashboard Layout

The dashboard has three main areas:

- Left sidebar: projects, sessions, live watches, and evidence packages.
- Center timeline: user inputs, Agent requests, assistant responses, tool calls, tool results, subagent flow, token usage, and collapsible summaries.
- Right raw panel: the original captured JSON body and normalized sections.

Useful buttons:

- `Skills`: browse locally installed Skill instructions and related text resources; files load on demand, and only an explicit translation action sends the current file to the active Source's Agent/provider.
- `展开上行`: show the full upstream request area for one request.
- `System`: inspect system prompt blocks.
- `Tools`: inspect callable-leaf descriptions and schemas; nested namespace containers remain visible as hierarchy instead of appearing as zero-parameter tools.
- `Protocol`: inspect the provider-native request/response sequence and `declared` / `added` / `loaded` tool stages, with each item linked back to its Raw evidence.
- `Tool calls`: inspect tool calls sent by the model.
- `Tool results`: inspect tool results returned to the model.
- `Response`: inspect captured model responses.
- `Raw`: inspect the original captured JSON.

Large tool results and image inputs appear as compact size/MIME/hash placeholders inside request detail. They are fetched from the loopback Viewer only after an explicit click; supported raster base64 images can then be restored in place.

Raw remains the source of truth. The Protocol view organizes captured facts without rewriting one provider into another or inferring protocol semantics from the Agent name.

If the source is a live Claude Code or OpenClaw watch, the bottom composer can send a message to the watched Agent:

- Press `Enter` to send.
- Press `Shift + Enter` for a new line.

## OpenClaw

Start OpenClaw through peekMyAgent:

```bash
pma openclaw agent --session-key agent:main:my-session --message "hello"
```

If no OpenClaw subcommand is passed, peekMyAgent runs:

```bash
openclaw --profile peekmyagent chat
```

OpenClaw integration uses an isolated `peekmyagent` profile instead of patching your main profile directly.

For more details, see [docs/openclaw-profile-watch.md](docs/openclaw-profile-watch.md).

## Demo Viewer

You can open built-in evidence packages without running a real Agent:

```bash
npm run demo:view
```

This command runs the default `openclaw-subagent` demo.

Or choose a specific demo:

```bash
node bin/peekmyagent.mjs dev view --demo openclaw-subagent --open
node bin/peekmyagent.mjs dev view --demo openclaw-multiturn --open
node bin/peekmyagent.mjs dev view --demo claude-subagent --open
node bin/peekmyagent.mjs dev view --demo claude-proxy-resume --open
```

This is useful for demos, screenshots, and UI review.

## Privacy And Safety

peekMyAgent is local-first, but captured data can still be sensitive.

Captured requests may include:

- User messages.
- System prompts and developer instructions.
- Tool descriptions and tool schemas.
- Tool results.
- File paths.
- Project context.
- Model parameters.
- Raw provider request bodies.

Recommendations:

- Start with a non-sensitive project when trying the tool.
- Do not share dashboard screenshots that include private code, secrets, or proprietary prompts.
- Exported Trace bundles are sanitized for common token/API-key patterns by default, but they can still include private prompts, code snippets, file paths, or tool output. Review exported files before sharing.
- Do not expose the local dashboard to the public internet.
- Use `/peekmyagent-pause` before entering sensitive content.
- Use `/peekmyagent-clear` when a recording should be removed from the local dashboard list.

## Troubleshooting

### `peekmyagent` command not found

Run this in the repository:

```bash
node scripts/install.mjs
```

Or use the direct path:

```bash
node /path/to/peekMyAgent/bin/peekmyagent.mjs open
```

### Port 43110 is already in use

First check what is already listening:

```bash
pma doctor
```

If it is your peekMyAgent daemon, restart it:

```bash
pma restart --print --no-open
```

If another app owns the port, either stop that app yourself or choose another port with `PEEKMYAGENT_DAEMON_PORT`.

### Claude Code says the selected model cannot be used

First verify Claude Code without peekMyAgent:

```bash
claude -p --output-format text "Reply OK"
```

If this fails, fix the provider/model configuration first.

If it works in your shell but fails from the dashboard composer, restart peekMyAgent from the same shell environment where your provider variables are available:

```bash
pma restart --print --no-open
```

On macOS/Linux, reload your shell profile first if your provider variables live there. On Windows, restart PowerShell or set the variables in that PowerShell session before running `pma restart`.

Then start Claude Code through the wrapper again:

```bash
pma claude -c
```

### Slash commands show a session but no new requests are captured

This usually means Claude Code was already running before peekMyAgent configured the provider base URL.

For exact capture, exit Claude Code and restart through peekMyAgent:

```bash
pma claude -r <session-id>
```

### Subagent requests look different from normal requests

Claude Code subagents can create child-agent requests with their own internal identifiers. peekMyAgent uses available request headers and trace hints to group those requests, but provider/model compatibility can still affect whether subagent calls succeed.

## Development Checks

Core release gate:

```bash
npm run release:check
```

Maintainers should follow the [release manual](docs/releasing.md) for one candidate-tree three-platform gate, exact-tag integrity checks, and npm OIDC trusted publishing.

Platform-specific release gates:

```bash
npm run release:check:linux
npm run release:check:macos
npm run release:check:windows
```

To print platform gates from another platform:

```bash
npm run release:check:linux:list
npm run release:check:macos:list
npm run release:check:windows:list
```

Useful deterministic smoke tests for focused local debugging:

```bash
npm run smoke:cli
npm run smoke:dashboard-open
npm run smoke:agent-send
npm run smoke:daemon-claude
npm run smoke:run-claude
npm run smoke:agent-trace-view
npm run smoke:timeline-display
```

Smoke tests that need real Claude Code, OpenCode, OpenClaw, Codex, provider access, or local credentials are listed separately in the [manual integration smoke matrix](docs/manual-integration-smoke-matrix.md). They are useful before a release, but they are not part of the deterministic release gate.

Run a syntax check on the dashboard client:

```bash
node --check src/viewer/client.js
```

## More Documentation

- [User guide](docs/user-guide.md)
- [Visual usage guide](docs/visual-usage-guide.zh-CN.md)
- [Current architecture](docs/architecture.md)
- [Protocol Exchange and recursive tool-catalog contract](docs/protocol-exchange-contract.md)
- [Field-level lazy payload contract](docs/lazy-payload-contract.md)
- [Refactoring roadmap](docs/refactoring-roadmap.md)
- [Roadmap](docs/roadmap.md)
- [Privacy and retention strategy](docs/privacy-retention-strategy.md)
- [Security and performance audit notes](docs/security-performance-audit.md)
- [Manual integration smoke matrix](docs/manual-integration-smoke-matrix.md)
- [Claude Code current-session control](docs/claude-code-current-session-control.md)
- [OpenCode CLI adaptation plan and evidence](docs/opencode-cli-adaptation-plan.md)
- [CodeBuddy Code adaptation plan and evidence](docs/codebuddy-code-adaptation-plan.md)
- [Agent observability product learnings](docs/agent-observability-product-notes.md)
- [OpenClaw profile watch](docs/openclaw-profile-watch.md)
