import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { childProcessSpawnConfig } from "../src/core/platform.mjs";
import {
  resolveTranslationProtocol,
  selectCodeBuddyTranslationModel,
} from "../src/translation/provider-policy.mjs";
import { writeFakeNodeCommand } from "./lib/fake-node-command.mjs";

assert.equal(
  resolveTranslationProtocol({
    agent: "CodeBuddy Code",
    env: { ANTHROPIC_AUTH_TOKEN: "ambient-token-must-not-win" },
  }),
  "codebuddy-cli",
);
assert.equal(resolveTranslationProtocol({ agent: "Other", env: { PEEKMYAGENT_TRANSLATION_PROTOCOL: "codebuddy" } }), "codebuddy-cli");
assert.deepEqual(
  selectCodeBuddyTranslationModel({
    sourceModel: "mimo-v2.5-pro",
    cliHelp: "--model <model> Currently supported: (hy3, custom-local:mimo-v2.5-pro)",
    env: {},
  }),
  { model: "custom-local:mimo-v2.5-pro", source: "captured-request-config-slot" },
);

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "translate-codebuddy-"));
const invocationPath = path.join(tmp, "invocation.json");
const materialsPath = path.join(tmp, "materials.jsonl");
const cachePath = path.join(tmp, "zh-CN.json");
fs.mkdirSync(path.join(tmp, "bin"), { recursive: true });
const fakeCodeBuddy = writeFakeNodeCommand(
  path.join(tmp, "bin"),
  "codebuddy",
  `
import fs from "node:fs";
import path from "node:path";
if (process.argv.includes("--help")) {
  process.stdout.write("--model <model> Currently supported: (hy3, custom-local:mimo-v2.5-pro)\\n");
  process.exit(0);
}
let prompt = "";
for await (const chunk of process.stdin) prompt += chunk;
const args = process.argv.slice(2);
const toolsIndex = args.indexOf("--tools");
const tools = toolsIndex >= 0 ? args[toolsIndex + 1] : null;
const taskPath = path.join(process.cwd(), "translation-request.txt");
const taskPrompt = tools === "Read" && fs.existsSync(taskPath) ? fs.readFileSync(taskPath, "utf8") : prompt;
const hashes = [...taskPrompt.matchAll(/@@PEEK_SOURCE ([a-f0-9]{64})/g)].map((match) => match[1]);
const invocations = fs.existsSync(process.env.PEEK_FAKE_CODEBUDDY_INVOCATION)
  ? JSON.parse(fs.readFileSync(process.env.PEEK_FAKE_CODEBUDDY_INVOCATION, "utf8"))
  : [];
invocations.push({
  args: process.argv.slice(2),
  prompt,
  cwd: process.cwd(),
  task_prompt_has_source: taskPrompt.includes("@@PEEK_SOURCE"),
  task_source_count: hashes.length,
  task_file_mode: fs.existsSync(taskPath) ? fs.statSync(taskPath).mode & 0o777 : null,
});
fs.writeFileSync(process.env.PEEK_FAKE_CODEBUDDY_INVOCATION, JSON.stringify(invocations));
if (tools === "") {
  process.stdout.write("The request was rejected because it was considered high risk\\n");
  process.exit(0);
}
const systemPromptIndex = process.argv.indexOf("--system-prompt");
const systemPrompt = systemPromptIndex >= 0 ? process.argv[systemPromptIndex + 1] : "";
if (tools !== "Read" ||
    !taskPrompt.includes("Do not summarize or omit constraints") ||
    !systemPrompt.includes("translation engine, not a coding agent") ||
    !systemPrompt.includes("@@PEEK_SOURCE")) {
  process.stdout.write("The request was rejected because it was considered high risk\\n");
  process.exit(0);
}
process.stdout.write(hashes.map((hash) =>
  "@@PEEK_TRANSLATION " + hash + "\\nCodeBuddy译文\\n@@PEEK_END_TRANSLATION"
).join("\\n\\n") + "\\n");
`,
);
const hash = "c7".repeat(32);
const riskySystemPrompt = Array.from(
  { length: 180 },
  (_, index) => `## PMA_SYNTHETIC_SYSTEM_RULE_${index}\nPreserve this command-oriented documentation as quoted translation data.`,
).join("\n\n");
assert.ok(riskySystemPrompt.length > 12_000);
fs.writeFileSync(materialsPath, `${JSON.stringify({
  hash,
  id: hash,
  kind: "system_prompt",
  source_language: "en",
  source_text: riskySystemPrompt,
  metadata: {},
})}\n`);

const env = {
  ...process.env,
  PEEKMYAGENT_TRANSLATION_CODEBUDDY_BIN: fakeCodeBuddy.command_path,
  PEEK_FAKE_CODEBUDDY_INVOCATION: invocationPath,
  ANTHROPIC_AUTH_TOKEN: "ambient-token-must-not-win",
  ANTHROPIC_BASE_URL: "https://ambient.invalid",
};
for (const key of [
  "PEEKMYAGENT_TRANSLATION_PROTOCOL",
  "PEEKMYAGENT_TRANSLATION_MODEL",
  "PEEKMYAGENT_TRANSLATION_CODEBUDDY_MODEL",
]) delete env[key];

