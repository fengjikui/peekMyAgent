import { buildSkillCatalogView, buildSkillDocumentView } from "./skill-library-model.js";
import { renderSkillCatalog, renderSkillDocument } from "./skill-library-renderer.js";

export class SkillLibraryController {
  constructor({
    trigger,
    modal,
    closeButton,
    searchInput,
    countElement,
    catalogElement,
    detailElement,
    documentTarget = document,
    api,
    translate,
    escapeHtml,
    renderMarkdown,
    hashMaterial,
    copyText,
    getTranslationContext,
    onWarning = () => {},
  } = {}) {
    this.trigger = requiredElement(trigger, "trigger");
    this.modal = requiredElement(modal, "modal");
    this.closeButton = requiredElement(closeButton, "closeButton");
    this.searchInput = requiredElement(searchInput, "searchInput");
    this.countElement = requiredElement(countElement, "countElement");
    this.catalogElement = requiredElement(catalogElement, "catalogElement");
    this.detailElement = requiredElement(detailElement, "detailElement");
    this.documentTarget = documentTarget;
    this.api = requiredObject(api, "api");
    this.translate = requiredFunction(translate, "translate");
    this.escapeHtml = requiredFunction(escapeHtml, "escapeHtml");
    this.renderMarkdown = requiredFunction(renderMarkdown, "renderMarkdown");
    this.hashMaterial = requiredFunction(hashMaterial, "hashMaterial");
    this.copyText = requiredFunction(copyText, "copyText");
    this.getTranslationContext = requiredFunction(getTranslationContext, "getTranslationContext");
    this.onWarning = requiredFunction(onWarning, "onWarning");
    this.catalog = null;
    this.detail = null;
    this.selectedSkillId = "";
    this.mode = "source";
    this.translatedText = "";
    this.loadingCatalog = false;
    this.loadingDocument = false;
    this.translating = false;
    this.error = "";
    this.status = "";
    this.operation = 0;
    this.bound = false;
    this.previouslyFocused = null;
    this.collapsedGroupKeys = new Set();
    this.collapsedCollectionKeys = new Set();
    this.catalogCollapseInitialized = false;
  }

