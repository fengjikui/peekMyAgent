import assert from "node:assert/strict";
import fs from "node:fs";
import { spawnSync } from "node:child_process";
import { childProcessSpawnConfig } from "../src/core/platform.mjs";

const packConfig = childProcessSpawnConfig("npm", ["pack", "--dry-run", "--json"]);
const result = spawnSync(packConfig.command, packConfig.args, {
  cwd: process.cwd(),
  encoding: "utf8",
  ...packConfig.options,
});

assert.equal(result.status, 0, result.stderr);
assert.doesNotMatch(
  result.stderr,
  /auto-corrected|invalid and removed/i,
  `npm must not rewrite or remove package metadata during publish:\n${result.stderr}`,
);
const packs = JSON.parse(result.stdout);
assert.equal(packs.length, 1);
const files = new Set(packs[0].files.map((file) => file.path));
const packageFiles = [...files].sort();
const packageJson = JSON.parse(fs.readFileSync("package.json", "utf8"));
const gitAttributes = fs.readFileSync(".gitattributes", "utf8");
assert.match(
  gitAttributes,
  /^\* text=auto eol=lf$/m,
  "repository text files must use LF so npm package metrics stay stable across platforms",
);
assert.match(packageJson.description || "", /agent|request|dashboard/i);
assert.ok(packageJson.keywords?.includes("agent"));
assert.ok(packageJson.keywords?.includes("observability"));
assert.equal(packageJson.repository?.type, "git");
assert.match(packageJson.repository?.url || "", /github\.com[:/]fengjikui\/peekMyAgent/i);
assert.match(packageJson.bugs?.url || "", /github\.com\/fengjikui\/peekMyAgent\/issues/i);
assert.match(packageJson.homepage || "", /github\.com\/fengjikui\/peekMyAgent/i);
assert.equal(packageJson.engines?.node, ">=24.0.0");
assert.notEqual(packageJson.private, true, "package must not be private before npm distribution");
assert.notEqual(packageJson.version, "0.0.0", "package must use a real release version before npm distribution");
assert.match(packageJson.version || "", /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/);
assert.equal(packageJson.publishConfig?.access, "public");
assert.equal(packageJson.publishConfig?.registry, "https://registry.npmjs.org/");
assert.equal(packageJson.bin?.peekmyagent, "bin/peekmyagent.mjs");
assert.equal(packageJson.bin?.pma, "bin/peekmyagent.mjs");

