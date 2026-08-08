import { renderMarkdownPreview, renderSafeMarkdown } from "./markdown.js";
import { AgentComposerController } from "./agent-composer-controller.js";
import { buildRawSectionEvidenceView, buildRequestEvidenceView } from "./evidence-view-model.js";
import {
  renderMessagesControls as renderMessagesControlsView,
  renderMessagesSection as renderMessagesSectionView,
} from "./messages-renderer.js";
import { buildMetadataView } from "./metadata-view-model.js";
import {
  renderMetadataControls as renderMetadataControlsView,
  renderOrganizedMetadata as renderOrganizedMetadataView,
} from "./metadata-renderer.js";
import { messageTimelineRequestIndexes, responseConversationMessages } from "./message-view-model.js";
import { renderOrganizedToolCalls as renderOrganizedToolCallsView } from "./tool-call-renderer.js";
import { ViewerApiClient } from "./api-client.js";
import { ViewerClientStore } from "./client-store.js";
import { buildAgentGraphView } from "./agent-graph-model.js";
import { renderAgentGraph as renderAgentGraphView } from "./agent-graph-renderer.js";
import { RequestDetailCache, requestNeedsDetail } from "./request-detail-cache.js";
import { hydrateLazyPayload, isLazyPayload } from "../contracts/lazy-payload.mjs";
import { SourceTimelineController } from "./source-timeline-controller.js";
import { ActiveSourceController } from "./active-source-controller.js";
import {
  buildTranslationLookup as buildTranslationLookupView,
  TranslationCacheController,
  translationAgentCandidatesForData,
} from "./translation-cache-controller.js";
import { TranslationActionController } from "./translation-action-controller.js";
import {
  renderTimelineAssistantResponse as renderTimelineAssistantResponseView,
  renderTimelineRequestCard as renderTimelineRequestCardView,
  renderTimelineToolExchange as renderTimelineToolExchangeView,
  renderTimelineUpstreamEntry as renderTimelineUpstreamEntryView,
  renderTimelineUpstreamQuickActions as renderTimelineUpstreamQuickActionsView,
} from "./request-card-renderer.js";
import {
  buildTimelineAssistantResponseView,
  buildTimelineRequestIdentity,
  buildTimelineToolOriginIndex,
  buildTimelineToolExchangeView,
  buildTimelineTurnInputView,
  buildTimelineUpstreamView,
  commandMessageLabel as timelineCommandMessageLabel,
  commandMessagePreview as timelineCommandMessagePreview,
  isPrimaryTimelineRequest,
  isTimelineSemanticEvent,
  isTimelineResponseRequest,
  shouldShowTimelineAssistantResponse,
  shouldShowTimelineRequestContent as requestShowsTimelineContent,
  timelineMessageKindLabel,
  timelineUpstreamQuickSections,
} from "./request-card-model.js";
import {
  requestHasSemanticEvent,
  requestUsesReconstructedUpstream,
  responseToolCallSectionLabel,
  responseUsesReconstructedDownstream,
  rawResponseToolCalls,
  rawResponseSectionValue,
  rawSectionData as buildRawSectionData,
} from "./raw-view-model.js";
import {
  collectRawSearchEntries,
  filterRawSearchEntries,
  rawSearchSnippetSegments,
} from "./raw-search-model.js";
import { RawSearchController } from "./raw-search-controller.js";
import { RawInspectorController } from "./raw-inspector-controller.js";
import { buildSystemDiffModel } from "./system-diff-model.js";
import { renderSystemDiffView } from "./system-diff-renderer.js";
import { SessionNavigatorController } from "./session-navigator-controller.js";
import { preferredSourceAfterCatalogRemoval } from "./session-navigator-model.js";
import { SkillLibraryController } from "./skill-library-controller.js";
import { PaneLayoutController } from "./pane-layout-controller.js";
import { LanguagePreferencesController } from "./language-preferences-controller.js";
import { ThemeController } from "./theme-controller.js";
import {
  renderRawDetail as renderRawDetailView,
  renderRawSearchControls as renderRawSearchControlsView,
  renderRawSearchResults as renderRawSearchResultsView,
  renderRawSectionEvidence as renderRawSectionEvidenceView,
  renderRawSourceNotice,
  renderRawStickyControls as renderRawStickyControlsView,
  renderRequestDetailError as renderRequestDetailErrorView,
  renderRequestDetailLoading as renderRequestDetailLoadingView,
  renderRequestRawNavigation,
  renderResponseRawNavigation,
} from "./raw-inspector-renderer.js";
import {
  renderTranslationControls as renderTranslationControlsView,
  renderTranslationSection as renderTranslationSectionView,
} from "./translation-renderer.js";
import {
  buildTranslationSectionView,
  responseInvokedToolNames,
  translationSectionStats as summarizeTranslationSection,
} from "./translation-view-model.js";
import { TurnRailController } from "./turn-rail.js";
import { RequestRailController } from "./request-rail.js";
import { buildTurnStoryView } from "./turn-story-model.js";
import { renderTurnStory as renderTurnStoryView } from "./turn-story-renderer.js";
import {
  buildTraceTimelineView,
  conversationTimelineRequestsForTurn,
  findTurnLeadRequest,
  TRACE_RESULT_PAGE_SIZE,
  traceFilterShowsMechanismStory,
} from "./trace-timeline-model.js";
import { TraceTimelineController } from "./trace-timeline-controller.js";
import {
  renderEmptyTimeline as renderEmptyTimelineView,
  renderTraceNoResults as renderTraceNoResultsView,
  renderTraceQueryBar as renderTraceQueryBarView,
  renderTurnTimeline as renderTurnTimelineView,
} from "./trace-timeline-renderer.js";
import { buildUpstreamDetailView } from "./upstream-detail-model.js";
import { renderUpstreamDetail as renderUpstreamDetailView } from "./upstream-detail-renderer.js";
import { buildProtocolExchangeView } from "./protocol-exchange-view-model.js";
import { renderProtocolExchange as renderProtocolExchangeView } from "./protocol-exchange-renderer.js";
import {
  normalizeTranslationSourceText as normalizeTranslationText,
  sanitizeTranslationOutput,
  translationLookupKey,
} from "./translation-blocks.js";
import { extractRequestMessages } from "../shared/request-payload.mjs";
import {
  extractContentText,
  extractHarnessTranslationParts,
  translatedTextForKind,
  translationMaterialsForRequest,
} from "./translation-materials.js";

const api = new ViewerApiClient();
const clientStore = new ViewerClientStore();
const state = Object.assign(clientStore.state, {
  sources: [],
  data: null,
  sessionInfoControlsBound: false,
  responseExpanded: new Set(),
  upstreamExpanded: new Set(),
  expandedThinking: new Set(),
  translationGenerate: { loading: false, error: "", message: "" },
  selectedAgentBranches: new Map(),
  openAgentDashboards: new Set(),
  openSupportingTimelines: new Set(),
  toolOriginReturnContext: null,
  traceQuery: "",
  traceFilter: "all",
  traceResultLimit: 24,
  responseToolsSchemaFilter: "all",
});

const LIVE_REFRESH_MS = 1200;
const LATEST_ONLY_KEY = "peekmyagent.latestOnly";
const RAW_MESSAGES_MODE_KEY = "peekmyagent.rawMessagesMode";
const RAW_METADATA_MODE_KEY = "peekmyagent.rawMetadataMode";
const INITIAL_SOURCE_REQUEST_LIMIT = 32;
const CURSOR_PAGE_REQUEST_LIMIT = 100;
const PROGRESSIVE_SOURCE_MIN_REQUESTS = 72;
let toolOriginIndex = new Map();
let translationLookupRefreshTimer = 0;
const lazyPayloadPromises = new Map();
const els = {
  appShell: document.querySelector(".app-shell"),
  toggleSidebar: document.querySelector("#toggleSidebar"),
  rawToggle: document.querySelector("#rawToggle"),
  traceImportButton: document.querySelector("#traceImportButton"),
  traceImportInput: document.querySelector("#traceImportInput"),
  skillLibraryButton: document.querySelector("#skillLibraryButton"),
  skillLibraryModal: document.querySelector("#skillLibraryModal"),
  skillLibraryClose: document.querySelector("#skillLibraryClose"),
  skillLibrarySearch: document.querySelector("#skillLibrarySearch"),
  skillLibraryCount: document.querySelector("#skillLibraryCount"),
  skillLibraryCatalog: document.querySelector("#skillLibraryCatalog"),
  skillLibraryDetail: document.querySelector("#skillLibraryDetail"),
  uiLanguageSelect: document.querySelector("#uiLanguageSelect"),
  translationLanguageSelect: document.querySelector("#translationLanguageSelect"),
  themeSelect: document.querySelector("#themeSelect"),
  sessionNav: document.querySelector("#sessionNav"),
  pageTitle: document.querySelector("#pageTitle"),
  stats: document.querySelector("#stats"),
  viewControls: document.querySelector("#viewControls"),
  sessionOverviewActions: document.querySelector("#sessionOverviewActions"),
  sessionOverviewDisclosure: document.querySelector("#sessionOverviewDisclosure"),
  mainPanel: document.querySelector(".main-panel"),
  sidebarResizer: document.querySelector("#sidebarResizer"),
  watchSummary: document.querySelector("#watchSummary"),
  traceQueryBar: document.querySelector("#traceQuery"),
  timeline: document.querySelector("#timeline"),
  agentComposer: document.querySelector("#agentComposer"),
  turnRail: document.querySelector("#turnRail"),
  requestRail: document.querySelector("#requestRail"),
  sessionInfoModal: document.querySelector("#sessionInfoModal"),
  sessionInfoBody: document.querySelector("#sessionInfoBody"),
  rawPanel: document.querySelector("#rawPanel"),
  rawResizer: document.querySelector("#rawResizer"),
  rawTitle: document.querySelector("#rawTitle"),
  rawTree: document.querySelector("#rawTree"),
};

let skillLibraryController;
const languagePreferencesController = new LanguagePreferencesController({
  store: clientStore,
  storage: localStorage,
  documentTarget: document,
  navigatorTarget: navigator,
  uiSelect: els.uiLanguageSelect,
  translationSelect: els.translationLanguageSelect,
  escapeHtml,
  async onUiLanguageChanged() {
    paneLayoutController.refreshLabels();
    themeController.renderSelector();
    skillLibraryController?.refreshLabels();
    if (state.data) renderAll();
    if (state.activeRequestId) rawInspectorController.refresh();
  },
  onTargetLanguageChanging() {
    translationActionController.invalidate();
    translationCacheController.clearAutoRefreshAttempts();
  },
  async onTargetLanguageChanged() {
    await loadTranslationsForActiveSource();
    await skillLibraryController?.translationLanguageChanged();
    if (state.data) renderAll();
    if (state.activeRequestId) rawInspectorController.refresh();
  },
  onWarning: (message, error) => console.warn(`peekMyAgent ${message}`, error),
});

const themeController = new ThemeController({
  store: clientStore,
  storage: localStorage,
  documentTarget: document,
  select: els.themeSelect,
  translate: t,
  escapeHtml,
});

skillLibraryController = new SkillLibraryController({
  trigger: els.skillLibraryButton,
  modal: els.skillLibraryModal,
  closeButton: els.skillLibraryClose,
  searchInput: els.skillLibrarySearch,
  countElement: els.skillLibraryCount,
  catalogElement: els.skillLibraryCatalog,
  detailElement: els.skillLibraryDetail,
  documentTarget: document,
  api,
  translate: t,
  escapeHtml,
  renderMarkdown: renderSafeMarkdown,
  hashMaterial: materialHash,
  copyText: writeClipboard,
  getTranslationContext: () => ({
    agent: translationAgentCandidatesForData(state.data)[0] || "",
    sourceId: state.data?.source?.id || state.activeSourceId || "",
    requestId: state.activeRequestId || state.data?.requests?.at(-1)?.id || "",
    targetLanguage: currentTargetLanguage(),
    targetLanguageLabel: currentTargetLanguageLabel(),
  }),
  onWarning: (message, error) => console.warn(`peekMyAgent ${message}`, error),
});