  bind() {
    if (this.bound) return;
    this.bound = true;
    this.trigger.addEventListener("click", () => this.open());
    this.closeButton.addEventListener("click", () => this.close());
    this.modal.addEventListener("click", (event) => {
      if (event.target === this.modal) this.close();
    });
    this.searchInput.addEventListener("input", () => this.renderCatalog());
    this.catalogElement.addEventListener("click", (event) => {
      const collapseButton = event.target.closest("[data-skill-library-collapse]");
      if (collapseButton && this.catalogElement.contains(collapseButton)) {
        this.toggleCatalogSection(
          collapseButton.dataset.skillLibraryCollapse,
          collapseButton.dataset.skillLibraryCollapseKey,
        );
        return;
      }
      const button = event.target.closest("[data-skill-library-id]");
      if (!button || !this.catalogElement.contains(button)) return;
      this.selectSkill(button.dataset.skillLibraryId);
    });
    this.detailElement.addEventListener("change", (event) => {
      const select = event.target.closest("[data-skill-library-file]");
      if (!select || !this.detailElement.contains(select)) return;
      this.loadDocument(this.selectedSkillId, select.value);
    });
    this.detailElement.addEventListener("click", (event) => {
      const mode = event.target.closest("[data-skill-library-mode]");
      if (mode && this.detailElement.contains(mode)) {
        this.mode = mode.dataset.skillLibraryMode === "translation" ? "translation" : "source";
        this.renderDetail();
        return;
      }
      const selectButton = event.target.closest("[data-skill-library-select-text]");
      if (selectButton && this.detailElement.contains(selectButton)) {
        this.selectDocumentText();
        return;
      }
      const copyButton = event.target.closest("[data-skill-library-copy]");
      if (copyButton && this.detailElement.contains(copyButton)) {
        this.copyDocument(copyButton);
        return;
      }
      const translateButton = event.target.closest("[data-skill-library-translate]");
      if (translateButton && this.detailElement.contains(translateButton)) this.translateDocument();
    });
    this.documentTarget.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.isOpen()) this.close();
    });
  }

  async open() {
    this.previouslyFocused = this.documentTarget.activeElement;
    this.modal.classList.remove("hidden");
    this.modal.setAttribute("aria-hidden", "false");
    if (!this.catalog && !this.loadingCatalog) await this.loadCatalog();
    if (this.detail?.document) await this.translationLanguageChanged();
    this.searchInput.focus();
  }

  close() {
    this.modal.classList.add("hidden");
    this.modal.setAttribute("aria-hidden", "true");
    this.previouslyFocused?.focus?.();
  }

  isOpen() {
    return !this.modal.classList.contains("hidden");
  }

  async loadCatalog() {
    const operation = ++this.operation;
    this.loadingCatalog = true;
    this.error = "";
    this.renderCatalog();
    try {
      const catalog = await this.api.listSkills();
      if (operation !== this.operation) return;
      this.catalog = catalog;
      this.initializeCatalogCollapse();
    } catch (error) {
      if (operation !== this.operation) return;
      this.error = error.message;
      this.onWarning("Skill library unavailable", error);
    } finally {
      if (operation === this.operation) {
        this.loadingCatalog = false;
        this.renderCatalog();
        this.renderDetail();
      }
    }
  }

  selectSkill(skillId) {
    if (!skillId || skillId === this.selectedSkillId && this.detail) return;
    this.selectedSkillId = skillId;
    this.expandSelectedSkill(skillId);
    this.mode = "source";
    this.translatedText = "";
    this.renderCatalog();
    this.loadDocument(skillId, "SKILL.md");
  }

  async loadDocument(skillId, file) {
    if (!skillId) return;
    const operation = ++this.operation;
    this.loadingDocument = true;
    this.error = "";
    this.status = "";
    this.translatedText = "";
    this.renderDetail();
    try {
      const detail = await this.api.skillDocument(skillId, file);
      if (operation !== this.operation) return;
      this.detail = detail;
      try {
        await this.loadCachedTranslation(operation);
      } catch (error) {
        if (operation === this.operation) this.onWarning("Skill translation cache unavailable", error);
      }
    } catch (error) {
      if (operation !== this.operation) return;
      this.detail = null;
      this.error = error.message;
      this.onWarning("Skill document unavailable", error);
    } finally {
      if (operation === this.operation) {
        this.loadingDocument = false;
        this.renderCatalog();
        this.renderDetail();
      }
    }
  }

  async loadCachedTranslation(operation = this.operation) {
    if (!this.detail?.document) return;
    const context = this.getTranslationContext();
    const cache = await this.api.translations(context.agent, context.targetLanguage);
    if (operation !== this.operation) return;
    const hash = await this.hashMaterial(this.detail.document.translation_kind, this.detail.document.content);
    if (operation !== this.operation) return;
    this.translatedText = String(cache?.entries?.[hash]?.translated_text || "");
  }

  async translateDocument() {
    if (!this.detail?.document || this.translating) return;
    const operation = ++this.operation;
    const context = this.getTranslationContext();
    const hadTranslation = Boolean(this.translatedText);
    this.translating = true;
    this.error = "";
    this.status = "";
    this.renderDetail();
    const payload = buildSkillTranslationPayload(this.detail, context, { force: hadTranslation });
    try {
      await this.api.generateTranslations(payload);
      if (operation !== this.operation) return;
      await this.loadCachedTranslation(operation);
      if (operation !== this.operation) return;
      if (!this.translatedText) throw new Error(this.translate("skillLibraryTranslationMissingAfterGenerate"));
      this.mode = "translation";
      this.status = this.translate("skillLibraryTranslationReady", { language: context.targetLanguageLabel });
    } catch (error) {
      if (operation !== this.operation) return;
      this.error = error.message;
      this.onWarning("Skill translation failed", error);
    } finally {
      if (operation === this.operation) {
        this.translating = false;
        this.renderDetail();
      }
    }
  }

  async translationLanguageChanged() {
    const operation = ++this.operation;
    this.translatedText = "";
    this.status = "";
    this.error = "";
    this.mode = "source";
    if (!this.isOpen()) return;
    if (this.detail?.document) {
      try {
        await this.loadCachedTranslation(operation);
      } catch (error) {
        if (operation === this.operation) this.onWarning("Skill translation cache unavailable", error);
      }
    }
    if (operation === this.operation) this.renderDetail();
  }

  refreshLabels() {
    this.renderCatalog();
    this.renderDetail();
  }

  initializeCatalogCollapse() {
    if (this.catalogCollapseInitialized || !this.catalog) return;
    const view = buildSkillCatalogView(this.catalog);
    view.groups.slice(1).forEach((group) => this.collapsedGroupKeys.add(group.key));
    for (const group of view.groups) {
      for (const collection of group.collections) this.collapsedCollectionKeys.add(collection.key);
    }
    this.catalogCollapseInitialized = true;
  }

  toggleCatalogSection(kind, key) {
    if (!key || !["group", "collection"].includes(kind)) return;
    const keys = kind === "group" ? this.collapsedGroupKeys : this.collapsedCollectionKeys;
    if (keys.has(key)) keys.delete(key);
    else keys.add(key);
    this.renderCatalog();
    const toggles = this.catalogElement.querySelectorAll?.("[data-skill-library-collapse-key]") || [];
    [...toggles].find((toggle) => toggle.dataset.skillLibraryCollapseKey === key)?.focus?.();
  }

  expandSelectedSkill(skillId) {
    if (!this.catalog || !skillId) return;
    const view = buildSkillCatalogView(this.catalog, { selectedSkillId: skillId });
    for (const group of view.groups) {
      if (!group.containsSelected) continue;
      this.collapsedGroupKeys.delete(group.key);
      for (const collection of group.collections) {
        if (collection.containsSelected) this.collapsedCollectionKeys.delete(collection.key);
      }
    }
  }

  selectDocumentText() {
    const content = this.detailElement.querySelector?.("[data-skill-library-document-content]");
    const range = this.documentTarget.createRange?.();
    const selection = this.documentTarget.defaultView?.getSelection?.() || this.documentTarget.getSelection?.();
    if (!content || !range || !selection) return;
    range.selectNodeContents(content);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  copyDocument(button) {
    const text = this.currentDocumentView().displayText;
    if (!text.trim()) return;
    void this.copyText(text, button);
  }

  renderCatalog() {
    const view = this.loadingCatalog
      ? { loading: true, groups: [], totalCount: 0, visibleCount: 0 }
      : buildSkillCatalogView(this.catalog, {
          query: this.searchInput.value,
          selectedSkillId: this.selectedSkillId,
          collapsedGroupKeys: this.collapsedGroupKeys,
          collapsedCollectionKeys: this.collapsedCollectionKeys,
        });
    this.countElement.textContent = this.loadingCatalog
      ? this.translate("skillLibraryLoading")
      : this.translate("skillLibraryCount", { visible: view.visibleCount, total: view.totalCount });
    this.catalogElement.innerHTML = this.error && !this.catalog
      ? `<div class="skill-library-empty error">${this.escapeHtml(this.error)}</div>`
      : renderSkillCatalog(view, { translate: this.translate, escapeHtml: this.escapeHtml });
  }

  renderDetail() {
    const view = this.currentDocumentView();
    this.detailElement.innerHTML = renderSkillDocument(view, {
      translate: this.translate,
      escapeHtml: this.escapeHtml,
      renderMarkdown: this.renderMarkdown,
    });
  }

  currentDocumentView() {
    const context = this.getTranslationContext();
    return buildSkillDocumentView(this.detail, {
      mode: this.mode,
      translatedText: this.translatedText,
      targetLanguageLabel: context.targetLanguageLabel,
      provider: context.agent,
      loading: this.loadingDocument,
      translating: this.translating,
      error: this.error,
      status: this.status,
    });
  }
}