for (const required of [
  "CHANGELOG.md",
  "README.md",
  "package.json",
  "bin/peekmyagent.mjs",
  "src/viewer/server.mjs",
  "src/viewer/active-source-controller.js",
  "src/viewer/agent-composer-controller.js",
  "src/viewer/agent-composer-model.js",
  "src/viewer/agent-composer-renderer.js",
  "src/viewer/agent-graph-model.js",
  "src/viewer/agent-graph-renderer.js",
  "src/viewer/upstream-detail-model.js",
  "src/viewer/upstream-detail-renderer.js",
  "src/viewer/api-client.js",
  "src/viewer/client-store.js",
  "src/viewer/client.js",
  "src/viewer/language-preferences-controller.js",
  "src/viewer/markdown.js",
  "src/viewer/message-view-model.js",
  "src/viewer/messages-renderer.js",
  "src/viewer/metadata-renderer.js",
  "src/viewer/metadata-view-model.js",
  "src/viewer/pane-layout-controller.js",
  "src/viewer/pane-layout-model.js",
  "src/viewer/protocol-exchange-renderer.js",
  "src/viewer/protocol-exchange-view-model.js",
  "src/viewer/raw-inspector-controller.js",
  "src/viewer/raw-inspector-renderer.js",
  "src/viewer/raw-search-controller.js",
  "src/viewer/raw-search-model.js",
  "src/viewer/raw-view-model.js",
  "src/viewer/request-card-model.js",
  "src/viewer/request-card-renderer.js",
  "src/viewer/request-rail.js",
  "src/viewer/request-detail-cache.js",
  "src/viewer/source-timeline-controller.js",
  "src/viewer/timeline-entity-store.js",
  "src/viewer/session-navigator-controller.js",
  "src/viewer/session-navigator-model.js",
  "src/viewer/session-navigator-renderer.js",
  "src/viewer/skill-library-controller.js",
  "src/viewer/skill-library-model.js",
  "src/viewer/skill-library-renderer.js",
  "src/viewer/system-diff-model.js",
  "src/viewer/system-diff-renderer.js",
  "src/viewer/theme-controller.js",
  "src/viewer/tool-call-renderer.js",
  "src/viewer/tool-call-view-model.js",
  "src/viewer/translation-action-controller.js",
  "src/viewer/translation-action-model.js",
  "src/viewer/translation-cache-controller.js",
  "src/viewer/translation-generation-operation.js",
  "src/viewer/translation-language-catalog.js",
  "src/viewer/translation-renderer.js",
  "src/viewer/translation-view-model.js",
  "src/viewer/trace-timeline-controller.js",
  "src/viewer/trace-timeline-model.js",
  "src/viewer/trace-timeline-renderer.js",
  "src/viewer/ui-i18n.js",
  "src/viewer/turn-rail.js",
  "src/viewer/turn-story-model.js",
  "src/viewer/turn-story-renderer.js",
  "src/core/platform.mjs",
  "src/core/otel-events.mjs",
  "src/core/provenance.mjs",
  "src/core/source-identifiers.mjs",
  "src/adapters/codex-app-server-protocol.mjs",
  "src/adapters/codex-app-server-relay.mjs",
  "src/adapters/codex-desktop-discovery.mjs",
  "src/adapters/codex-desktop-installation.mjs",
  "src/adapters/codex-desktop-managed-session.mjs",
  "src/adapters/codex-desktop-session.mjs",
  "src/adapters/codebuddy-config.mjs",
  "src/adapters/codebuddy-model-config-hook.cjs",
  "src/server/http.mjs",
  "src/contracts/lazy-payload.mjs",
  "src/contracts/viewer-api.mjs",
  "src/server/lazy-payload-service.mjs",
  "src/server/viewer-router.mjs",
  "src/server/viewer-translation-adapter.mjs",
  "src/server/watch-runtime-service.mjs",
  "src/server/file-source-provider.mjs",
  "src/server/imported-trace-source-provider.mjs",
  "src/server/agent-send-service.mjs",
  "src/server/json-array-file-index.mjs",
  "src/server/live-source-provider.mjs",
  "src/server/otel-ingest-service.mjs",
  "src/server/codex-pending-capture-reader.mjs",
  "src/server/persisted-source-provider.mjs",
  "src/server/source-capture-reader.mjs",
  "src/server/source-lifecycle-service.mjs",
  "src/server/skill-library-service.mjs",
  "src/server/source-repository.mjs",
  "src/server/source-metadata.mjs",
  "src/server/source-text.mjs",
  "src/server/trace-bundle-service.mjs",
  "src/server/timeline-view-projector.mjs",
  "src/server/timeline-cursor-service.mjs",
  "src/server/timeline-page-assembler.mjs",
  "src/server/viewer-static-assets.mjs",
  "src/server/viewer-trace-projector.mjs",
  "src/trace/message-equivalence.mjs",
  "src/trace/capture-semantic-event.mjs",
  "src/trace/context-delta.mjs",
  "src/trace/content-parts.mjs",
  "src/trace/tool-call-semantics.mjs",
  "src/trace/evidence-profile.mjs",
  "src/trace/message-semantics.mjs",
  "src/trace/request-profile.mjs",
  "src/trace/request-attribution.mjs",
  "src/trace/request-composition.mjs",
  "src/trace/protocol-exchange.mjs",
  "src/trace/model-response-normalizer.mjs",
  "src/trace/turn-timeline.mjs",
  "src/trace/subagent-graph.mjs",
  "src/persistence/migrations/index.mjs",
  "src/persistence/migrations/runner.mjs",
  "src/persistence/repositories/sqlite-capture-read-repository.mjs",
  "src/translation/blocks.mjs",
  "src/translation/hash.mjs",
  "src/translation/materials.mjs",
  "src/translation/service.mjs",
  "integrations/claude-code/commands/peekmyagent.md",
  "integrations/openclaw/skills/peek-watch/SKILL.md",
  "scripts/extract-translation-materials.mjs",
  "scripts/translate-materials-zh.mjs",
]) {
  assert.ok(files.has(required), `expected ${required} in npm package`);
}

