#!/usr/bin/env node
import assert from "node:assert/strict";
import { renderSafeMarkdown } from "../src/viewer/markdown.js";
import { buildSkillTranslationPayload } from "../src/viewer/skill-library-controller.js";
import { buildSkillCatalogView, buildSkillDocumentView } from "../src/viewer/skill-library-model.js";
import { renderSkillCatalog, renderSkillDocument } from "../src/viewer/skill-library-renderer.js";
import { translateUi } from "../src/viewer/ui-i18n.js";

const catalog = {
  skill_count: 2,
  warning_count: 0,
  truncated: false,
  skills: [
    {
      id: "skill-a",
      name: "Audit <script>alert(1)</script>",
      description: "Inspect evidence before conclusions.",
      source_kind: "shared",
      scope: "user",
      location: "~/.agents/skills/audit",
      entry_file: "SKILL.md",
    },
    {
      id: "skill-b",
      name: "Design",
      description: "Build quiet interfaces.",
      source_kind: "codex_plugin",
      scope: "user",
      location: "~/.codex/plugins/cache/design",
      entry_file: "SKILL.md",
    },
  ],
};
const filtered = buildSkillCatalogView(catalog, { query: "evidence", selectedSkillId: "skill-a" });
assert.equal(filtered.visibleCount, 1);
assert.equal(filtered.groups[0].skills[0].selected, true);
const catalogHtml = renderSkillCatalog(buildSkillCatalogView(catalog), dependencies());
assert.match(catalogHtml, /Audit &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
assert.doesNotMatch(catalogHtml, /<script>/);
assert.match(catalogHtml, /Codex Plugins/);

const detail = {
  skill: {
    ...catalog.skills[0],
    files: [
      { path: "SKILL.md", role: "instructions", language: "markdown", size_bytes: 24, readable: true },
      { path: "references/guide.md", role: "reference", language: "markdown", size_bytes: 18, readable: true },
    ],
  },
  document: {
    path: "SKILL.md",
    role: "instructions",
    language: "markdown",
    translation_kind: "skill_document",
    content: "# Audit\n\nNever trust <img src=x onerror=alert(1)>.",
  },
};
const sourceView = buildSkillDocumentView(detail, {
  mode: "source",
  targetLanguageLabel: "中文（简体）",
  provider: "CodeBuddy Code",
});
const sourceHtml = renderSkillDocument(sourceView, dependencies());
assert.match(sourceHtml, /references\/guide\.md/);
assert.match(sourceHtml, /CodeBuddy Code/);
assert.doesNotMatch(sourceHtml, /<img src=x/);
assert.match(sourceHtml, /&lt;img src=x onerror=alert\(1\)&gt;/);

const translatedView = buildSkillDocumentView(detail, {
  mode: "translation",
  translatedText: "# 审计\n\n先看证据。",
  targetLanguageLabel: "中文（简体）",
  provider: "CodeBuddy Code",
});
const translatedHtml = renderSkillDocument(translatedView, dependencies());
assert.match(translatedHtml, /先看证据/);
assert.match(translatedHtml, /重新翻译/);

const missingHtml = renderSkillDocument(
  buildSkillDocumentView(detail, { mode: "translation", targetLanguageLabel: "中文（简体）" }),
  dependencies(),
);
assert.match(missingHtml, /当前文件还没有译文/);

const noProviderHtml = renderSkillDocument(
  buildSkillDocumentView(detail, { targetLanguageLabel: "中文（简体）" }),
  dependencies(),
);
assert.match(noProviderHtml, /选择 Source 后翻译/);
assert.match(noProviderHtml, /不会另行猜测/);
assert.match(noProviderHtml, /data-skill-library-translate disabled/);

const payload = buildSkillTranslationPayload(detail, {
  agent: "CodeBuddy Code",
  sourceId: "live-codebuddy-code-example",
  requestId: "request-2",
  targetLanguage: "zh-CN",
}, { force: true });
assert.deepEqual(payload, {
  agent: "CodeBuddy Code",
  target_language: "zh-CN",
  concurrency: 1,
  materials: [{
    kind: "skill_document",
    source_text: detail.document.content,
    source_language: "en",
    metadata: {
      skill_name: detail.skill.name,
      path: "SKILL.md",
      source_kind: "shared",
    },
  }],
  force: true,
  source_id: "live-codebuddy-code-example",
  request_id: "request-2",
});
assert.throws(
  () => buildSkillTranslationPayload(detail, { targetLanguage: "zh-CN" }),
  /agent is required/,
);

console.log("Skill library view contract smoke passed");

function dependencies() {
  return {
    translate: (key, vars) => translateUi("zh-CN", key, vars),
    escapeHtml,
    renderMarkdown: renderSafeMarkdown,
  };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