const turnRailController = new TurnRailController({
  element: els.turnRail,
  mainPanel: els.mainPanel,
  getTurns: () => railTurnUniverse(),
  getActiveId: () => state.activeId,
  hasData: () => Boolean(state.data?.requests?.length),
  promptFor: turnNavigationPrompt,
  translate: t,
  escapeHtml,
  onJump: jumpToTurn,
  onActiveChange: markActiveTurn,
});
const requestRailController = new RequestRailController({
  element: els.requestRail,
  mainPanel: els.mainPanel,
  getRequests: () => activeTurnRequestUniverse(),
  getActiveId: () => state.activeTimelineRequestId,
  getActiveTurnId: () => state.activeId,
  promptFor: requestNavigationPrompt,
  translate: t,
  escapeHtml,
  onJump: jumpToRequest,
  onActiveChange: markActiveTimelineRequest,
});
const traceTimelineController = new TraceTimelineController({
  queryElement: els.traceQueryBar,
  timelineElement: els.timeline,
  onQueryChange(value) {
    state.traceQuery = value;
    state.traceResultLimit = TRACE_RESULT_PAGE_SIZE;
  },
  onRenderRequested() {
    renderTimelineSurface();
  },
  onFilter(filter) {
    state.traceFilter = filter;
    state.traceResultLimit = TRACE_RESULT_PAGE_SIZE;
    const filteredTurns = currentTimelineView().filteredTurns;
    if (!filteredTurns.some((turn) => turn.id === state.activeId)) {
      clientStore.setSelection({ activeId: filteredTurns[0]?.id || null }, { reason: "filter-trace" });
    }
    renderTimelineSurface();
  },
  onShowMore() {
    state.traceResultLimit += TRACE_RESULT_PAGE_SIZE;
    renderTimelineSurface();
  },
  onResponseToggle: toggleResponseExpansion,
  onUpstreamToggle: toggleUpstreamDetails,
  onUpstreamPanelToggle: syncUpstreamDetailsState,
  onThinkingToggle({ requestId, open }) {
    if (!requestId) return;
    if (open) state.expandedThinking.add(requestId);
    else state.expandedThinking.delete(requestId);
  },
  onTurnWindowJump(turnId) {
    jumpToTurn(turnId, true);
  },
  onRaw({ requestId, section, mode }) {
    state.toolOriginReturnContext = null;
    markActiveTimelineRequest(requestId, false);
    rawInspectorController.show(requestId, section, { mode });
  },
  onToolOriginJump: showToolOrigin,
  onRequestJump: jumpToRequest,
  onAgentBranchJump: jumpToAgentBranch,
  onAgentBranchSelect: selectAgentBranch,
  onAgentDashboardToggle: toggleAgentDashboard,
  onSupportingTimelineToggle(turnId) {
    if (state.openSupportingTimelines.has(turnId)) state.openSupportingTimelines.delete(turnId);
    else state.openSupportingTimelines.add(turnId);
    renderTimelineSurface();
  },
  onSystemDiff: showSystemDiff,
});
let requestDetailCache;
let translationActionController;
const sourceTimelineController = new SourceTimelineController({
  loadView: (sourceId, options) => api.viewSource(sourceId, options),
  detailFor: (requestId) => requestDetailCache?.detailFor(requestId) || null,
  yieldControl: () => new Promise((resolve) => window.setTimeout(resolve, 24)),
  initialLimit: INITIAL_SOURCE_REQUEST_LIMIT,
  cursorLimit: CURSOR_PAGE_REQUEST_LIMIT,
  progressiveThreshold: PROGRESSIVE_SOURCE_MIN_REQUESTS,
  onWarning: (message, error) => console.warn(`peekMyAgent ${message}`, error),
});
const translationCacheController = new TranslationCacheController({
  loadCache: (agent, targetLanguage) => api.translations(agent, targetLanguage),
  buildLookup: (requests, translations) =>
    buildTranslationLookupView({
      requests,
      translations,
      collectMaterials: collectTranslationMaterials,
      hashMaterial: window.crypto?.subtle ? materialHash : null,
      lookupKey: translationLookupKey,
      normalizeText: normalizeTranslationText,
    }),
  schedule: (callback) => window.setTimeout(callback, 0),
  onAutoRefresh: (context) => {
    translationActionController?.generateSection(state.activeRawSection || "tools", { automatic: true, ...context }).catch((error) => {
      console.warn("peekMyAgent auto translation refresh failed", error);
    });
  },
  isGenerationBusy: () => translationActionController?.loading || false,
  onWarning: (message, error) => console.warn(`peekMyAgent ${message}`, error),
});
requestDetailCache = new RequestDetailCache({
  loadDetail: async (sourceId, requestId) => (await api.requestDetail(sourceId, requestId)).request,
  onLoaded: (fullRequest) => {
    const { request, data } = sourceTimelineController.mergeRequestDetail(fullRequest);
    if (data) state.data = data;
    scheduleTranslationLookupRefresh();
    return request;
  },
  onCached: (fullRequest) => {
    const { request, data } = sourceTimelineController.mergeRequestDetail(fullRequest);
    if (data) state.data = data;
    return request;
  },
});
translationActionController = new TranslationActionController({
  getContext: () => ({
    sourceId: state.data?.source?.id || state.activeSourceId || "",
    targetLanguage: currentTargetLanguage(),
    targetLanguageLabel: currentTargetLanguageLabel(),
    agent: translationAgentCandidatesForData(state.data)[0] || "Claude Code",
    activeSection: state.activeRawSection || "system",
    requestId: state.activeRequestId || "",
    rawMode: state.activeRawMode || "request",
  }),
  getGenerationState: () => state.translationGenerate,
  setGenerationState: (next) => {
    state.translationGenerate = next;
  },
  cache: {
    captureOperation: (context) => translationCacheController.captureOperation(context),
    isOperationCurrent: (operation) => translationCacheController.isOperationCurrent(operation),
    reload: () => loadTranslationsForActiveSource({ autoRefresh: false }),
    isAvailable: () => translationCacheController.available,
  },
  data: {
    ensureRequestDetail: ensureRequestDetailLoaded,
    requestFor: currentRequestById,
    sectionMaterials: sectionTranslationMaterials,
    sectionStats: translationSectionStats,
  },
  api: {
    generateTranslations: (payload) => api.generateTranslations(payload),
  },
  ui: {
    translate: t,
    translatedTextFor,
    labelForKind: translationKindLabel,
    sectionLabel: rawSectionLabel,
    copyText: writeClipboard,
    renderRaw: (requestId, section, mode) =>
      rawSearchController.isComposing() ? false : rawInspectorController.show(requestId, section, { mode }),
    renderTimeline: () => renderTimelineSurface(),
    setTranslationMode: (mode, { reason }) => {
      languagePreferencesController.setTranslationMode(mode, { reason });
    },
    warn: (message, error) => console.warn(`peekMyAgent ${message}`, error),
  },
});
const rawSearchController = new RawSearchController({
  root: els.rawTree,
  translate: t,
  getContext: () => ({
    requestId: state.activeRequestId,
    section: state.activeRawSection,
    mode: state.activeRawMode || "request",
  }),
  render: ({ requestId, section, mode }) => {
    rawInspectorController.show(requestId, section, { mode });
  },
});
const sessionNavigatorController = new SessionNavigatorController({
  element: els.sessionNav,
  documentTarget: document,
  storage: localStorage,
  translate: t,
  escapeHtml,
  projectNameFromWorkspace,
  projectGroupKey,
  displaySourceLabel,
  shortId,
  onSourceSelect: loadSource,
  onFamilySelect: ({ sources }) => {
    const preferred = sources.find((source) => source.available) || sources[0];
    if (preferred && preferred.id !== state.activeSourceId) void loadSource(preferred.id);
  },
  onSourceAction: ({ action, source }) => handleSourceAction(action, source),
  onProjectAction: ({ action, projectGroup }) => handleProjectAction(action, projectGroup),
});
const agentComposerController = new AgentComposerController({
  element: els.agentComposer,
  sendMessage: (payload) => api.sendAgent(payload),
  refreshSource: loadSource,
  translate: t,
  escapeHtml,
  projectNameFromWorkspace,
  shortId,
  cleanText: cleanDisplayText,
  shortPreview,
});
const paneLayoutController = new PaneLayoutController({
  appShell: els.appShell,
  rawPanel: els.rawPanel,
  rawResizer: els.rawResizer,
  rawToggle: els.rawToggle,
  sidebarResizer: els.sidebarResizer,
  sidebarToggle: els.toggleSidebar,
  documentTarget: document,
  windowTarget: window,
  storage: localStorage,
  getLayoutState: () => state,
  setLayout: (patch, options) => clientStore.setLayout(patch, options),
  translate: t,
  onLayoutChanged: () => {
    turnRailController.scheduleActiveSync();
    requestRailController.scheduleActiveSync();
  },
  onWindowResize: renderNavigationRails,
});
const rawInspectorController = new RawInspectorController({
  root: els.rawTree,
  titleElement: els.rawTitle,
  getRequest: currentRequestById,
  getContext: () => ({
    requestId: state.activeRequestId,
    section: state.activeRawSection,
    mode: state.activeRawMode || "request",
  }),
  setContext: (context) => clientStore.setRawContext(context, { reason: "show-raw" }),
  onContextChanged: () => rawSearchController.contextChanged(),
  clearActions: () => translationActionController.clearActions("raw"),
  openPanel: () => paneLayoutController.setRawOpen(true),
  needsDetail: (request, section) =>
    requestNeedsDetail(request) || (section === "system_diff" && requestNeedsDetail(previousRequest(request))),
  loadDetails: (request, section) => ensureDetailsForRawSection(request, section),
  titleFor: (request, section, mode) =>
    requestHasSemanticEvent(request)
      ? `${t("rawEventTitle", { index: request.request_index })} · ${rawSectionLabel(section, request)}`
      : `Request ${request.request_index} · ${mode === "response" ? responseRawSectionLabel(section, request) : rawSectionLabel(section, request)}`,
  renderLoading: () => renderRequestDetailLoading(),
  renderContent: (request, section, mode) => renderRawSections(request, section, mode),
  renderError: (error) => renderRequestDetailError(error),
  decorate: () => rawSearchController.decorate(),
  canRefresh: () => !rawSearchController.isComposing(),
});
const activeSourceController = new ActiveSourceController({
  timeline: sourceTimelineController,
  listSources: () => api.listSources(),
  getContext: () => ({
    sources: state.sources,
    activeSourceId: state.activeSourceId,
    data: state.data,
  }),
  setSources(sources, { render }) {
    state.sources = sources;
    if (render) renderSessionNav();
  },
  resetSourceContext: resetActiveSourceContext,
  captureScroll: captureMainPanelScroll,
  setData(data) {
    state.data = data;
    rebuildTimelineToolOriginIndex(data);
  },
  presentLoadedData: applyLoadedSourceData,
  presentRefreshedData: applyRefreshedSourceData,
  loadTranslations: (data) => loadTranslationsForActiveSource({ data }),
  refreshRaw() {
    if (state.activeRequestId && !els.rawTree.classList.contains("empty")) rawInspectorController.refresh();
  },
  renderData: () => renderAll(),
  isHidden: () => document.hidden,
  scheduleInterval: (callback, delay) => window.setInterval(callback, delay),
  cancelInterval: (timer) => window.clearInterval(timer),
  refreshIntervalMs: LIVE_REFRESH_MS,
  onWarning: (message, error) => console.warn(`peekMyAgent ${message}`, error),
});
clientStore.subscribe((change) => {
  if (change.changedKeys.includes("activeId")) syncActiveTurnDom(change.state.activeId);
  if (change.changedKeys.includes("activeTimelineRequestId")) {
    syncActiveRequestDom(change.state.activeTimelineRequestId);
  }
});

init();

function normalizeMessagesMode(value) {
  return value === "source" ? "source" : "organized";
}

function normalizeMetadataMode(value) {
  return value === "source" ? "source" : "organized";
}

function currentTargetLanguage() {
  return languagePreferencesController.currentTargetLanguage();
}

function currentTargetLanguageLabel() {
  return languagePreferencesController.currentTargetLanguageLabel();
}

function t(key, vars = {}) {
  return languagePreferencesController.translate(key, vars);
}

async function init() {
  const layoutPreferences = paneLayoutController.readPreferences();
  clientStore.update(
    {
      ...layoutPreferences,
      ...languagePreferencesController.readPreferences(),
      ...themeController.readPreference(),
      latestOnly: localStorage.getItem(LATEST_ONLY_KEY) === "true",
      rawMessagesMode: normalizeMessagesMode(localStorage.getItem(RAW_MESSAGES_MODE_KEY)),
      rawMetadataMode: normalizeMetadataMode(localStorage.getItem(RAW_METADATA_MODE_KEY)),
    },
    { reason: "hydrate-preferences", silent: true },
  );
  languagePreferencesController.applyStaticI18n();
  languagePreferencesController.renderSelectors();
  themeController.applyCurrentTheme({ persist: false });
  themeController.renderSelector();
  paneLayoutController.applyCurrentState({ persist: false });
  const requestedSource = new URLSearchParams(window.location.search).get("source");
  await activeSourceController.initialize(requestedSource);
  els.traceImportButton?.addEventListener("click", () => els.traceImportInput?.click());
  els.traceImportInput?.addEventListener("change", importTraceFromFile);
  languagePreferencesController.bind();
  themeController.bind();
  skillLibraryController.bind();
  rawSearchController.bind();
  traceTimelineController.bind();
  els.rawTree.addEventListener("click", (event) => {
    const lazyPayloadButton = event.target.closest("[data-lazy-payload-ref]");
    if (lazyPayloadButton && els.rawTree.contains(lazyPayloadButton)) {
      event.preventDefault();
      event.stopPropagation();
      loadLazyPayloadForButton(lazyPayloadButton);
      return;
    }
    const retranslateButton = event.target.closest("[data-translation-retranslate]");
    if (retranslateButton && els.rawTree.contains(retranslateButton)) {
      event.preventDefault();
      event.stopPropagation();
      translationActionController.retranslate(retranslateButton.dataset.translationRetranslate);
      return;
    }
    const translationButton = event.target.closest("[data-translation-mode]");
    if (translationButton && els.rawTree.contains(translationButton)) {
      setTranslationMode(translationButton.dataset.translationMode || "source", translationButton.dataset.translationSection || "system");
      return;
    }
    const toolsSchemaFilterButton = event.target.closest("[data-tools-schema-filter]");
    if (toolsSchemaFilterButton && els.rawTree.contains(toolsSchemaFilterButton)) {
      state.responseToolsSchemaFilter = toolsSchemaFilterButton.dataset.toolsSchemaFilter === "invoked" ? "invoked" : "all";
      rawSearchController.contextChanged();
      rawInspectorController.refresh();
      return;
    }
    const messagesModeButton = event.target.closest("[data-messages-mode]");
    if (messagesModeButton && els.rawTree.contains(messagesModeButton)) {
      setMessagesMode(messagesModeButton.dataset.messagesMode || "organized");
      return;
    }
    const metadataModeButton = event.target.closest("[data-metadata-mode]");
    if (metadataModeButton && els.rawTree.contains(metadataModeButton)) {
      setMetadataMode(metadataModeButton.dataset.metadataMode || "organized");
      return;
    }
    const generateButton = event.target.closest("[data-translation-generate]");
    if (generateButton && els.rawTree.contains(generateButton)) {
      translationActionController.generateSection(generateButton.dataset.translationSection || "system");
      return;
    }
    const copyButton = event.target.closest("[data-translation-copy]");
    if (copyButton && els.rawTree.contains(copyButton)) {
      event.preventDefault();
      event.stopPropagation();
      translationActionController.copyBlock(copyButton.dataset.translationCopy, copyButton);
      return;
    }
    const copyAllButton = event.target.closest("[data-translation-copy-all]");
    if (copyAllButton && els.rawTree.contains(copyAllButton)) {
      event.preventDefault();
      event.stopPropagation();
      translationActionController.copySection(copyAllButton.dataset.translationCopyAll, copyAllButton);
      return;
    }
    const toolOriginReturn = event.target.closest("[data-tool-origin-return]");
    if (toolOriginReturn && els.rawTree.contains(toolOriginReturn)) {
      event.preventDefault();
      event.stopPropagation();
      restoreToolOriginResult();
      return;
    }
    const button = event.target.closest("[data-raw]");
    if (!button || !els.rawTree.contains(button)) return;
    rawInspectorController.show(button.dataset.raw, button.dataset.rawSection || "full", { mode: button.dataset.rawMode || "request" });
  });
  document.addEventListener("click", (event) => {
    const retranslateButton = event.target.closest("[data-translation-retranslate]");
    if (!retranslateButton || els.rawTree.contains(retranslateButton)) return;
    event.preventDefault();
    event.stopPropagation();
    translationActionController.retranslate(retranslateButton.dataset.translationRetranslate);
  });
  document.addEventListener("click", (event) => {
    if (els.sessionOverviewDisclosure?.open && !els.sessionOverviewDisclosure.contains(event.target)) {
      els.sessionOverviewDisclosure.removeAttribute("open");
    }
    document.querySelectorAll(".trace-filter-disclosure[open]").forEach((disclosure) => {
      if (!disclosure.contains(event.target)) disclosure.removeAttribute("open");
    });
  });
  turnRailController.bind();
  requestRailController.bind();
  paneLayoutController.bind();
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) activeSourceController.refreshLiveData({ force: true });
  });
  activeSourceController.startAutoRefresh();
}

