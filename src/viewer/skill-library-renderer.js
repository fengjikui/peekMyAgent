import {
  skillFileRoleLabelKey,
  skillScopeLabelKey,
  skillSourceLabelKey,
} from "./skill-library-model.js";

export function renderSkillCatalog(view, { translate, escapeHtml }) {
  const t = requiredFunction(translate, "translate");
  const escape = requiredFunction(escapeHtml, "escapeHtml");
  if (view.loading) return `<div class="skill-library-loading">${escape(t("skillLibraryLoading"))}</div>`;
  if (!view.groups.length) {
    return `<div class="skill-library-empty"><strong>${escape(t("skillLibraryNoMatchTitle"))}</strong><p>${escape(t("skillLibraryNoMatchBody"))}</p></div>`;
  }
  return view.groups.map((group) => {
    const groupLabel = `${t(skillScopeLabelKey(group.scope))} · ${t(skillSourceLabelKey(group.sourceKind))}`;
    return `<section class="skill-library-group">
      ${renderCatalogToggle({ kind: "group", key: group.key, label: groupLabel, count: group.count, collapsed: group.collapsed }, { escape })}
      ${group.collapsed ? "" : `<div class="skill-library-group-items">
        ${group.collections.map((collection) => renderSkillCollection(collection, { t, escape })).join("")}
        ${group.skills.map((skill) => renderSkillItem(skill, { escape })).join("")}
      </div>`}
    </section>`;
  }).join("");
}

export function renderSkillDocument(view, { translate, escapeHtml, renderMarkdown }) {
  const t = requiredFunction(translate, "translate");
  const escape = requiredFunction(escapeHtml, "escapeHtml");
  const markdown = requiredFunction(renderMarkdown, "renderMarkdown");
  if (view.loading) return `<div class="skill-library-detail-state">${escape(t("skillLibraryDocumentLoading"))}</div>`;
  if (view.empty && view.error) {
    return `<div class="skill-library-detail-state error"><strong>${escape(t("skillLibraryDocumentErrorTitle"))}</strong><p>${escape(view.error)}</p></div>`;
  }
  if (view.empty) {
    return `<div class="skill-library-detail-state empty"><strong>${escape(t("skillLibrarySelectTitle"))}</strong><p>${escape(t("skillLibrarySelectBody"))}</p></div>`;
  }
  const skill = view.skill;
  const document = view.document;
  const translationRouteText = view.provider
    ? t("skillLibraryPrivacyCompact", { provider: view.provider })
    : t("skillLibraryTranslationNeedsSourceBody");
  const modeText = view.displayText;
  const documentHtml = view.mode === "translation" && !view.hasTranslation
    ? `<div class="skill-library-translation-empty"><strong>${escape(t("skillLibraryTranslationMissingTitle"))}</strong><p>${escape(t("skillLibraryTranslationMissingBody", { language: view.targetLanguageLabel }))}</p></div>`
    : view.renderAsMarkdown
      ? `<article class="skill-library-document-markdown">${markdown(modeText)}</article>`
      : `<pre class="skill-library-document-code"><code>${escape(modeText)}</code></pre>`;
  const sourceLabel = `${t(skillScopeLabelKey(skill.scope))} · ${t(skillSourceLabelKey(skill.source_kind))}`;
  const copyLabel = view.mode === "translation" ? t("skillLibraryCopyTranslation") : t("skillLibraryCopySource");
  return `<div class="skill-library-document-shell">
    <header class="skill-library-document-header">
      <div class="skill-library-document-title">
        <p class="skill-library-document-breadcrumb" title="${escape(skill.location)}">
          <span>${escape(sourceLabel)}</span><span aria-hidden="true">/</span><code>./${escape(document.path)}</code>
        </p>
        <h3>${escape(skill.name)}</h3>
        ${skill.description ? `<p class="skill-library-document-description">${escape(skill.description)}</p>` : ""}
      </div>
    </header>
    <div class="skill-library-document-toolbar">
      <label class="skill-library-file-control">
        <span>${escape(t("skillLibraryFileLabel"))}</span>
        <select data-skill-library-file aria-label="${escape(t("skillLibraryFileAria"))}">
          ${renderSkillFileOptions(view.files, { t, escape })}
        </select>
      </label>
      <div class="skill-library-mode" role="group" aria-label="${escape(t("skillLibraryModeAria"))}">
        <button type="button" data-skill-library-mode="source" class="${view.mode === "source" ? "active" : ""}">${escape(t("sourceLabel"))}</button>
        <button type="button" data-skill-library-mode="translation" class="${view.mode === "translation" ? "active" : ""}">${escape(t("translationLabel"))}</button>
      </div>
      <button class="skill-library-translate" type="button" data-skill-library-translate${view.translating || !view.canTranslate ? " disabled" : ""}>
        ${escape(!view.canTranslate ? t("skillLibraryTranslationNeedsSource") : view.translating ? t("skillLibraryTranslating") : view.hasTranslation ? t("skillLibraryRetranslate") : t("skillLibraryTranslate", { language: view.targetLanguageLabel }))}
      </button>
      <div class="skill-library-reading-actions">
        <button class="skill-library-reading-action" type="button" data-skill-library-select-text${view.canReadDocument ? "" : " disabled"}>${escape(t("skillLibrarySelectText"))}</button>
        <button class="skill-library-reading-action" type="button" data-skill-library-copy${view.canReadDocument ? "" : " disabled"}>${escape(copyLabel)}</button>
      </div>
    </div>
    <div class="skill-library-document-status" aria-live="polite">
      ${view.error ? `<span class="error">${escape(view.error)}</span>` : view.status ? `<span>${escape(view.status)}</span>` : `<span>${escape(translationRouteText)}</span>`}
    </div>
    <div class="skill-library-document-body" data-skill-library-document-content>${documentHtml}</div>
  </div>`;
}

