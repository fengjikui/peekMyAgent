#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderSafeMarkdown } from "../src/viewer/markdown.js";
import { buildSkillTranslationPayload } from "../src/viewer/skill-library-controller.js";
import { buildSkillCatalogView, buildSkillDocumentView } from "../src/viewer/skill-library-model.js";
import { renderSkillCatalog, renderSkillDocument } from "../src/viewer/skill-library-renderer.js";
import { translateUi } from "../src/viewer/ui-i18n.js";

const catalog = {
  skill_count: 4,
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
      location: "~/.codex/plugins/cache/openai-curated-remote/figma/2.0.17/skills/design",
      entry_file: "SKILL.md",
    },
    {
      id: "skill-c",
      name: "Design",
      description: "Build quiet interfaces.",
      source_kind: "codex_plugin",
      scope: "user",
      location: "~/.codex/plugins/cache/openai-curated/figma/11c74d6b/skills/design",
      entry_file: "SKILL.md",
    },
    {
      id: "skill-d",
      name: "artifact-template-project-tracker",
      description: "Create a project tracker.",
      source_kind: "codex_plugin",
      scope: "user",
      location: "~/.codex/plugins/cache/openai-curated-remote/openai-templates/0.1.1/skills/artifact-template-project-tracker",
      entry_file: "SKILL.md",
    },
  ],
};
const filtered = buildSkillCatalogView(catalog, { query: "evidence", selectedSkillId: "skill-a" });
assert.equal(filtered.visibleCount, 1);
assert.equal(filtered.groups[0].skills[0].selected, true);
const fullCatalogView = buildSkillCatalogView(catalog);
const pluginGroup = fullCatalogView.groups.find((group) => group.sourceKind === "codex_plugin");
assert.deepEqual(pluginGroup.collections.map((collection) => collection.label), ["figma", "openai-templates"]);
assert.equal(pluginGroup.collections[0].skills[0].variant, "2.0.17");
const collapsedCatalogView = buildSkillCatalogView(catalog, {
  collapsedCollectionKeys: [pluginGroup.collections[0].key],
});
assert.equal(collapsedCatalogView.groups[1].collections[0].collapsed, true);
const searchedCollapsedView = buildSkillCatalogView(catalog, {
  query: "quiet interfaces",
  collapsedCollectionKeys: [pluginGroup.collections[0].key],
});
assert.equal(searchedCollapsedView.groups[0].collections[0].collapsed, false);
const catalogHtml = renderSkillCatalog(fullCatalogView, dependencies());
assert.match(catalogHtml, /Audit &lt;script&gt;alert\(1\)&lt;\/script&gt;/);
assert.doesNotMatch(catalogHtml, /<script>/);
assert.match(catalogHtml, /Codex Plugins/);
assert.match(catalogHtml, /data-skill-library-collapse="group"/);
assert.match(catalogHtml, /data-skill-library-collapse="collection"/);
assert.match(catalogHtml, /openai-templates/);
assert.doesNotMatch(catalogHtml, /skill-library-item-description/);
assert.doesNotMatch(catalogHtml, /skill-library-item-location/);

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
assert.doesNotMatch(sourceHtml, /skill-library-document-header/);
assert.match(sourceHtml, /skill-library-document-toolbar[\s\S]*skill-library-document-status/);
assert.match(sourceHtml, /references\/guide\.md/);
assert.match(sourceHtml, /\.\/references\/guide\.md/);
assert.match(sourceHtml, /optgroup label="\.\/references\/"/);
assert.match(sourceHtml, /CodeBuddy Code/);
assert.match(sourceHtml, /title="CodeBuddy Code · 仅点击翻译时发送当前文件"/);
assert.match(sourceHtml, /data-skill-library-select-text/);
assert.match(sourceHtml, /data-skill-library-copy/);
assert.match(sourceHtml, /复制原文/);
assert.doesNotMatch(sourceHtml, /<img src=x/);
assert.match(sourceHtml, /&lt;img src=x onerror=alert\(1\)&gt;/);

const viewerHtml = fs.readFileSync(new URL("../src/viewer/index.html", import.meta.url), "utf8");
assert.match(viewerHtml, /skill-library-catalog-pane[\s\S]*skill-library-catalog-header[\s\S]*id="skillLibraryTitle"/);
assert.doesNotMatch(viewerHtml, /modal-header skill-library-modal-header/);

const translatedView = buildSkillDocumentView(detail, {
  mode: "translation",
  translatedText: "# 审计\n\n先看证据。",
  targetLanguageLabel: "中文（简体）",
  provider: "CodeBuddy Code",
});
const translatedHtml = renderSkillDocument(translatedView, dependencies());
assert.match(translatedHtml, /先看证据/);
assert.match(translatedHtml, /重新翻译/);
assert.match(translatedHtml, /复制译文/);
assert.equal(translatedView.displayText, "# 审计\n\n先看证据。");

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
assert.match(noProviderHtml, /data-skill-library-translate[^>]* disabled/);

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