function loadSource(sourceId, options = {}) {
  return activeSourceController.loadSource(sourceId, options);
}

function resetActiveSourceContext() {
  rawInspectorController.invalidate();
  requestDetailCache.clear();
  if (translationLookupRefreshTimer) window.clearTimeout(translationLookupRefreshTimer);
  translationLookupRefreshTimer = 0;
  toolOriginIndex = new Map();
  translationActionController.invalidate();
  translationCacheController.invalidate();
  state.openSupportingTimelines.clear();
  state.expandedThinking.clear();
  state.selectedAgentBranches.clear();
  state.openAgentDashboards.clear();
  state.toolOriginReturnContext = null;
  state.traceQuery = "";
  state.traceFilter = "all";
  state.traceResultLimit = TRACE_RESULT_PAGE_SIZE;
}

function captureMainPanelScroll() {
  const gap = els.mainPanel.scrollHeight - els.mainPanel.scrollTop - els.mainPanel.clientHeight;
  return {
    scrollTop: els.mainPanel.scrollTop,
    nearBottom: gap < 160,
  };
}

function applyRefreshedSourceData(data, { wasNearBottom = false, scrollTop = 0 } = {}) {
  const turnIds = activeTurnIds(data);
  const activeId = turnIds.includes(state.activeId) ? state.activeId : turnIds.at(-1) || null;
  const activeRequestId = data.requests.some((request) => request.id === state.activeRequestId)
    ? state.activeRequestId
    : data.requests.at(-1)?.id || data.requests[0]?.id || null;
  const activeTimelineRequestId = data.requests.some((request) => request.id === state.activeTimelineRequestId)
    ? state.activeTimelineRequestId
    : activeRequestId;
  clientStore.setSelection(
    { activeSourceId: data.source.id, activeId, activeRequestId, activeTimelineRequestId },
    { reason: "refresh-source" },
  );
  renderAll();
  if (wasNearBottom) {
    els.mainPanel.scrollTop = els.mainPanel.scrollHeight;
  } else {
    els.mainPanel.scrollTop = scrollTop;
  }
  turnRailController.scheduleActiveSync();
}

function applyLoadedSourceData(data, { preserveScroll = false, scrollTop = 0 } = {}) {
  state.data = data;
  rebuildTimelineToolOriginIndex(data);
  const turnIds = activeTurnIds(data);
  const activeId = preserveScroll && turnIds.includes(state.activeId) ? state.activeId : turnIds[0] || null;
  const activeRequestId =
    preserveScroll && data.requests.some((request) => request.id === state.activeRequestId)
      ? state.activeRequestId
      : data.requests[0]?.id || null;
  const activeTimelineRequestId =
    preserveScroll && data.requests.some((request) => request.id === state.activeTimelineRequestId)
      ? state.activeTimelineRequestId
      : activeRequestId;
  clientStore.setSelection(
    { activeSourceId: data.source.id, activeId, activeRequestId, activeTimelineRequestId },
    { reason: "load-source" },
  );
  void skillLibraryController.translationLanguageChanged();
  const url = new URL(window.location.href);
  url.searchParams.set("source", state.activeSourceId);
  window.history.replaceState(null, "", url);
  renderAll();
  if (preserveScroll) els.mainPanel.scrollTop = scrollTop;
  else els.mainPanel.scrollTop = 0;
  turnRailController.scheduleActiveSync();
}

function currentRequestById(requestId) {
  return sourceTimelineController.currentRequest(requestId);
}

async function ensureRequestDetailLoaded(requestId) {
  const request = currentRequestById(requestId);
  if (!request) return null;
  const sourceId = state.data?.source?.id || state.activeSourceId || "";
  return requestDetailCache.ensure(sourceId, request);
}

async function loadLazyPayloadForButton(button) {
  const ref = button?.dataset?.lazyPayloadRef || "";
  const requestId = state.activeRequestId || "";
  const sourceId = state.data?.source?.id || state.activeSourceId || "";
  if (!ref || !requestId || !sourceId) return;
  const status = button.closest(".lazy-payload-placeholder")?.querySelector("[data-lazy-payload-status]");
  button.disabled = true;
  button.textContent = t("lazyPayloadLoading");
  if (status) status.textContent = "";
  const key = `${sourceId}\n${requestId}\n${ref}`;
  let promise = lazyPayloadPromises.get(key);
  if (!promise) {
    promise = api.requestPayload(sourceId, requestId, ref).finally(() => lazyPayloadPromises.delete(key));
    lazyPayloadPromises.set(key, promise);
  }
  try {
    const response = await promise;
    if ((state.data?.source?.id || state.activeSourceId || "") !== sourceId) return;
    const updated = requestDetailCache.update(requestId, (detail) => hydrateLazyPayload(detail, ref, response.payload));
    if (!updated) throw new Error(t("lazyPayloadDetailUnavailable"));
    rawSearchController.contextChanged();
    await rawInspectorController.refresh();
  } catch (error) {
    button.disabled = false;
    button.textContent = t("lazyPayloadRetry");
    if (status) status.textContent = t("lazyPayloadLoadFailed", { message: error.message });
  }
}

async function ensureDetailsForRawSection(request, section) {
  await ensureRequestDetailLoaded(request.id);
  if (section === "system_diff") {
    const previous = previousRequest(currentRequestById(request.id) || request);
    if (previous) await ensureRequestDetailLoaded(previous.id);
  }
  return currentRequestById(request.id) || request;
}

async function rebuildTranslationLookupForCurrentData() {
  await translationCacheController.refreshLookup(state.data?.requests || []);
}

function scheduleTranslationLookupRefresh() {
  if (translationLookupRefreshTimer) return;
  translationLookupRefreshTimer = window.setTimeout(async () => {
    translationLookupRefreshTimer = 0;
    try {
      await rebuildTranslationLookupForCurrentData();
      if (state.activeRequestId && !els.rawTree.classList.contains("empty")) {
        await rawInspectorController.refresh();
      }
    } catch (error) {
      console.warn("peekMyAgent detail translation lookup refresh failed", error);
    }
  }, 0);
}

async function loadTranslationsForActiveSource({ autoRefresh = true, data = state.data } = {}) {
  const sourceId = data?.source?.id || state.activeSourceId || "";
  return translationCacheController.loadContext(
    {
      sourceId,
      targetLanguage: currentTargetLanguage(),
      agents: translationAgentCandidatesForData(data),
      requests: data?.requests || [],
      getRequests: () =>
        state.data?.source?.id === sourceId ? state.data?.requests || [] : data?.requests || [],
    },
    { autoRefresh },
  );
}

function flashButtonLabel(button, text) {
  if (!button) return;
  const original = button.dataset.copyOriginalLabel || button.textContent;
  button.dataset.copyOriginalLabel = original;
  button.textContent = text;
  window.setTimeout(() => {
    button.textContent = button.dataset.copyOriginalLabel || original;
  }, 1400);
}

async function writeClipboard(text, button) {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const textarea = document.createElement("textarea");
      textarea.value = text;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      textarea.remove();
    }
    flashButtonLabel(button, t("copied"));
  } catch (error) {
    console.warn("peekMyAgent clipboard copy failed", error);
    flashButtonLabel(button, t("copyFailed"));
  }
}

function sectionTranslationMaterials(request, section) {
  if (!["system", "developer", "tools", "harness", "response"].includes(section)) return [];
  return translationMaterialsForRequest(request, {
    section,
    extractHarnessParts: extractClientHarnessTranslationParts,
  });
}

function setTranslationMode(mode, section) {
  languagePreferencesController.setTranslationMode(mode);
  rawSearchController.modeChanged();
  if (state.activeRequestId) rawInspectorController.show(state.activeRequestId, section || state.activeRawSection || "full", { mode: state.activeRawMode || "request" });
}

function setMessagesMode(mode) {
  clientStore.setRawView({ rawMessagesMode: normalizeMessagesMode(mode) }, { reason: "set-messages-mode" });
  localStorage.setItem(RAW_MESSAGES_MODE_KEY, state.rawMessagesMode);
  if (state.activeRequestId) {
    rawInspectorController.show(state.activeRequestId, state.activeRawSection || "history", {
      mode: state.activeRawMode || "request",
    });
  }
}

function setMetadataMode(mode) {
  clientStore.setRawView({ rawMetadataMode: normalizeMetadataMode(mode) }, { reason: "set-metadata-mode" });
  localStorage.setItem(RAW_METADATA_MODE_KEY, state.rawMetadataMode);
  if (state.activeRequestId) {
    rawInspectorController.show(state.activeRequestId, "metadata", {
      mode: state.activeRawMode || "request",
    });
  }
}

function renderSessionNav() {
  sessionNavigatorController.render({
    sources: state.sources,
    activeSourceId: state.activeSourceId,
  });
}

async function handleSourceAction(action, source) {
  if (action === "pin") {
    await updateSourceMeta(source.id, { pinned: !source.pinned });
    return;
  }
  if (action === "rename") {
    const title = window.prompt(t("renameSessionPrompt"), source.user_title || source.label);
    if (title == null) return;
    await updateSourceMeta(source.id, { title });
    return;
  }
  if (action === "export") {
    exportTraceSource(source.id);
    return;
  }
  if (action === "archive" || action === "remove") {
    const message =
      source.live_watch_id && source.live_status === "watching"
        ? t("archiveLiveConfirm")
        : t("archiveStaticConfirm");
    if (!window.confirm(message)) return;
    await updateSourceMeta(source.id, { archive: true });
    return;
  }
  if (action === "delete") {
    const message =
      source.live_watch_id && source.live_status === "watching"
        ? t("deleteLiveConfirm")
        : t("deleteStaticConfirm");
    if (!window.confirm(message)) return;
    await updateSourceMeta(source.id, { delete: true });
  }
}

async function handleProjectAction(action, projectGroup) {
  const count = projectGroup.sources.length;
  const project = projectGroup.project;
  if (action === "archive") {
    if (!window.confirm(t("archiveProjectConfirm", { project, count }))) return;
    await updateProjectSources(projectGroup, { archive: true });
    return;
  }
  if (action === "delete") {
    if (!window.confirm(t("deleteProjectConfirm", { project, count }))) return;
    await updateProjectSources(projectGroup, { delete: true });
  }
}

async function exportTraceSource(sourceId) {
  if (!window.confirm(t("exportTraceConfirm"))) return;
  try {
    const response = await api.exportTrace(sourceId);
    const blob = await response.blob();
    const link = document.createElement("a");
    const objectUrl = URL.createObjectURL(blob);
    link.href = objectUrl;
    link.download = contentDispositionFileName(response.headers.get("content-disposition")) || "peekmyagent-trace.peektrace.json.gz";
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
  } catch (error) {
    window.alert(t("exportTraceFailed", { message: error.message }));
  }
}

async function importTraceFromFile(event) {
  const input = event.currentTarget;
  const file = input.files?.[0];
  input.value = "";
  if (!file) return;
  try {
    const response = await api.importTrace(await file.arrayBuffer(), file.name);
    activeSourceController.acceptSources(response.sources || (await api.listSources()), {
      render: true,
      reason: "import-trace",
    });
    if (response.source_id) await loadSource(response.source_id);
  } catch (error) {
    window.alert(t("importTraceFailed", { message: error.message }));
  }
}

async function updateSourceMeta(sourceId, payload) {
  const previousSources = state.sources;
  try {
    const response = await api.updateSource({ id: sourceId, ...payload });
    activeSourceController.acceptSources(response.sources || (await api.listSources()), {
      render: false,
      reason: "update-source-meta",
    });
  } catch (error) {
    console.warn("peekMyAgent source update failed", error);
    window.alert(t("sourceUpdateFailed", { message: error.message }));
    activeSourceController.acceptSources(await api.listSources(), {
      render: true,
      reason: "recover-source-meta",
    });
    return;
  }
  if ((payload.archive || payload.remove || payload.delete) && state.activeSourceId === sourceId) {
    const fallback = preferredSourceAfterCatalogRemoval(state.sources, {
      previousSources,
      removedSourceId: sourceId,
    });
    if (fallback) await loadSource(fallback.id);
    else renderSessionNav();
    return;
  }
  renderSessionNav();
  if (state.activeSourceId === sourceId && Object.prototype.hasOwnProperty.call(payload, "title")) {
    await loadSource(sourceId, { preserveScroll: true });
  }
}

async function updateProjectSources(projectGroup, payload) {
  const previousSources = state.sources;
  const previousActiveSourceId = state.activeSourceId;
  const affectedActiveSource = projectGroup.sources.some((source) => source.id === state.activeSourceId);
  try {
    const response = await api.updateSource({
      project: {
        agent: projectGroup.agent,
        workspace: projectGroup.workspace || "",
        project: projectGroup.project,
      },
      ...payload,
    });
    activeSourceController.acceptSources(response.sources || (await api.listSources()), {
      render: false,
      reason: "update-project-sources",
    });
  } catch (error) {
    console.warn("peekMyAgent project update failed", error);
    window.alert(t("projectUpdateFailed", { message: error.message }));
    activeSourceController.acceptSources(await api.listSources(), {
      render: true,
      reason: "recover-project-sources",
    });
    return;
  }
  if ((payload.archive || payload.remove || payload.delete) && affectedActiveSource) {
    const fallback = preferredSourceAfterCatalogRemoval(state.sources, {
      previousSources,
      removedSourceId: previousActiveSourceId,
    });
    if (fallback) await loadSource(fallback.id);
    else renderSessionNav();
    return;
  }
  renderSessionNav();
}

