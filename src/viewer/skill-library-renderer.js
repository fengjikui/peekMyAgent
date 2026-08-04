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
      <h3>${escape(groupLabel)}</h3>
      <div class="skill-library-group-items">
        ${group.skills.map((skill) => renderSkillItem(skill, { t, escape })).join("")}
      </div>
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
  const providerText = view.provider ? t("skillLibraryTranslationProvider", { provider: view.provider }) : "";
  const translationRouteText = providerText || t("skillLibraryTranslationNeedsSourceBody");
  const modeText = view.mode === "translation" ? view.translatedText : document.content;
  const documentHtml = view.mode === "translation" && !view.hasTranslation
    ? `<div class="skill-library-translation-empty"><strong>${escape(t("skillLibraryTranslationMissingTitle"))}</strong><p>${escape(t("skillLibraryTranslationMissingBody", { language: view.targetLanguageLabel }))}</p></div>`
    : view.renderAsMarkdown
      ? `<article class="skill-library-document-markdown">${markdown(modeText)}</article>`
      : `<pre class="skill-library-document-code"><code>${escape(modeText)}</code></pre>`;
  return `<div class="skill-library-document-shell">
    <header class="skill-library-document-header">
      <div class="skill-library-document-title">
        <p class="eyeline">${escape(t(skillFileRoleLabelKey(document.role)))}</p>
        <h3>${escape(skill.name)}</h3>
        ${skill.description ? `<p>${escape(skill.description)}</p>` : ""}
      </div>
      <div class="skill-library-document-origin">
        <span>${escape(t(skillSourceLabelKey(skill.source_kind)))}</span>
        <code>${escape(skill.location)}</code>
      </div>
    </header>
    <div class="skill-library-document-toolbar">
      <label class="skill-library-file-control">
        <span>${escape(t("skillLibraryFileLabel"))}</span>
        <select data-skill-library-file aria-label="${escape(t("skillLibraryFileAria"))}">
          ${view.files.map((file) => `<option value="${escape(file.path)}"${file.selected ? " selected" : ""}${file.readable ? "" : " disabled"}>${escape(file.path)} · ${escape(t(skillFileRoleLabelKey(file.role)))}</option>`).join("")}
        </select>
      </label>
      <div class="skill-library-mode" role="group" aria-label="${escape(t("skillLibraryModeAria"))}">
        <button type="button" data-skill-library-mode="source" class="${view.mode === "source" ? "active" : ""}">${escape(t("sourceLabel"))}</button>
        <button type="button" data-skill-library-mode="translation" class="${view.mode === "translation" ? "active" : ""}">${escape(t("translationLabel"))}</button>
      </div>
      <button class="skill-library-translate" type="button" data-skill-library-translate${view.translating || !view.canTranslate ? " disabled" : ""}>
        ${escape(!view.canTranslate ? t("skillLibraryTranslationNeedsSource") : view.translating ? t("skillLibraryTranslating") : view.hasTranslation ? t("skillLibraryRetranslate") : t("skillLibraryTranslate", { language: view.targetLanguageLabel }))}
      </button>
    </div>
    <div class="skill-library-document-status" aria-live="polite">
      ${view.error ? `<span class="error">${escape(view.error)}</span>` : view.status ? `<span>${escape(view.status)}</span>` : `<span>${escape(translationRouteText)}</span>`}
      <span>${escape(t("skillLibraryPrivacyNote"))}</span>
    </div>
    <div class="skill-library-document-body">${documentHtml}</div>
  </div>`;
}

function renderSkillItem(skill, { t, escape }) {
  return `<button type="button" class="skill-library-item${skill.selected ? " active" : ""}" data-skill-library-id="${escape(skill.id)}" aria-pressed="${skill.selected ? "true" : "false"}">
    <span class="skill-library-item-name">${escape(skill.name)}</span>
    ${skill.description ? `<span class="skill-library-item-description">${escape(skill.description)}</span>` : ""}
    <span class="skill-library-item-location">${escape(skill.location)}</span>
  </button>`;
}

function requiredFunction(value, name) {
  if (typeof value !== "function") throw new Error(`${name} is required`);
  return value;
}
