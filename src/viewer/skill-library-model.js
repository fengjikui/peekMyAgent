export function buildSkillCatalogView(catalog, { query = "", selectedSkillId = "" } = {}) {
  const normalizedQuery = normalizeSearch(query);
  const skills = (Array.isArray(catalog?.skills) ? catalog.skills : []).filter((skill) => {
    if (!normalizedQuery) return true;
    return normalizeSearch([skill.name, skill.description, skill.source_kind, skill.scope, skill.location].join(" ")).includes(normalizedQuery);
  });
  const groups = [];
  const groupsByKey = new Map();
  for (const skill of skills) {
    const key = `${skill.scope}\0${skill.source_kind}`;
    let group = groupsByKey.get(key);
    if (!group) {
      group = { key, scope: skill.scope, sourceKind: skill.source_kind, skills: [] };
      groupsByKey.set(key, group);
      groups.push(group);
    }
    group.skills.push({
      ...skill,
      selected: skill.id === selectedSkillId,
      description: String(skill.description || ""),
    });
  }
  return {
    loading: false,
    query: String(query || ""),
    totalCount: Number(catalog?.skill_count || 0),
    visibleCount: skills.length,
    warningCount: Number(catalog?.warning_count || 0),
    truncated: catalog?.truncated === true,
    groups,
  };
}

export function buildSkillDocumentView(detail, {
  mode = "source",
  translatedText = "",
  targetLanguageLabel = "",
  provider = "",
  loading = false,
  translating = false,
  error = "",
  status = "",
} = {}) {
  const document = detail?.document || null;
  const skill = detail?.skill || null;
  const normalizedMode = mode === "translation" ? "translation" : "source";
  const files = (Array.isArray(skill?.files) ? skill.files : []).map((file) => ({
    ...file,
    selected: file.path === document?.path,
  }));
  return {
    loading,
    translating,
    error: String(error || ""),
    status: String(status || ""),
    empty: !loading && !skill,
    skill,
    document,
    files,
    mode: normalizedMode,
    translatedText: String(translatedText || ""),
    hasTranslation: Boolean(String(translatedText || "").trim()),
    targetLanguageLabel: String(targetLanguageLabel || ""),
    provider: String(provider || ""),
    canTranslate: Boolean(String(provider || "").trim()),
    renderAsMarkdown: document?.language === "markdown",
  };
}

export function skillSourceLabelKey(sourceKind) {
  const normalized = String(sourceKind || "").replace(/[^a-z0-9_]/gi, "");
  return `skillLibrarySource_${normalized || "other"}`;
}

export function skillScopeLabelKey(scope) {
  return scope === "project" ? "skillLibraryScopeProject" : "skillLibraryScopeUser";
}

export function skillFileRoleLabelKey(role) {
  const normalized = String(role || "").replace(/[^a-z0-9_]/gi, "");
  return `skillLibraryRole_${normalized || "resource"}`;
}

function normalizeSearch(value) {
  return String(value || "").trim().toLocaleLowerCase();
}