function renderAll() {
  translationActionController.clearActions();
  renderHeaderSurface();
  renderTimelineSurface({ updateViewControls: false });
  renderComposerSurface();
}

function renderHeaderSurface() {
  const { source, stats, requests } = state.data;
  els.pageTitle.textContent = source.kind === "codex_rollout_pending" ? t("codexPendingTitle") : displaySourceLabel(source.label);
  els.stats.innerHTML = [
    [t("statRequests"), stats.request_count],
    [t("statResponses"), stats.response_count || 0],
    [t("statSubagents"), stats.subagent_instance_count ?? stats.subagent_count],
    [t("statToolUse"), stats.tool_call_count],
    [t("statToolResult"), stats.tool_result_count],
    ["Raw", formatBytes(stats.raw_body_bytes)],
  ]
    .map(
      ([label, value]) => `
        <div class="stats-item">
          <span>${escapeHtml(label)}</span>
          <strong>${escapeHtml(String(value))}</strong>
        </div>
      `,
    )
    .join("");
  renderViewControls();
  els.watchSummary.innerHTML = renderProgressiveLoadNotice(state.data?.partial);
  els.sessionInfoBody.innerHTML = renderSessionInfo(source, stats, requests);
  renderSessionNav();
  bindWatchControls();
}

function renderViewControls() {
  const captureMode = state.data?.source?.workbench?.capture_label || "";
  const captureModeLabel = captureMode ? captureLabelText(captureMode) : t("sessionInfo");
  const captureModeHelp = captureMode ? captureLabelHelp(captureMode) : t("sessionInfo");
  const latestOnlyActive = state.latestOnly && !traceQueryActive();
  const latestOnlyHelp = traceQueryActive()
    ? t("latestDisabledBySearch")
    : latestOnlyActive
      ? t("latestOnlyEnabledHelp")
      : t("latestOnly");
  els.viewControls.innerHTML = `<button class="latest-only-control ${latestOnlyActive ? "active" : ""}" type="button" data-latest-only aria-pressed="${escapeHtml(String(latestOnlyActive))}" aria-label="${escapeHtml(latestOnlyHelp)}" ${traceQueryActive() ? "disabled" : ""}>
    <svg class="ui-icon latest-only-glyph" aria-hidden="true"><use href="#icon-list-end"></use></svg>
    <span class="control-tooltip" aria-hidden="true">${escapeHtml(latestOnlyHelp)}</span>
  </button>`;
  els.sessionOverviewActions.innerHTML =
    `<button class="session-overview-action session-info-trigger" type="button" data-session-info title="${escapeHtml(captureModeHelp)}">
      <span>${escapeHtml(t("captureMode"))}</span>
      <strong>${escapeHtml(captureModeLabel)}</strong>
    </button>`;
  bindViewControlEvents();
  bindSessionInfoControls();
}

function renderTimelineSurface({ updateViewControls = true } = {}) {
  if (!state.data) return;
  translationActionController.clearActions("timeline");
  if (updateViewControls) renderViewControls();
  const { source, requests } = state.data;
  const timelineView = currentTimelineView();
  traceTimelineController.render({
    queryHtml: renderTraceQueryBarView({
      timelineView,
      query: state.traceQuery,
      filter: state.traceFilter,
      resultPageSize: TRACE_RESULT_PAGE_SIZE,
      translate: t,
      escapeHtml,
    }),
    timelineHtml: requests.length
      ? timelineView.filteredTurns.length
        ? renderTurnTimelineView({
            turnWindowOrTurns: timelineView.turnWindow,
            requests,
            requestExcerpt,
            renderTurnGroup,
            translate: t,
            escapeHtml,
          })
        : renderTraceNoResultsView({ translate: t, escapeHtml })
      : renderEmptyTimelineView({ summary: source.workbench, translate: t, escapeHtml }),
    activeTurnId: state.activeId,
    activeRequestId: state.activeTimelineRequestId,
  });
  renderNavigationRails();
}

function renderComposerSurface() {
  if (!state.data) return;
  agentComposerController.render(state.data.source);
}

function renderProgressiveLoadNotice(partial) {
  const error = sourceTimelineController.progressiveLoadError;
  if (!partial?.has_more && !error) return "";
  const loaded = partial?.loaded_request_count || state.data?.requests?.length || 0;
  const total = partial?.total_request_count || state.data?.stats?.request_count || loaded;
  const message = error
    ? t("traceFullLoadFailed", { message: error })
    : t("traceInitialLoading", { loaded, total });
  return `
    <div class="progressive-load-notice ${error ? "error" : ""}">
      <span class="progressive-load-dot" aria-hidden="true"></span>
      <span>${escapeHtml(message)}</span>
    </div>
  `;
}

function traceQueryActive() {
  return state.traceFilter !== "all" || Boolean(String(state.traceQuery || "").trim());
}

function currentTimelineView(data = state.data) {
  return buildTraceTimelineView({
    turns: data?.turns || [],
    requests: data?.requests || [],
    query: state.traceQuery,
    filter: state.traceFilter,
    resultLimit: state.traceResultLimit,
    latestOnly: state.latestOnly,
    activeId: state.activeId,
    requestExcerpt,
  });
}

function renderSessionInfo(source, stats, requests) {
  const summary = source.workbench;
  if (!summary) return renderSessionRequestFacts(requests);
  const watchText = summary.watch_ids?.length ? summary.watch_ids.join(", ") : t("emptyNotRecorded");
  const conversationText = summary.conversation_ids?.length ? summary.conversation_label : t("archivedByWatch");
  const redactionText = summary.redaction_count ? t("redactionCount", { count: summary.redaction_count }) : t("noHeaderRedaction");
  return `
    <section class="summary-hero" aria-label="${escapeHtml(t("sessionSummaryAria"))}">
      <div class="summary-head">
        <div>
          <p class="eyeline">${escapeHtml(t("transparencyWorkbench"))}</p>
          <h3>${escapeHtml(summary.agent)} · ${escapeHtml(summary.mode)}</h3>
          <p class="summary-note">${escapeHtml(summary.project)} · ${escapeHtml(captureLabelText(summary.capture_label))} · ${escapeHtml(summary.status)}</p>
        </div>
        <div class="summary-badges">
          <span class="badge ${summary.capture_label === "exact proxy capture" ? "exact" : "partial"}" title="${escapeHtml(captureLabelHelp(summary.capture_label))}">${escapeHtml(captureLabelText(summary.capture_label))}</span>
          ${stats.subagent_instance_count ? `<span class="badge subagent">${escapeHtml(t("subagentInstanceCount", { count: stats.subagent_instance_count }))}</span>` : ""}
          ${stats.subagent_count ? `<span class="badge subagent muted">${escapeHtml(t("subagentRequestCount", { count: stats.subagent_count }))}</span>` : ""}
          <span class="badge ${summary.redaction_count ? "risk" : "muted"}">${escapeHtml(redactionText)}</span>
        </div>
      </div>
      <div class="summary-grid">
        ${renderSummaryMetric("Agent", summary.agent)}
        ${renderSummaryMetric(t("project"), summary.project)}
        ${renderSummaryMetric("Watch", watchText)}
        ${renderSummaryMetric(t("session"), conversationText)}
        ${renderSummaryMetric(t("statRequests"), t("itemCount", { count: stats.request_count }))}
        ${renderSummaryMetric("Raw", formatBytes(stats.raw_body_bytes))}
      </div>
      ${renderSessionRequestFacts(requests)}
      ${renderLiveWatchActions(source)}
    </section>
  `;
}

function renderSessionRequestFacts(requests) {
  if (!requests?.length) return "";
  const first = requests[0];
  const last = requests[requests.length - 1];
  return `
    <section class="session-facts" aria-label="${escapeHtml(t("defaultRequestInfo"))}">
      <h3>${escapeHtml(t("defaultRequestInfo"))}</h3>
      <div class="summary-grid compact">
        ${renderSummaryMetric("Endpoint", joinUnique(requests.map((request) => [request.method, request.path].filter(Boolean).join(" "))))}
        ${renderSummaryMetric("Model", joinUnique(requests.map((request) => request.model)))}
        ${renderSummaryMetric("Provider", joinUnique(requests.map((request) => request.summary?.protocol?.provider_label || providerLabel(request.provider))))}
        ${renderSummaryMetric("Protocol", joinUnique(requests.map((request) => request.summary?.protocol?.protocol_label || protocolLabel(request.protocol))))}
        ${renderSummaryMetric(t("extension"), joinUnique(requests.flatMap((request) => request.summary?.protocol?.extensions || []).map(extensionLabel)) || t("none"))}
        ${renderSummaryMetric("Debug source", joinUnique(requests.map((request) => request.debug_source)))}
        ${renderSummaryMetric(t("firstCapture"), formatTimestamp(first.captured_at))}
        ${renderSummaryMetric(t("lastCapture"), formatTimestamp(last.captured_at))}
        ${renderSummaryMetric(t("session"), joinUnique(requests.map((request) => shortId(request.conversation_id))))}
      </div>
    </section>
  `;
}

function renderLiveWatchActions(source) {
  if (!source.live_watch_id) return "";
  const stopped = source.live_status !== "watching";
  return `
    <div class="watch-control-bar" data-watch-controls>
      <div>
        <strong>${escapeHtml(stopped ? t("watchStopped") : t("watchRunning"))}</strong>
        <span>${escapeHtml(stopped ? t("watchStoppedNote") : t("watchRunningNote"))}</span>
      </div>
      <div class="watch-control-actions">
        ${
          stopped
            ? ""
            : `<button class="secondary-button small" type="button" data-watch-action="stop">${escapeHtml(t("stopWatch"))}</button>
               <button class="danger-button small" type="button" data-watch-action="clear">${escapeHtml(t("stopAndClear"))}</button>`
        }
        ${stopped ? `<button class="danger-button small" type="button" data-watch-action="clear">${escapeHtml(t("clearEntry"))}</button>` : ""}
      </div>
    </div>
  `;
}

function bindWatchControls() {
  document.querySelectorAll("[data-watch-action]").forEach((button) => {
    button.addEventListener("click", () => stopActiveWatch(button.dataset.watchAction === "clear"));
  });
}

function bindSessionInfoControls() {
  document.querySelectorAll("[data-session-info]").forEach((button) => {
    button.addEventListener("click", showSessionInfoModal);
  });
  if (state.sessionInfoControlsBound) return;
  state.sessionInfoControlsBound = true;
  document.querySelectorAll("[data-session-info-close]").forEach((button) => {
    button.addEventListener("click", hideSessionInfoModal);
  });
  els.sessionInfoModal.addEventListener("click", (event) => {
    if (event.target === els.sessionInfoModal) hideSessionInfoModal();
  });
}

function showSessionInfoModal() {
  els.sessionOverviewDisclosure?.removeAttribute("open");
  els.sessionInfoModal.classList.remove("hidden");
  els.sessionInfoModal.setAttribute("aria-hidden", "false");
}

function hideSessionInfoModal() {
  els.sessionInfoModal.classList.add("hidden");
  els.sessionInfoModal.setAttribute("aria-hidden", "true");
}

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !els.sessionInfoModal.classList.contains("hidden")) hideSessionInfoModal();
  if (event.key === "Escape") els.sessionOverviewDisclosure?.removeAttribute("open");
});

async function stopActiveWatch(clear) {
  if (!state.data?.source?.live_watch_id) return;
  try {
    await api.stopWatch({
      id: state.data.source.id,
      clear,
    });
    activeSourceController.acceptSources(await api.listSources(), {
      render: true,
      reason: "stop-watch",
    });
    if (clear) {
      const first = state.sources.find((source) => source.available) || state.sources[0];
      if (first) await loadSource(first.id);
      return;
    }
    await loadSource(state.data.source.id);
  } catch (error) {
    showSessionInfoModal();
    els.sessionInfoBody.insertAdjacentHTML(
      "beforeend",
      `<div class="inline-error"><strong>${escapeHtml(t("watchActionFailed"))}</strong><span>${escapeHtml(error.message)}</span></div>`,
    );
  }
}

function renderSummaryMetric(label, value) {
  return `
    <div class="summary-metric">
      <span>${escapeHtml(label)}</span>
      <strong>${escapeHtml(value || t("emptyNotRecorded"))}</strong>
    </div>
  `;
}

function requestDisplayTitle(request) {
  return buildTimelineRequestIdentity(request, {
    translate: t,
    cleanText: cleanDisplayText,
    preview: shortPreview,
  }).title;
}

function requestExcerpt(request) {
  return buildTimelineRequestIdentity(request, {
    translate: t,
    cleanText: cleanDisplayText,
    preview: shortPreview,
  }).excerpt;
}

function commandMessageLabel(commandMessage) {
  return timelineCommandMessageLabel(commandMessage);
}

function commandMessagePreview(commandMessage) {
  return timelineCommandMessagePreview(commandMessage, {
    cleanText: cleanDisplayText,
    preview: shortPreview,
  });
}

function renderTurnRail() {
  turnRailController.render();
}

function renderRequestRail() {
  requestRailController.render();
}

function renderNavigationRails() {
  renderTurnRail();
  renderRequestRail();
}

function railTurnUniverse(data = state.data) {
  return currentTimelineView(data).railTurns.filter((turn) => turn.kind !== "independent_background");
}

function activeTurnRequestUniverse() {
  const timelineView = currentTimelineView();
  const turn = [...(timelineView.turnWindow?.turns || []), ...(timelineView.filteredTurns || [])]
    .find((item) => item.id === state.activeId);
  if (!turn) return [];
  return conversationTimelineRequestsForTurn({
    turn,
    requestMap: new Map((state.data?.requests || []).map((request) => [request.id, request])),
    agentTrace: state.data?.agent_trace,
    includeBranchRequests: Boolean(turn.trace_filter_active),
  });
}