const result = await runTranslation(env);
let failed = false;
try {
  assert.equal(result.code, 0, result.stderr);
  const cache = JSON.parse(fs.readFileSync(cachePath, "utf8"));
  assert.equal(cache.provider?.type, "codebuddy-cli");
  assert.equal(cache.provider?.model, "custom-local:mimo-v2.5-pro");
  assert.equal(cache.provider?.model_source, "captured-request-config-slot");
  assert.equal(cache.provider?.reasoning_effort, "low");
  assert.match(cache.entries[hash]?.translated_text || "", /CodeBuddy译文/);
  assert.equal(cache.entries[hash]?.chunked, true);
  assert.ok(cache.entries[hash]?.chunk_count > 1);

  const invocations = JSON.parse(fs.readFileSync(invocationPath, "utf8"));
  assert.equal(invocations.length % 2, 0, "each direct high-risk request has one fallback request");
  assert.equal(
    invocations.filter((_, index) => index % 2 === 0).reduce((sum, invocation) => sum + invocation.task_source_count, 0),
    cache.entries[hash].chunk_count,
    "direct batches cover every system-prompt chunk",
  );
  const [direct, fallback] = invocations;
  assert.equal(direct.args[direct.args.indexOf("--model") + 1], "custom-local:mimo-v2.5-pro");
  assert.match(direct.args[direct.args.indexOf("--system-prompt") + 1], /translation engine, not a coding agent/);
  assert.equal(direct.args[direct.args.indexOf("--tools") + 1], "");
  assert.match(direct.prompt, /@@PEEK_SOURCE/);

  assert.equal(fallback.args[fallback.args.indexOf("--model") + 1], "custom-local:mimo-v2.5-pro");
  assert.match(fallback.args[fallback.args.indexOf("--system-prompt") + 1], /@@PEEK_SOURCE/);
  assert.equal(fallback.args[fallback.args.indexOf("--tools") + 1], "Read");
  assert.equal(fallback.args[fallback.args.indexOf("--allowedTools") + 1], "Read(./translation-request.txt)");
  assert.equal(fallback.args[fallback.args.indexOf("--permission-mode") + 1], "dontAsk");
  assert.equal(fallback.args[fallback.args.indexOf("--max-turns") + 1], "4");
  assert.equal(fallback.args[fallback.args.indexOf("--setting-sources") + 1], "user");
  assert.ok(fallback.args.includes("--no-session-persistence"));
  assert.ok(fallback.args.includes("--strict-mcp-config"));
  assert.match(path.basename(fallback.cwd), /^peek-translation-codebuddy-/);
  assert.equal(fallback.cwd, direct.cwd);
  assert.ok(!fallback.args.some((value) => value.includes("PMA_SYNTHETIC_SYSTEM_RULE")));
  assert.ok(!fallback.args.some((value) => value.includes(hash)));
  assert.doesNotMatch(fallback.prompt, /@@PEEK_SOURCE/);
  assert.equal(fallback.task_prompt_has_source, true);
  if (process.platform !== "win32") assert.equal(fallback.task_file_mode, 0o600);
  for (let index = 0; index < invocations.length; index += 2) {
    const directChunk = invocations[index];
    const fallbackChunk = invocations[index + 1];
    assert.equal(directChunk.args[directChunk.args.indexOf("--tools") + 1], "");
    assert.equal(fallbackChunk.args[fallbackChunk.args.indexOf("--tools") + 1], "Read");
    assert.equal(fallbackChunk.cwd, directChunk.cwd);
    assert.equal(fallbackChunk.task_prompt_has_source, true);
    assert.equal(fallbackChunk.task_source_count, directChunk.task_source_count);
    if (process.platform !== "win32") assert.equal(fallbackChunk.task_file_mode, 0o600);
  }
  assert.match(result.stderr, /scoped temporary Read file/);
  assert.doesNotMatch(`${result.stdout}\n${result.stderr}`, /ambient-token/);
  console.log("translation-codebuddy-cli smoke: OK (high-risk scoped-file fallback; dedicated role; captured model reuse)");
} catch (error) {
  failed = true;
  console.error("translation-codebuddy-cli smoke FAILED:", error.message);
} finally {
  fs.rmSync(tmp, { recursive: true, force: true });
}
process.exitCode = failed ? 1 : 0;

function runTranslation(runEnv) {
  return new Promise((resolve, reject) => {
    const spawnConfig = childProcessSpawnConfig(process.execPath, [
      "scripts/translate-materials-zh.mjs",
      "--materials", materialsPath,
      "--cache", cachePath,
      "--agent", "CodeBuddy Code",
      "--source-model", "mimo-v2.5-pro",
    ], { env: runEnv });
    const child = spawn(spawnConfig.command, spawnConfig.args, {
      cwd: process.cwd(),
      env: runEnv,
      ...spawnConfig.options,
    });
    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("CodeBuddy translation smoke timed out"));
    }, 20_000);
    child.stdout.on("data", (chunk) => (stdout += chunk));
    child.stderr.on("data", (chunk) => (stderr += chunk));
    child.on("close", (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}