for (const excluded of [
  ".github/workflows/release-check.yml",
  ".github/ISSUE_TEMPLATE/bug_report.yml",
  ".github/pull_request_template.md",
  "CONTRIBUTING.md",
  "SECURITY.md",
  "scripts/release-check.mjs",
  "scripts/governance-smoke.mjs",
  "scripts/source-install-smoke.mjs",
  "scripts/source-uninstall-smoke.mjs",
  "scripts/global-install-smoke.mjs",
  "scripts/run-claude-wrapper-smoke.mjs",
  "scripts/install.mjs",
  "scripts/lib/source-script-common.mjs",
  "scripts/uninstall.mjs",
]) {
  assert.equal(files.has(excluded), false, `did not expect ${excluded} in npm package`);
}

const deniedPatterns = [
  /^docs\//,
  /^tmp\//,
  /^\.github\//,
  /^\.local\//,
  /^handovers?\//i,
  /(^|\/)(private|resume|memory|drafts?)(\/|$)/i,
  /(^|\/)\.env(?:\.|$)/,
  /\.(?:sqlite|db|jsonl|log|zip|tar|tgz|gz|mp4|mov|webm|gif|png|jpe?g)$/i,
];
const deniedFiles = packageFiles.filter((file) => deniedPatterns.some((pattern) => pattern.test(file)));
assert.deepEqual(deniedFiles, [], `npm package includes release-unsafe files: ${deniedFiles.join(", ")}`);

const allowedPatterns = [
  /^(?:CHANGELOG\.md|LICENSE|README\.md|README\.zh-CN\.md|package\.json)$/,
  /^bin\//,
  /^src\//,
  /^integrations\//,
  /^scripts\/(?:extract-translation-materials|translate-materials-zh)\.mjs$/,
];
const unexpectedFiles = packageFiles.filter((file) => !allowedPatterns.some((pattern) => pattern.test(file)));
assert.deepEqual(unexpectedFiles, [], `npm package includes files outside the release allowlist: ${unexpectedFiles.join(", ")}`);

const MAX_PACKAGE_ENTRIES = 162;
// These limits include direction-aware OpenAI/Anthropic Schema recognition,
// Protocol Exchange, OpenCode and CodeBuddy continuation identity, organized request
// generation metadata, the two explicitly required lazy-payload runtime
// modules, the generic child-process Observe bridge, and the required CodeBuddy
// models.json process-local route hook, corroborated CodeBuddy attribution, and
// conversation-wide child-branch ownership, and the installed Skills library's
// bounded server plus Viewer feature modules. The rounded limits retain about 1%
// growth headroom; the allowlist, denied patterns, and entry budget remain strict.
const MAX_PACKED_BYTES = 420_000;
const MAX_UNPACKED_BYTES = 1_840_000;
assert.ok(packs[0].entryCount <= MAX_PACKAGE_ENTRIES, `npm package contains too many files: ${packs[0].entryCount}/${MAX_PACKAGE_ENTRIES}`);
assert.ok(packs[0].size <= MAX_PACKED_BYTES, `npm package is too large when packed: ${packs[0].size}/${MAX_PACKED_BYTES} bytes`);
assert.ok(
  packs[0].unpackedSize <= MAX_UNPACKED_BYTES,
  `npm package is too large when unpacked: ${packs[0].unpackedSize}/${MAX_UNPACKED_BYTES} bytes`,
);

console.log("package smoke passed");