function activeTurnIds(data = state.data) {
  return railTurnUniverse(data).map((turn) => turn.id);
}

function turnTitleText(turn) {
  if (turn.command_message) return commandMessagePreview(turn.command_message);
  return cleanDisplayText(turn.user_input || turn.title || `#${turn.first_request_index || ""}-${turn.last_request_index || ""}`) || `Turn ${turn.index}`;
}

function turnNavigationPrompt(turn) {
  return turn.command_message
    ? commandMessagePreview(turn.command_message)
    : cleanDisplayText(turn.user_input || turn.title || "");
}

function requestNavigationPrompt(request) {
  const turn = state.data?.turns?.find((item) => item.id === request.turn_id);
  const entry = request.summary?.entry;
  if (request.summary?.command_message) return commandMessagePreview(request.summary.command_message);
  return cleanDisplayText(
    request.summary?.current_user ||
      (entry?.kind === "user_input" ? entry.text : "") ||
      turnNavigationPrompt(turn || {}),
  );
}

function renderNavItem(request) {
  const title = requestDisplayTitle(request);
  return `
    <button class="nav-item" type="button" data-jump="${escapeHtml(request.id)}">
      <span class="nav-index">${request.request_index}</span>
      <span>
        <span class="nav-title">
          ${escapeHtml(title)}
          ${request.is_subagent ? '<span class="badge subagent">subagent</span>' : ""}
        </span>
        <span class="nav-excerpt">${escapeHtml(requestExcerpt(request))}</span>
      </span>
    </button>
  `;
}

function renderTurnGroup(turn, requestMap) {
  const requests = conversationTimelineRequestsForTurn({
    turn,
    requestMap,
    agentTrace: state.data?.agent_trace,
    includeBranchRequests: Boolean(turn.trace_filter_active),
  });
  if (turn.kind === "independent_background") return renderIndependentBackgroundGroup(turn, requests);
  if (turn.trace_filter_active) {
    return `
      <section class="turn-group trace-match-turn" id="${escapeHtml(turn.id)}" data-turn-group="${escapeHtml(turn.id)}">
        <header class="turn-header">
          <div class="turn-heading">
            <span class="turn-number">${escapeHtml(t("traceTurnMatches", { index: turn.index, count: turn.trace_match_count || requests.length }))}</span>
            <span class="trace-match-turn-title">${escapeHtml(turnTitleText(turn))}</span>
          </div>
        </header>
        ${traceFilterShowsMechanismStory(turn.trace_filter) ? renderTurnStoryForTurn(turn, requestMap) : ""}
        ${(turn.agent_branches || []).length ? renderAgentBranchesForTurn(turn) : ""}
        <div class="turn-request-list trace-match-requests">${requests.map(renderTurnRequest).join("")}</div>
      </section>
    `;
  }
  const lead = findTurnLeadRequest(requests, turn);
  let primaryRequests = requests.filter(isPrimaryTurnRequest);
  // Always pin the turn's defining user input to the top — even when it was
  // classified parent_spawn (and so isn't "primary") — so the user message
  // always precedes the multi-agent dashboard and the work it triggered.
  if (lead) primaryRequests = [lead, ...primaryRequests.filter((request) => request.id !== lead.id)];
  const primaryIds = new Set(primaryRequests.map((request) => request.id));
  const responseRequests = requests.filter((request) => !primaryIds.has(request.id) && !isPrimaryTurnRequest(request) && isTurnResponseRequest(request));
  const supportingRequests = requests.filter((request) => !primaryIds.has(request.id) && !isTurnResponseRequest(request));
  return `
    <section class="turn-group" id="${escapeHtml(turn.id)}" data-turn-group="${escapeHtml(turn.id)}">
      <header class="turn-header">
        <div class="turn-heading">
          <span class="turn-number">Turn ${escapeHtml(turn.index)}</span>
        </div>
      </header>
      ${renderTurnStoryForTurn(turn, requestMap)}
      ${renderPrimaryRequestsWithAgentDashboard(primaryRequests, lead, turn)}
      ${responseRequests.length ? `<div class="turn-request-list response-requests">${responseRequests.map(renderTurnRequest).join("")}</div>` : ""}
      ${renderSupportingRequests(supportingRequests, turn.id)}
    </section>
  `;
}

function renderPrimaryRequestsWithAgentDashboard(primaryRequests, lead, turn) {
  const hasAgents = Boolean((turn.agent_branches || []).length);
  if (!primaryRequests.length) return hasAgents ? renderAgentBranchesForTurn(turn) : "";
  if (!hasAgents) {
    return `<div class="turn-request-list primary-requests">${primaryRequests.map((request) => renderTurnRequest(request, request.id === lead?.id ? turn : null)).join("")}</div>`;
  }
  const [firstRequest, ...remainingRequests] = primaryRequests;
  return `
    <div class="turn-request-list primary-requests">${renderTurnRequest(firstRequest, firstRequest.id === lead?.id ? turn : null)}</div>
    ${renderAgentBranchesForTurn(turn)}
    ${remainingRequests.length ? `<div class="turn-request-list primary-requests">${remainingRequests.map(renderTurnRequest).join("")}</div>` : ""}
  `;
}

function renderIndependentBackgroundGroup(turn, requests) {
  const hint = turn.source_hint || requests[0]?.source_hint || {};
  const label = hint.label_key ? t(hint.label_key) : hint.label || t("independentBackgroundTimeline");
  const note = hint.note_key ? t(hint.note_key) : t("independentBackgroundNote");
  return `
    <section class="turn-group independent-background-group" id="${escapeHtml(turn.id)}" data-turn-group="${escapeHtml(turn.id)}">
      <header class="independent-background-header">
        <span class="independent-background-kicker">${escapeHtml(t("independentBackgroundTimeline"))}</span>
        <strong>${escapeHtml(label)}</strong>
        <span>${escapeHtml(t("independentBackgroundRelation"))}</span>
      </header>
      <p class="independent-background-note">${escapeHtml(note)}</p>
      <div class="turn-request-list background-requests">${requests.map(renderTurnRequest).join("")}</div>
    </section>
  `;
}

function renderTurnStoryForTurn(turn, requestMap) {
  const requestIds = turn.all_request_ids || turn.request_ids || [];
  const view = buildTurnStoryView({
    turn,
    requests: requestIds.map((id) => requestMap.get(id)).filter(Boolean),
    agentTrace: state.data?.agent_trace,
    translate: t,
  });
  return renderTurnStoryView(view, { translate: t, escapeHtml });
}

function isPrimaryTurnRequest(request) {
  return isPrimaryTimelineRequest(request, { cleanText: cleanDisplayText });
}

function isTurnResponseRequest(request) {
  return isTimelineResponseRequest(request);
}

function renderSupportingRequests(requests, turnId) {
  if (!requests.length) return "";
  const open = state.openSupportingTimelines.has(turnId);
  return `
    <details class="turn-supporting-requests" ${open ? "open" : ""}>
      <summary data-supporting-timeline-toggle="${escapeHtml(turnId)}">${escapeHtml(t("supportingTimeline", { count: requests.length }))}</summary>
      ${
        open
          ? `<div class="turn-request-list supporting-requests">
              ${requests.map(renderTurnRequest).join("")}
            </div>`
          : ""
      }
    </details>
  `;
}

function renderAgentBranchesForTurn(turn) {
  const trace = state.data?.agent_trace;
  const view = buildAgentGraphView({
    turn,
    trace,
    selectedBranchId: state.selectedAgentBranches.get(turn.id) || null,
    dashboardOpen: state.openAgentDashboards.has(turn.id),
  });
  const selectedRequestIds = view?.selectedBranch?.branch?.request_ids || [];
  const selectedTimelineHtml = view?.dashboardOpen ? selectedRequestIds
    .map((requestId) => currentRequestById(requestId))
    .filter(Boolean)
    .map((request) => renderRequestCard(request, { includeSubagentContent: true }))
    .join("") || "" : "";
  return renderAgentGraphView(view, {
    translate: t,
    escapeHtml,
    shortPreview,
    selectedTimelineHtml,
  });
}

function renderAgentBranchesForTurnInPlace(turn) {
  const current = els.timeline.querySelector(`[data-agent-dashboard="${cssEscape(turn.id)}"]`);
  if (!current) return false;
  current.outerHTML = renderAgentBranchesForTurn(turn);
  traceTimelineController.syncActiveRequest(state.activeTimelineRequestId);
  return true;
}

function toggleAgentDashboard(turnId) {
  if (!turnId) return;
  if (state.openAgentDashboards.has(turnId)) state.openAgentDashboards.delete(turnId);
  else state.openAgentDashboards.add(turnId);
  const turn = state.data?.turns?.find((item) => item.id === turnId);
  if (!turn || !renderAgentBranchesForTurnInPlace(turn)) renderTimelineSurface();
}

function requestAgentBranchStatusLabel(status) {
  if (status === "returned") return t("returned");
  if (status === "completed") return t("completed");
  if (status === "running") return t("running");
  return t("unknown");
}

function renderProviderUsageStats(request) {
  return renderRequestAgentBranchStat(request);
}

function renderRequestAgentBranchStat(request) {
  const branch = request.trace?.agent_branch;
  const agentId = branch?.agent_id || request.trace?.agent_instance_id || request.trace?.claude_agent_id || null;
  if (!agentId && !request.is_subagent) return "";
  const fallbackLabel = branch?.index ? `${t("subagentShort")}${branch.index}` : t("subagentShort");
  const label = cleanDisplayText(branch?.label || "") ? shortPreview(cleanDisplayText(branch.label), 28) : fallbackLabel;
  const titleParts = [
    branch?.label ? t("branchTooltipLabel", { label: branch.label }) : "",
    branch?.agent_type ? t("typeTooltipLabel", { type: branch.agent_type }) : "",
    agentId ? `x-claude-code-agent-id：${agentId}` : "",
    branch?.status ? t("statusTooltipLabel", { status: requestAgentBranchStatusLabel(branch.status) }) : "",
  ].filter(Boolean);
  const text = escapeHtml(label);
  const title = escapeHtml(titleParts.join("；") || t("subagentSourceTooltip"));
  if (branch?.id) {
    return `<button class="stat-chip subagent jumpable" type="button" data-agent-branch-jump="${escapeHtml(branch.id)}" title="${title} ${escapeHtml(t("jumpToBranchTooltip"))}">${text}</button>`;
  }
  return `<span class="stat-chip subagent" title="${title}">${text}</span>`;
}

function renderUpstreamEntry(
  request,
  evidenceView = buildRequestEvidenceView(request, { translate: t }),
  { includeSubagentContent = false } = {},
) {
  const expanded = !isTimelineSemanticEvent(request) && state.upstreamExpanded.has(request.id);
  const meta = renderProviderUsageStats(request);
  const view = buildTimelineUpstreamView(request, {
    translate: t,
    cleanText: cleanDisplayText,
    preview: shortPreview,
    serialize: stableJson,
    formatCompactNumber,
    includeSubagentContent,
  });
  return renderTimelineUpstreamEntryView({
    entry: {
      ...view,
      ownerAria: t("ownerAria"),
      metaHtml: meta,
      actionsHtml: renderUpstreamQuickActions(request, expanded, evidenceView),
    },
    escapeHtml,
  });
}

function renderUpstreamQuickActions(request, expanded, evidenceView = buildRequestEvidenceView(request, { translate: t })) {
  return renderTimelineUpstreamQuickActionsView({
    requestId: request.id,
    expanded,
    expandable: !isTimelineSemanticEvent(request),
    summaryOnly: true,
    sections: timelineUpstreamQuickSections(request),
    expandLabel: evidenceView.upstream.expandLabel,
    collapseLabel: evidenceView.upstream.collapseLabel,
    rawTitle: evidenceView.upstream.rawTitle,
    translate: t,
    escapeHtml,
  });
}

function shouldShowTimelineRequestContent(request) {
  return requestShowsTimelineContent(request, { cleanText: cleanDisplayText });
}

function renderTurnRequest(request, turnInput = null) {
  return renderRequestCard(request, { turnInput });
}

function renderRequestCard(request, options = {}) {
  const semanticEvent = isTimelineSemanticEvent(request);
  const evidenceView = buildRequestEvidenceView(request, { translate: t });
  const assistantResponse = shouldShowTimelineAssistantResponse(request) ? renderAssistantResponse(request) : "";
  const toolExchange = renderToolExchange(request);
  const upstreamOpen = !semanticEvent && state.upstreamExpanded.has(request.id);
  return renderTimelineRequestCardView({
    requestId: request.id,
    requestIndex: request.request_index,
    upstreamOpen,
    upstreamEntryHtml: options.turnInput
      ? renderTurnInputEntry(request, options.turnInput, evidenceView)
      : renderUpstreamEntry(request, evidenceView, {
          includeSubagentContent: Boolean(options.includeSubagentContent),
        }),
    upstreamBodyHtml: upstreamOpen ? renderUpstreamDetailsBody(request) : renderCollapsedUpstreamPlaceholder(request),
    toolExchangeHtml: toolExchange,
    assistantResponseHtml: assistantResponse,
    showUpstreamDetails: false,
    upstreamDetailsLabel: evidenceView.upstream.detailsLabel,
    translate: t,
    escapeHtml,
  });
}

function renderUpstreamDetailsBody(request) {
  if (requestNeedsDetail(request)) {
    const error = requestDetailCache.errorFor(request.id);
    return `
      <div class="request-body">
        ${error ? renderRequestDetailError(error) : renderRequestDetailLoading()}
      </div>
    `;
  }
  return renderUpstreamDetailView(buildUpstreamDetailView(request, { cleanText: cleanDisplayText }), {
    translate: t,
    escapeHtml,
    renderPre,
    renderMarkdown: renderSafeMarkdown,
    formatBytes,
    formatCharCount,
    formatCompactNumber,
    formatPercent,
    shortId,
    shortPreview,
    commandMessageLabel,
    messageKindLabel,
  });
}

function renderCollapsedUpstreamPlaceholder(request) {
  return `
    <div class="request-body request-body-placeholder" aria-hidden="true">
      <span>${escapeHtml(t("upstreamLazyPlaceholder", { index: request.request_index }))}</span>
    </div>
  `;
}