function renderSkillCollection(collection, { t, escape }) {
  return `<section class="skill-library-collection">
    ${renderCatalogToggle({
      kind: "collection",
      key: collection.key,
      label: collection.label,
      count: collection.count,
      collapsed: collection.collapsed,
    }, { escape })}
    ${collection.collapsed ? "" : `<div class="skill-library-collection-items">${collection.skills.map((skill) => renderSkillItem(skill, { escape })).join("")}</div>`}
  </section>`;
}

function renderCatalogToggle({ kind, key, label, count, collapsed }, { escape }) {
  return `<button type="button" class="skill-library-${kind}-toggle" data-skill-library-collapse="${escape(kind)}" data-skill-library-collapse-key="${escape(key)}" aria-expanded="${collapsed ? "false" : "true"}">
    <span class="skill-library-disclosure" aria-hidden="true">›</span>
    <span class="skill-library-toggle-label">${escape(label)}</span>
    <span class="skill-library-toggle-count">${escape(count)}</span>
  </button>`;
}

function renderSkillItem(skill, { escape }) {
  const title = [skill.description, skill.location].filter(Boolean).join("\n") || skill.name;
  return `<button type="button" class="skill-library-item${skill.selected ? " active" : ""}" data-skill-library-id="${escape(skill.id)}"${skill.selected ? " aria-current=\"true\"" : ""} title="${escape(title)}">
    <span class="skill-library-item-name">${escape(skill.name)}</span>
    ${skill.variant ? `<span class="skill-library-item-variant">${escape(skill.variant)}</span>` : ""}
  </button>`;
}

function renderSkillFileOptions(files, { t, escape }) {
  const rootFiles = [];
  const directoryGroups = new Map();
  for (const file of files) {
    const path = String(file.path || "");
    const separator = path.lastIndexOf("/");
    if (separator < 0) {
      rootFiles.push(file);
      continue;
    }
    const directory = path.slice(0, separator + 1);
    if (!directoryGroups.has(directory)) directoryGroups.set(directory, []);
    directoryGroups.get(directory).push(file);
  }
  const renderOption = (file) => `<option value="${escape(file.path)}"${file.selected ? " selected" : ""}${file.readable ? "" : " disabled"}>./${escape(file.path)} · ${escape(t(skillFileRoleLabelKey(file.role)))}</option>`;
  return [
    ...rootFiles.map(renderOption),
    ...[...directoryGroups.entries()].map(([directory, groupFiles]) => `<optgroup label="./${escape(directory)}">${groupFiles.map(renderOption).join("")}</optgroup>`),
  ].join("");
}

function requiredFunction(value, name) {
  if (typeof value !== "function") throw new Error(`${name} is required`);
  return value;
}