export function buildSkillTranslationPayload(detail, context, { force = false } = {}) {
  if (!detail?.skill || !detail?.document) throw new Error("Skill document is required");
  const agent = String(context?.agent || "").trim();
  const targetLanguage = String(context?.targetLanguage || "").trim();
  if (!agent) throw new Error("Skill translation agent is required");
  if (!targetLanguage) throw new Error("Skill translation target language is required");
  const sourceId = String(context?.sourceId || "").trim();
  const requestId = String(context?.requestId || "").trim();
  return {
    agent,
    target_language: targetLanguage,
    concurrency: 1,
    materials: [{
      kind: detail.document.translation_kind,
      source_text: detail.document.content,
      source_language: "en",
      metadata: {
        skill_name: detail.skill.name,
        path: detail.document.path,
        source_kind: detail.skill.source_kind,
      },
    }],
    force: force === true,
    ...(sourceId ? { source_id: sourceId } : {}),
    ...(sourceId && requestId ? { request_id: requestId } : {}),
  };
}

function requiredElement(value, name) {
  if (!value || typeof value.addEventListener !== "function") throw new Error(`${name} is required`);
  return value;
}

function requiredFunction(value, name) {
  if (typeof value !== "function") throw new Error(`${name} is required`);
  return value;
}

function requiredObject(value, name) {
  if (!value || typeof value !== "object") throw new Error(`${name} is required`);
  return value;
}