function renderTurnInputEntry(request, turn, evidenceView = buildRequestEvidenceView(request, { translate: t })) {
  const expanded = state.upstreamExpanded.has(request.id);
  const meta = renderProviderUsageStats(request);
  const view = buildTimelineTurnInputView(request, turn, {
    translate: t,
    cleanText: cleanDisplayText,
    preview: shortPreview,
  });
  return renderTimelineUpstreamEntryView({
    entry: {
      ...view,
      ownerAria: t("ownerAria"),
      metaHtml: meta,
      actionsHtml: renderUpstreamQuickActions(request, expanded, evidenceView),
    },
    escapeHtml,
  });
}

function messageKindLabel(kind, role) {
  return timelineMessageKindLabel(kind, role, t);
}

function shortPreview(value, limit) {
  const text = String(value || "").replace(/\s+/g, " ").trim();
  if (text.length <= limit) return text;
  return `${text.slice(0, limit)}...`;
}

function markdownPreview(value, limit) {
  const text = cleanDisplayText(value);
  if (text.length <= limit) return text;
  return `${text.slice(0, limit).trimEnd()}...`;
}

function renderToolExchange(request) {
  const view = buildTimelineToolExchangeView(request, { priorToolCalls: priorTimelineToolCalls(request) });
  if (!view) return "";
  return renderTimelineToolExchangeView({
    requestId: request.id,
    requestIndex: request.request_index,
    pairs: view.pairs,
    translate: t,
    escapeHtml,
  });
}

function priorTimelineToolCalls(request) {
  return toolOriginIndex.get(request?.id) || [];
}

function rebuildTimelineToolOriginIndex(data = state.data) {
  toolOriginIndex = buildTimelineToolOriginIndex(data?.requests || []);
}

function renderAssistantResponse(request) {
  const expanded = state.responseExpanded.has(request.id);
  const view = buildTimelineAssistantResponseView(request, {
    expanded,
    translate: t,
    cleanText: cleanDisplayText,
    preview: shortPreview,
    markdownPreview,
    formatCharCount,
  });
  if (!view) return "";
  return renderTimelineAssistantResponseView({
    view: {
      ...view,
      thinking: buildAssistantThinkingView(view.thinking, request),
    },
    translate: t,
    escapeHtml,
    renderMarkdown: renderSafeMarkdown,
    renderTranslationMarkdown: renderMarkdownPreview,
    renderPre,
  });
}

function buildAssistantThinkingView(thinking, request) {
  if (!thinking?.text) return null;
  const translation = translatedTextForKind(translatedTextFor, "assistant_thinking", thinking.text);
  const actionId = translationActionController.registerAction({
    kind: "assistant_thinking",
    sourceText: thinking.text,
    section: "response",
    requestId: request.id,
    surface: "timeline",
    metadata: { source: "response.thinking" },
  });
  return {
    ...thinking,
    requestId: request.id,
    label: t("thinkingLabel"),
    translation,
    actionId,
    actionLabel: state.translationGenerate.loading
      ? t("translatingThinking")
      : translation
        ? t("retranslateThinking")
        : t("translateThinking"),
    translationLoading: state.translationGenerate.loading,
    expanded: state.expandedThinking.has(request.id),
  };
}

function rawSectionData(request, section) {
  return buildRawSectionData(request, section, {
    translate: t,
    harnessMaterials: section === "harness" ? sectionTranslationMaterials(request, "harness") : [],
  });
}

function renderRawDetail(title, value) {
  return renderRawDetailView({ title, value, escapeHtml, renderJson });
}

function renderPre(text) {
  return `<pre>${escapeHtml(text)}</pre>`;
}

function bindViewControlEvents() {
  els.viewControls.querySelectorAll("[data-latest-only]").forEach((button) => {
    button.addEventListener("click", toggleLatestOnly);
  });
}

function jumpToTurn(turnId, scroll = true) {
  if (!turnId) return;
  clientStore.setSelection({ activeId: turnId }, { reason: "jump-to-turn" });
  renderTimelineSurface();
  markActiveTurn(turnId, scroll);
}

function jumpToRequest(requestId) {
  if (!requestId) return;
  const request = state.data?.requests?.find((item) => item.id === requestId);
  if (!request) return;
  let needsRender = false;
  if (request.turn_id && request.turn_id !== state.activeId) {
    clientStore.setSelection({ activeId: request.turn_id }, { reason: "jump-to-request-turn" });
    needsRender = true;
  }
  const agentBranch = agentBranchForRequest(requestId);
  if (agentBranch && request.turn_id) {
    if (!state.openAgentDashboards.has(request.turn_id)) {
      state.openAgentDashboards.add(request.turn_id);
      needsRender = true;
    }
    if (state.selectedAgentBranches.get(request.turn_id) !== agentBranch.id) {
      state.selectedAgentBranches.set(request.turn_id, agentBranch.id);
      needsRender = true;
    }
  }
  if (!needsRender && !els.timeline.querySelector(`[data-card="${cssEscape(requestId)}"]`) && request.turn_id) {
    state.openSupportingTimelines.add(request.turn_id);
    needsRender = true;
  }
  if (needsRender) renderTimelineSurface();
  markActiveTimelineRequest(requestId, true);
}

function agentBranchForRequest(requestId) {
  return (state.data?.agent_trace?.branches || []).find((branch) => (branch.request_ids || []).includes(requestId)) || null;
}

function showToolOrigin({ originRequestId, resultRequestId, resultRequestIndex, callId } = {}) {
  if (!originRequestId || !resultRequestId) return;
  const originRequest = currentRequestById(originRequestId);
  const resultRequest = currentRequestById(resultRequestId);
  if (!originRequest || !resultRequest) return;
  state.toolOriginReturnContext = {
    originRequestId,
    resultRequestId,
    resultRequestIndex: Number(resultRequestIndex || resultRequest.request_index || 0),
    callId: callId || "",
  };
  jumpToRequest(originRequestId);
  rawInspectorController.show(originRequestId, "tool_calls", { mode: "response" });
}

function restoreToolOriginResult() {
  const context = state.toolOriginReturnContext;
  if (!context?.resultRequestId) return;
  state.toolOriginReturnContext = null;
  jumpToRequest(context.resultRequestId);
  rawInspectorController.show(context.resultRequestId, "tool_results", { mode: "request" });
}

function jumpToAgentBranch(branchId) {
  if (!branchId) return;
  const turn = state.data?.turns?.find((item) => (item.agent_branches || []).includes(branchId));
  let needsRender = false;
  if (turn) {
    if (state.activeId !== turn.id) {
      clientStore.setSelection({ activeId: turn.id }, { reason: "jump-to-agent-branch" });
      needsRender = true;
    }
    state.selectedAgentBranches.set(turn.id, branchId);
    state.openAgentDashboards.add(turn.id);
  }
  if (needsRender || !turn || !renderAgentBranchesForTurnInPlace(turn)) renderTimelineSurface();
  const target = document.querySelector(`[data-agent-selected-branch="${cssEscape(branchId)}"]`);
  if (!target) return;
  const turnElement = target.closest("[data-turn-group]");
  if (turnElement?.dataset.turnGroup && turnElement.dataset.turnGroup !== state.activeId) markActiveTurn(turnElement.dataset.turnGroup, false);
  scrollElementIntoView(target, { blockOffset: 90 });
  target.classList.add("focus");
  setTimeout(() => target.classList.remove("focus"), 1800);
}

function selectAgentBranch(branchId) {
  if (!branchId) return;
  const turn = state.data?.turns?.find((item) => (item.agent_branches || []).includes(branchId));
  if (!turn) return;
  state.selectedAgentBranches.set(turn.id, branchId);
  state.openAgentDashboards.add(turn.id);
  if (!renderAgentBranchesForTurnInPlace(turn)) renderTimelineSurface();
}

function scrollElementIntoView(target, { blockOffset = 0 } = {}) {
  const scroller = nearestScrollParent(target);
  if (!scroller || scroller === document.scrollingElement || scroller === document.documentElement || scroller === document.body) {
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    return;
  }
  const targetRect = target.getBoundingClientRect();
  const scrollerRect = scroller.getBoundingClientRect();
  scroller.scrollTo({
    top: scroller.scrollTop + targetRect.top - scrollerRect.top - blockOffset,
  });
}

function nearestScrollParent(element) {
  let current = element?.parentElement || null;
  while (current) {
    const style = getComputedStyle(current);
    if (/(auto|scroll)/.test(`${style.overflow}${style.overflowY}${style.overflowX}`) && current.scrollHeight > current.clientHeight) return current;
    current = current.parentElement;
  }
  return document.scrollingElement;
}

function toggleUpstreamDetails(requestId) {
  if (!requestId) return;
  const nextOpen = !state.upstreamExpanded.has(requestId);
  if (nextOpen) state.upstreamExpanded.add(requestId);
  else state.upstreamExpanded.delete(requestId);
  renderTimelineSurface();
  const panel = document.querySelector(`[data-upstream-panel="${cssEscape(requestId)}"]`);
  if (nextOpen) {
    const internalWrapper = panel?.closest(".turn-internal-request");
    if (internalWrapper) internalWrapper.open = true;
    panel?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    ensureRequestDetailLoaded(requestId)
      .then(() => {
        if (state.upstreamExpanded.has(requestId)) renderTimelineSurface();
      })
      .catch(() => {
        if (state.upstreamExpanded.has(requestId)) renderTimelineSurface();
      });
  }
  updateUpstreamToggleButtons(requestId, nextOpen);
}

function syncUpstreamDetailsState(panel) {
  const requestId = panel?.dataset?.upstreamPanel;
  if (!requestId) return;
  const open = Boolean(panel.open);
  if (open === state.upstreamExpanded.has(requestId)) return;
  if (open) state.upstreamExpanded.add(requestId);
  else state.upstreamExpanded.delete(requestId);
  renderTimelineSurface();
  if (open) {
    ensureRequestDetailLoaded(requestId)
      .then(() => {
        if (state.upstreamExpanded.has(requestId)) renderTimelineSurface();
      })
      .catch(() => {
        if (state.upstreamExpanded.has(requestId)) renderTimelineSurface();
      });
  }
  updateUpstreamToggleButtons(requestId, open);
}

function updateUpstreamToggleButtons(requestId, open) {
  const request = state.data?.requests?.find((item) => item.id === requestId);
  const evidenceView = buildRequestEvidenceView(request || {}, { translate: t });
  document.querySelectorAll(`[data-upstream-toggle="${cssEscape(requestId)}"]`).forEach((button) => {
    button.setAttribute("aria-expanded", open ? "true" : "false");
    button.closest(".upstream-entry")?.classList.toggle("active", open);
    const label = button.querySelector(".toggle-label");
    if (label) label.textContent = open ? evidenceView.upstream.collapseLabel : evidenceView.upstream.expandLabel;
  });
}

function toggleLatestOnly() {
  clientStore.setTimeline({ latestOnly: !state.latestOnly }, { reason: "toggle-latest-only" });
  localStorage.setItem(LATEST_ONLY_KEY, String(state.latestOnly));
  renderTimelineSurface();
  if (state.latestOnly) {
    const latestTurn = currentTimelineView().turnWindow.turns[0];
    if (latestTurn?.id) markActiveTurn(latestTurn.id, true);
  } else if (state.activeId) {
    markActiveTurn(state.activeId, false);
  }
}

function toggleResponseExpansion(requestId) {
  if (!requestId) return;
  if (state.responseExpanded.has(requestId)) state.responseExpanded.delete(requestId);
  else state.responseExpanded.add(requestId);
  renderTimelineSurface();
  document.getElementById(requestId)?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function markActiveTurn(id, scroll) {
  clientStore.setSelection({ activeId: id }, { reason: "mark-active-turn" });
  const target = document.getElementById(id);
  if (scroll) target?.scrollIntoView({ behavior: "auto", block: "start" });
}

function syncActiveTurnDom(id) {
  renderNavigationRails();
  els.turnRail.querySelectorAll("[data-turn]").forEach((button) => button.classList.toggle("active", button.dataset.turn === id));
  traceTimelineController.syncActiveTurn(id);
}

function markActiveTimelineRequest(id, scroll) {
  clientStore.setSelection({ activeTimelineRequestId: id }, { reason: "mark-active-timeline-request" });
  const target = document.getElementById(id);
  if (scroll) target?.scrollIntoView({ behavior: "auto", block: "start" });
}

function syncActiveRequestDom(id) {
  traceTimelineController.syncActiveRequest(id);
  requestRailController.syncActiveRequest(id);
}

function showSystemDiff(id) {
  markActiveTimelineRequest(id, false);
  rawInspectorController.show(id, "system_diff");
}

function renderRawSections(request, activeSection = "full", mode = "request") {
  const body = request.raw?.body || {};
  if (mode === "response") return renderResponseOnlyRawSection(request, activeSection);
  if (requestHasSemanticEvent(request)) {
    const eventSection = activeSection === "metadata" ? "metadata" : "full";
    const sectionData = rawSectionData(request, eventSection);
    return `
      ${renderRawStickyControls(request, eventSection, mode)}
      ${renderRawSourceNotice({ title: t("rawEventNoticeTitle"), text: t("rawEventNotice"), escapeHtml })}
      ${normalizedRawSearchQuery() ? renderRawSearchResults(request, eventSection, mode) : renderRawDetail(sectionData.title, sectionData.value)}
    `;
  }
  if (activeSection === "system_diff") {
    return `
      ${renderRawStickyControls(request, activeSection, mode)}
      ${renderSystemDiff(request)}
    `;
  }
  const sectionData = rawSectionData(request, activeSection);
  if (activeSection !== "full") {
    return `
      ${renderRawStickyControls(request, activeSection, mode)}
      ${renderRawSectionEvidence(request, activeSection, mode)}
      ${renderRawSectionContent(request, activeSection, sectionData)}
    `;
  }
  return `
    ${renderRawStickyControls(request, activeSection, mode)}
    ${normalizedRawSearchQuery() ? renderRawSearchResults(request, activeSection, mode) : `
    ${renderRawDetail(sectionData.title, sectionData.value)}
    `}
  `;
}

function renderRequestDetailLoading() {
  return renderRequestDetailLoadingView({ translate: t, escapeHtml });
}

function renderRequestDetailError(error) {
  return renderRequestDetailErrorView({ error, translate: t, escapeHtml });
}

function renderResponseOnlyRawSection(request, activeSection) {
  const section = ["response", "tool_calls", "tools"].includes(activeSection) ? activeSection : "response";
  const responseNotice =
    section === "response" && request?.summary?.response?.response_protocol === "openai_responses"
      ? renderRawSourceNotice({
          title: t("rawResponsesDownstreamNoticeTitle"),
          text: t("rawResponsesDownstreamNotice"),
          escapeHtml,
        })
      : "";
  const detail =
    section === "tools"
      ? renderResponseOnlyToolsSchemaSection(request)
      : normalizedRawSearchQuery()
        ? renderRawSearchResults(request, section, "response")
        : section === "tool_calls"
        ? normalizeMessagesMode(state.rawMessagesMode) === "organized"
          ? renderOrganizedToolCallsView({
              calls: rawResponseToolCalls(request),
              translate: t,
              escapeHtml,
            })
          : renderRawDetail(responseToolCallSectionLabel(request, { translate: t }), rawResponseToolCalls(request))
        : normalizeMessagesMode(state.rawMessagesMode) === "organized"
          ? renderMessagesSection(request, "response", responseConversationMessages(request))
          : renderRawDetail(responseRawSectionLabel("response", request), rawResponseSectionValue(request));
  return `
    ${renderRawStickyControls(request, section, "response")}
    ${responseNotice}
    ${detail}
  `;
}

function renderRawStickyControls(request, section, mode = "request") {
  const navigation =
    mode === "response"
      ? renderResponseRawNavigation({ request, activeSection: section, translate: t, escapeHtml })
      : renderRequestRawNavigation({ request, activeSection: section, hasPrevious: Boolean(previousRequest(request)), translate: t, escapeHtml });
  return renderRawStickyControlsView({
    navigation: `${renderToolOriginReturnAction(request)}${navigation}`,
    searchControls: renderRawSearchControls(request, section, mode),
    viewControls: [
      renderTranslationControls(request, section),
      renderMessagesControls(section),
      renderMetadataControls(section),
    ].filter(Boolean).join(""),
  });
}

function renderToolOriginReturnAction(request) {
  const context = state.toolOriginReturnContext;
  if (!context || request?.id !== context.originRequestId) return "";
  return `
    <div class="tool-origin-return-context">
      <span>${escapeHtml(t("toolOriginContext", { callId: context.callId || t("emptyNotRecorded") }))}</span>
      <button type="button" data-tool-origin-return="${escapeHtml(context.resultRequestId)}">${escapeHtml(t("toolOriginReturn", { index: context.resultRequestIndex || "?" }))}</button>
    </div>
  `;
}

function renderResponseOnlyToolsSchemaSection(request) {
  const sectionData = rawSectionData(request, "tools");
  return `
    ${renderRawSectionEvidence(request, "tools", "response")}
    ${renderRawSectionContent(request, "tools", sectionData)}
  `;
}

function renderRawSectionEvidence(request, section, mode = "request") {
  return renderRawSectionEvidenceView({
    evidence: buildRawSectionEvidenceView(request, section, { mode, translate: t }),
    escapeHtml,
  });
}

function renderRawSearchControls(request, section, mode = "request") {
  const query = rawSearchController.query;
  const scope = rawSearchScopeLabel(section, mode, request);
  const matches = normalizedRawSearchQuery() ? rawSearchMatchCount(request, section, mode) : 0;
  return renderRawSearchControlsView({
    query,
    scope,
    matches,
    position: rawSearchController.position(matches),
    translate: t,
    escapeHtml,
  });
}

function rawSearchMatchCount(request, section, mode = "request") {
  if (usesTranslatedStructuredSearch(section, mode)) {
    return translationViewForSection(request, section).searchMatchCount;
  }
  return rawSearchEntriesForSection(request, section, mode).length;
}

function renderRawSearchResults(request, section, mode = "request") {
  const query = normalizedRawSearchQuery();
  const scope = rawSearchScopeLabel(section, mode, request);
  const entries = rawSearchEntriesForSection(request, section, mode);
  return renderRawSearchResultsView({ query, scope, entries, translate: t, escapeHtml, highlightSnippet: highlightSearchSnippet, renderPre });
}

function rawSearchEntriesForSection(request, section, mode = "request") {
  const query = normalizedRawSearchQuery();
  if (!query) return [];
  return filterRawSearchEntries(rawSearchCandidateEntries(request, section, mode), query);
}

function rawSearchCandidateEntries(request, section, mode = "request") {
  if (mode === "response") {
    if (section === "tool_calls") {
      return rawSearchEntries(rawResponseToolCalls(request), responseToolCallSectionLabel(request, { translate: t }));
    }
    if (section === "tools") return rawSearchEntries(rawSectionData(request, "tools").value, "Tools");
    return rawSearchEntries(rawResponseSectionValue(request), "response");
  }
  if (["tools", "harness", "system"].includes(section)) {
    return rawSearchEntries(rawSectionData(request, section).value, rawSectionLabel(section, request));
  }
  if (section === "system_diff") {
    const previous = previousRequest(request);
    return rawSearchEntries(
      {
        previous_system: previous ? systemTextFromRequest(previous) : "",
        current_system: systemTextFromRequest(request),
      },
      "system_diff",
    );
  }
  return rawSearchEntries(rawSectionData(request, section).value, rawSectionLabel(section, request));
}

function rawSearchEntries(value, rootPath) {
  return collectRawSearchEntries(value, rootPath, { serialize: stableJson, preview: shortPreview });
}

function normalizedRawSearchQuery() {
  return rawSearchController.normalizedQuery();
}

function rawSearchScopeLabel(section, mode = "request", request = null) {
  if (mode === "response" && section === "tools") return "Tools schema";
  if (mode === "response" && section === "tool_calls") {
    return responseToolCallSectionLabel(request, { translate: t });
  }
  if (mode === "response") return responseRawSectionLabel(section, request);
  return rawSectionLabel(section, request);
}

function highlightSearchSnippet(text, query) {
  return rawSearchSnippetSegments(text, query)
    .map((segment) => (segment.match ? `<mark>${escapeHtml(segment.text)}</mark>` : escapeHtml(segment.text)))
    .join("");
}

function renderRawSectionContent(request, section, sectionData) {
  if (section === "metadata") return renderMetadataSection(request, sectionData);
  if (section === "protocol") {
    if (normalizedRawSearchQuery()) return renderRawSearchResults(request, section, state.activeRawMode || "request");
    return renderProtocolExchangeView(buildProtocolExchangeView(request), {
      translate: t,
      escapeHtml,
      formatNumber: formatCompactNumber,
    });
  }
  if (["developer", "history", "message", "messages", "tool_results"].includes(section)) {
    return renderMessagesSection(request, section, sectionData.value);
  }
  if (section === "tools") return renderTranslatedSection(request, section);
  if (state.translationMode === currentTargetLanguage() && translationCacheController.available) {
    if (["system", "tools", "harness"].includes(section)) return renderTranslatedSection(request, section);
  }
  if (normalizedRawSearchQuery()) return renderRawSearchResults(request, section, state.activeRawMode || "request");
  return renderRawDetail(sectionData.title, sectionData.value);
}

function renderMetadataControls(section) {
  if (section !== "metadata") return "";
  return renderMetadataControlsView({
    mode: normalizeMetadataMode(state.rawMetadataMode),
    translate: t,
    escapeHtml,
  });
}

function renderMetadataSection(request, sectionData) {
  if (normalizedRawSearchQuery()) {
    return renderRawSearchResults(request, "metadata", state.activeRawMode || "request");
  }
  if (normalizeMetadataMode(state.rawMetadataMode) === "source") {
    return renderRawDetail(sectionData.title, sectionData.value);
  }
  return renderOrganizedMetadataView({
    view: buildMetadataView(request),
    translate: t,
    escapeHtml,
    formatNumber: formatCompactNumber,
  });
}

function usesTranslatedStructuredSearch(section, mode = state.activeRawMode || "request") {
  return (
    (mode === "request" || (mode === "response" && section === "tools")) &&
    ["system", "tools", "harness"].includes(section) &&
    (section === "tools" || (state.translationMode === currentTargetLanguage() && translationCacheController.available))
  );
}

function renderMessagesControls(section) {
  return renderMessagesControlsView({ section, mode: normalizeMessagesMode(state.rawMessagesMode), translate: t, escapeHtml });
}

function renderMessagesSection(request, section, messagesValue) {
  const requestIndexes = messageTimelineRequestIndexes(request, state.data?.requests || []);
  const timelineRequestIndexes =
    section === "developer"
      ? [request.request_index]
      : section === "history"
      ? requestIndexes.slice(0, -1)
      : section === "tool_results"
        ? [request.request_index]
      : section === "response"
        ? [request.request_index]
        : requestIndexes;
  return renderMessagesSectionView({
    section,
    messagesValue,
    timelineRequestIndexes,
    preserveHarnessText: section === "developer",
    sourceTitle: rawSectionLabel(section, request),
    mode: normalizeMessagesMode(state.rawMessagesMode),
    translate: t,
    escapeHtml,
    renderRawDetail,
    renderMarkdown: renderSafeMarkdown,
    renderJson,
    formatNumber: formatCompactNumber,
    translatedTextFor,
    displayTranslation: state.translationMode === currentTargetLanguage(),
    targetLanguageLabel: currentTargetLanguageLabel(),
    translationLoading: Boolean(state.translationGenerate.loading),
    registerTranslationAction: (action) =>
      translationActionController.registerAction({
        ...action,
        section,
        requestId: request.id,
        surface: "raw",
      }),
  });
}

function renderTranslationControls(request, section) {
  const stats = translationSectionStats(request, section);
  const cache = translationCacheController.translations;
  const generating = Boolean(state.translationGenerate.loading);
  const targetLanguage = currentTargetLanguage();
  const languageLabel = currentTargetLanguageLabel();
  return renderTranslationControlsView({
    section,
    stats,
    cacheAvailable: Boolean(cache?.available),
    cacheTargetLanguage: cache?.target_language || "",
    generating,
    generateError: state.translationGenerate.error,
    generateMessage: state.translationGenerate.message,
    targetLanguage,
    languageLabel,
    translationMode: state.translationMode,
    sectionLabel: rawSectionLabel(section),
    toolFilter: toolsSchemaFilterView(request, section),
    translate: t,
    escapeHtml,
  });
}

function translationViewForSection(request, section) {
  return buildTranslationSectionView({
    section,
    materials: sectionTranslationMaterials(request, section),
    query: normalizedRawSearchQuery(),
    toolNames: responseToolsSchemaFilterNames(request, section),
    displaySource: state.translationMode === "source",
    translatedTextFor,
    labelForKind: translationKindLabel,
  });
}

function toolsSchemaFilterView(request, section) {
  if ((state.activeRawMode || "request") !== "response" || section !== "tools") return null;
  const invoked = responseInvokedToolNames(request?.summary?.response);
  if (!invoked.length) return null;
  const all = new Set(
    sectionTranslationMaterials(request, "tools")
      .map((material) => material?.metadata?.tool_name)
      .filter(Boolean),
  );
  return {
    available: true,
    mode: state.responseToolsSchemaFilter === "invoked" ? "invoked" : "all",
    invoked: invoked.length,
    total: all.size,
  };
}

function responseToolsSchemaFilterNames(request, section) {
  if (
    section !== "tools" ||
    (state.activeRawMode || "request") !== "response" ||
    state.responseToolsSchemaFilter !== "invoked"
  ) {
    return null;
  }
  return responseInvokedToolNames(request?.summary?.response);
}

function renderTranslatedSection(request, section) {
  const view = translationViewForSection(request, section);
  const fallback = section === "system" ? t("noSystemPrompt") : section === "tools" ? t("noToolDescriptions") : t("noHarnessPrompts");
  const invokedNames = responseInvokedToolNames(request?.summary?.response);
  const invokedSchemaUnavailable =
    section === "tools" &&
    (state.activeRawMode || "request") === "response" &&
    state.responseToolsSchemaFilter === "invoked" &&
    invokedNames.length > 0 &&
    view.scopedGroups === 0;
  const emptyText = view.query && view.totalMaterials
    ? t("rawSearchNoResults", { section: rawSearchScopeLabel(section, state.activeRawMode || "request"), query: view.query })
    : invokedSchemaUnavailable
      ? t("invokedToolSchemaUnavailable", { tools: invokedNames.join(", ") })
      : fallback;
  return renderTranslationSectionView({
    view,
    emptyText,
    generating: Boolean(state.translationGenerate.loading),
    targetLanguageLabel: currentTargetLanguageLabel(),
    translate: t,
    escapeHtml,
    renderMarkdown: renderMarkdownPreview,
    renderPre,
    registerAction: (action) =>
      translationActionController.registerAction({
        ...action,
        section: state.activeRawSection || section,
        surface: "raw",
      }),
  });
}

function translationKindLabel(kind) {
  if (kind === "tool_description") return t("toolDescription");
  if (kind === "tool_parameter_description") return t("parameterDescriptions");
  if (kind === "system_prompt") return "System";
  if (kind === "system_injected_context") return t("systemInjectedContext");
  if (kind === "assistant_thinking") return "Thinking";
  if (kind === "assistant_reasoning") return t("protocolSemanticReasoning");
  if (kind === "assistant_response") return t("messageModelResponse");
  if (kind === "developer_instruction") return t("protocolSemanticInstruction");
  if (kind === "harness_reminder") return t("harnessReminder");
  if (kind === "harness_compact") return t("harnessCompact");
  if (kind === "harness_command") return t("harnessCommand");
  if (kind === "harness_suggestion") return "Suggestion";
  if (kind === "harness_developer") return t("harnessDeveloper");
  if (kind === "harness_codex_context") return t("harnessCodexContext");
  const codexLabelKey = {
    harness_codex_environment: "harnessCodexEnvironment",
    harness_codex_ambient_ui: "harnessCodexAmbientUi",
    harness_codex_app: "harnessCodexApp",
    harness_codex_skills: "harnessCodexSkills",
    harness_codex_apps: "harnessCodexApps",
    harness_codex_plugins: "harnessCodexPlugins",
    harness_codex_recommended_plugins: "harnessCodexRecommendedPlugins",
    harness_codex_collaboration: "harnessCodexCollaboration",
    harness_codex_multi_agent_policy: "harnessCodexMultiAgentPolicy",
    harness_codex_multi_agent_orchestration: "harnessCodexMultiAgentOrchestration",
    harness_codex_memory: "harnessCodexMemory",
    harness_codex_permissions: "harnessCodexPermissions",
    harness_codex_internal: "harnessCodexInternal",
    harness_codex_lifecycle: "harnessCodexLifecycle",
    harness_codex_subagent: "harnessCodexSubagent",
  }[kind];
  if (codexLabelKey) return t(codexLabelKey);
  return t("description");
}

function translationSectionStats(request, section) {
  return summarizeTranslationSection(sectionTranslationMaterials(request, section), { translatedTextFor });
}

function translatedTextFor(kind, sourceText) {
  const source = normalizeTranslationText(sourceText);
  const translated = source ? translationCacheController.translationLookup.get(translationLookupKey(kind, source))?.translated_text || "" : "";
  return sanitizeTranslationOutput(kind, translated);
}

function rawSectionLabel(section, request = null) {
  if (requestHasSemanticEvent(request)) return section === "metadata" ? t("rawEventMetadata") : t("rawEventSource");
  const labels = {
    full: t(requestUsesReconstructedUpstream(request) ? "rawReconstructedRequest" : "rawFull"),
    protocol: t("rawProtocol"),
    system: "System",
    developer: t("rawDeveloper"),
    system_diff: "System diff",
    tools: "Tools",
    harness: t("rawHarness"),
    history: t("rawHistory"),
    message: t("rawMessage"),
    messages: t("rawHistory"),
    upstream_tool_calls: "Upstream tool_use",
    tool_calls: "Tool use",
    tool_results: "Tool result",
    response: "Response",
    metadata: t("rawRequestMetadata"),
  };
  return labels[section] || "Raw";
}

function responseRawSectionLabel(section, request = null) {
  if (section === "tool_calls") return responseToolCallSectionLabel(request, { translate: t });
  if (section === "tools") return "Tools schema";
  return responseUsesReconstructedDownstream(request) ? t("rawReconstructedResponse") : "Response";
}

function renderSystemDiff(request) {
  const previous = previousRequest(request);
  if (!previous) {
    return `<div class="empty-box">${escapeHtml(t("noPreviousSystemDiff"))}</div>`;
  }
  const before = systemTextFromRequest(previous);
  const after = systemTextFromRequest(request);
  return renderSystemDiffView({
    model: buildSystemDiffModel(before, after),
    previousIndex: previous.request_index,
    currentIndex: request.request_index,
    translate: t,
    escapeHtml,
  });
}

function previousRequest(request) {
  const requests = state.data?.requests || [];
  const index = requests.findIndex((item) => item.id === request.id);
  return index > 0 ? requests[index - 1] : null;
}

function systemTextFromRequest(request) {
  const body = request.raw?.body || {};
  const messages = extractRequestMessages(body);
  const parts = [];
  if (typeof body.system === "string") parts.push(body.system);
  if (Array.isArray(body.system)) {
    for (const part of body.system) parts.push(extractContentText(part));
  }
  if (typeof body.instructions === "string") parts.push(body.instructions);
  if (Array.isArray(body.instructions)) {
    for (const part of body.instructions) parts.push(extractContentText(part));
  }
  for (const message of messages) {
    if (message.role === "system") parts.push(extractContentText(message.content));
  }
  return parts.filter(Boolean).join("\n\n");
}

function collectTranslationMaterials(request) {
  return translationMaterialsForRequest(request, {
    extractHarnessParts: extractClientHarnessTranslationParts,
  });
}

function extractClientHarnessTranslationParts(messages, context = {}) {
  return extractHarnessTranslationParts(messages, {
    ...context,
    labelForPart(kind, { reminderIndex = 0 } = {}) {
      if (kind === "harness_compact") return t("harnessCompact");
      if (kind === "harness_command") return t("harnessCommand");
      if (kind === "harness_suggestion") return t("harnessSuggestion");
      if (kind === "harness_reminder") return `${t("harnessReminder")} #${reminderIndex + 1}`;
      if (kind === "harness_developer") return t("harnessDeveloper");
      if (kind === "harness_codex_context") return t("harnessCodexContext");
      if (kind.startsWith("harness_codex_")) return translationKindLabel(kind);
      return kind;
    },
  });
}

async function materialHash(kind, sourceText) {
  const bytes = new TextEncoder().encode(translationLookupKey(kind, sourceText));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function renderJson(value, key) {
  if (isLazyPayload(value)) return renderLazyPayload(value, key);
  if (Array.isArray(value)) {
    const summary = `[${value.length}]`;
    return `<details open><summary>${key ? `<span class="json-key">${escapeHtml(key)}</span>: ` : ""}${summary}</summary><div class="json-node">${value.map((item, index) => renderJson(item, String(index))).join("")}</div></details>`;
  }
  if (value && typeof value === "object") {
    const keys = Object.keys(value);
    return `<details open><summary>${key ? `<span class="json-key">${escapeHtml(key)}</span>: ` : ""}{${keys.length}}</summary><div class="json-node">${keys.map((itemKey) => renderJson(value[itemKey], itemKey)).join("")}</div></details>`;
  }
  return `<div>${key ? `<span class="json-key">${escapeHtml(key)}</span>: ` : ""}${renderPrimitive(value)}</div>`;
}

function renderLazyPayload(payload, key) {
  const kindLabel = payload.kind === "image" ? t("lazyPayloadImage") : payload.kind === "json" ? t("lazyPayloadJson") : t("lazyPayloadText");
  const metadata = [kindLabel, payload.mime_type, formatByteSize(payload.byte_size)];
  if (payload.width && payload.height) metadata.push(`${payload.width}×${payload.height}`);
  if (payload.token_estimate) metadata.push(t("lazyPayloadTokens", { count: formatCompactNumber(payload.token_estimate) }));
  if (payload.sha256) metadata.push(`sha256:${String(payload.sha256).slice(0, 12)}`);
  const prefix = key ? `<span class="json-key">${escapeHtml(key)}</span>: ` : "";
  if (payload.load_state === "loaded") {
    const loaded = payload.kind === "image" ? renderLoadedLazyImage(payload) : renderLoadedLazyText(payload);
    return `<div class="lazy-payload loaded">${prefix}<span class="lazy-payload-meta">${escapeHtml(metadata.filter(Boolean).join(" · "))}</span>${loaded}</div>`;
  }
  const action = payload.kind === "image" ? t("lazyPayloadViewImage") : t("lazyPayloadLoadContent");
  return `<div class="lazy-payload-placeholder">${prefix}<span class="lazy-payload-meta">${escapeHtml(metadata.filter(Boolean).join(" · "))}</span><button type="button" data-lazy-payload-ref="${escapeHtml(payload.ref)}">${escapeHtml(action)}</button><span class="lazy-payload-status" data-lazy-payload-status aria-live="polite"></span></div>`;
}

function renderLoadedLazyImage(payload) {
  const source = lazyImageSource(payload);
  if (!source) return `<p class="lazy-payload-error">${escapeHtml(t("lazyPayloadUnsafeImage"))}</p>`;
  return `<figure class="lazy-payload-image"><img src="${escapeHtml(source)}" alt="${escapeHtml(t("lazyPayloadImageAlt"))}" loading="lazy" decoding="async" /></figure>`;
}

function renderLoadedLazyText(payload) {
  return `<pre class="lazy-payload-content">${escapeHtml(payload.loaded_value || "")}</pre>`;
}

function lazyImageSource(payload) {
  const mimeType = String(payload.mime_type || "").toLowerCase();
  if (!["image/png", "image/jpeg", "image/gif", "image/webp", "image/avif"].includes(mimeType)) return "";
  const value = String(payload.loaded_value || "");
  if (payload.encoding === "data_url") {
    return new RegExp(`^data:${mimeType.replace("+", "\\+")};base64,`, "i").test(value) ? value : "";
  }
  if (payload.encoding !== "base64" || !/^[A-Za-z0-9+/=\s]+$/.test(value)) return "";
  return `data:${mimeType};base64,${value.replace(/\s+/g, "")}`;
}

function formatByteSize(value) {
  const bytes = Number(value) || 0;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${bytes} B`;
}

function renderPrimitive(value) {
  if (value === null) return '<span class="json-null">null</span>';
  if (typeof value === "string") return `<span class="json-string">"${escapeHtml(value)}"</span>`;
  if (typeof value === "number") return `<span class="json-number">${value}</span>`;
  if (typeof value === "boolean") return `<span class="json-boolean">${value}</span>`;
  return escapeHtml(String(value));
}

function contentDispositionFileName(value) {
  const text = String(value || "");
  const utf8Match = text.match(/filename\*=UTF-8''([^;]+)/i);
  if (utf8Match) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      return utf8Match[1].trim();
    }
  }
  const quoted = text.match(/filename="([^"]+)"/i);
  if (quoted) return quoted[1].trim();
  const plain = text.match(/filename=([^;]+)/i);
  return plain ? plain[1].trim() : "";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function displaySourceLabel(label) {
  return cleanDisplayText(label).replace(/\s*Write the title in [\s\S]*$/i, "").trim() || t("unnamedSession");
}

function projectNameFromWorkspace(workspace) {
  if (!workspace) return "";
  const normalized = String(workspace).replace(/[\\/]+$/, "");
  return normalized.split(/[\\/]/).filter(Boolean).at(-1) || normalized || "";
}

function projectGroupKey(agent, project) {
  return `${encodeURIComponent(agent || "Unknown Agent")}::${encodeURIComponent(project || t("unassignedProject"))}`;
}

function cleanDisplayText(value) {
  return String(value || "")
    .replace(/<\/?session>/gi, "")
    .replace(/<\/?user_input>/gi, "")
    .replace(/<command-message\b[^>]*>([\s\S]*?)<\/command-message>/gi, "$1")
    .replace(/<command-name\b[^>]*>([\s\S]*?)<\/command-name>/gi, "$1")
    .replace(/\s*Write the title in [\s\S]*?Keep technical terms and code identifiers in their original form\.?\s*$/i, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function captureLabelText(label) {
  if (label === "exact proxy capture") return t("exactProxyCapture");
  if (label === "Codex local semantic trace") return t("codexSemanticCapture");
  if (label === "otel raw body") return t("otelRawBody");
  return label || t("unknownCapture");
}

function captureLabelHelp(label) {
  if (label === "exact proxy capture") return t("exactProxyHelp");
  if (label === "Codex local semantic trace") return t("codexSemanticHelp");
  if (label === "otel raw body") return t("otelRawHelp");
  return t("captureHelp");
}

function protocolLabel(protocol) {
  const labels = {
    openai_chat_completions: "OpenAI Chat",
    openai_responses: "OpenAI Responses",
    anthropic_messages: "Anthropic",
    gemini_generate_content: "Gemini",
    unknown: t("unknownProtocol"),
  };
  return labels[protocol] || protocol || "";
}

function providerLabel(provider) {
  const labels = {
    xiaomi_mimo: "MiMo",
    openai: "OpenAI",
    anthropic: "Anthropic",
    google_gemini: "Google Gemini",
    deepseek: "DeepSeek",
    qwen: "Qwen",
    moonshot: "Moonshot",
    unknown: t("unknownProvider"),
  };
  return labels[provider] || provider || "";
}

function extensionLabel(extension) {
  const labels = {
    reasoning_content: "reasoning",
    thinking: "thinking",
  };
  return labels[extension] || extension;
}

function formatTimestamp(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const datePart = [date.getFullYear(), pad2(date.getMonth() + 1), pad2(date.getDate())].join("-");
  const timePart = [pad2(date.getHours()), pad2(date.getMinutes()), pad2(date.getSeconds())].join(":");
  return `${datePart} ${timePart} ${timezoneOffsetLabel(date)}`;
}

function pad2(value) {
  return String(value).padStart(2, "0");
}

function timezoneOffsetLabel(date) {
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? "+" : "-";
  const absolute = Math.abs(offsetMinutes);
  const hours = Math.floor(absolute / 60);
  const minutes = absolute % 60;
  return minutes ? `GMT${sign}${hours}:${pad2(minutes)}` : `GMT${sign}${hours}`;
}

function shortPath(value) {
  const parts = String(value || "").split("/");
  if (parts.length <= 4) return value;
  return `.../${parts.slice(-4).join("/")}`;
}

function shortId(value) {
  const text = String(value || "");
  if (text.length <= 14) return text;
  return `${text.slice(0, 8)}...${text.slice(-4)}`;
}

function formatCharCount(count) {
  const number = Number(count) || 0;
  return `${number.toLocaleString()} chars`;
}

function formatCompactNumber(value) {
  const number = Number(value) || 0;
  if (Math.abs(number) >= 1000000) return `${(number / 1000000).toFixed(1)}m`;
  if (Math.abs(number) >= 10000) return `${(number / 1000).toFixed(1)}k`;
  return number.toLocaleString();
}

function formatPercent(ratioValue) {
  const value = Number(ratioValue || 0) * 100;
  if (value >= 10) return `${value.toFixed(0)}%`;
  if (value >= 1) return `${value.toFixed(1)}%`;
  if (value > 0) return `${value.toFixed(2)}%`;
  return "0%";
}

function joinUnique(values, fallback = t("emptyNotRecorded")) {
  const unique = [...new Set(values.map((value) => String(value || "").trim()).filter(Boolean))];
  if (!unique.length) return fallback;
  if (unique.length <= 2) return unique.join(" / ");
  return `${unique.slice(0, 2).join(" / ")} +${unique.length - 2}`;
}

function stableJson(value) {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => stableJson(item)).join(",")}]`;
  return `{${Object.keys(value)
    .sort()
    .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
    .join(",")}}`;
}

function formatBytes(bytes) {
  const value = Number(bytes || 0);
  if (value < 1024) return `${value} B`;
  if (value < 1024 * 1024) return `${(value / 1024).toFixed(1)} KB`;
  return `${(value / 1024 / 1024).toFixed(2)} MB`;
}

function cssEscape(value) {
  if (window.CSS?.escape) return window.CSS.escape(value);
  return String(value).replace(/["\\]/g, "\\$&");
}
