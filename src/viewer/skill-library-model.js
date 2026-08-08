export function buildSkillCatalogView(catalog, {
  query = "",
  selectedSkillId = "",
  collapsedGroupKeys = [],
  collapsedCollectionKeys = [],
} = {}) {
  const normalizedQuery = normalizeSearch(query);
  const collapsedGroups = normalizeKeySet(collapsedGroupKeys);
  const collapsedCollections = normalizeKeySet(collapsedCollectionKeys);
  const skills = (Array.isArray(catalog?.skills) ? catalog.skills : []).filter((skill) => {
    if (!normalizedQuery) return true;
    return normalizeSearch([skill.name, skill.description, skill.source_kind, skill.scope, skill.location].join(" ")).includes(normalizedQuery);
  });
  const groups = [];
  const groupsByKey = new Map();
  for (const skill of skills) {
    const key = skillCatalogGroupKey(skill);
    let group = groupsByKey.get(key);
    if (!group) {
      group = {
        key,
        scope: skill.scope,
        sourceKind: skill.source_kind,
        skills: [],
        collections: [],
        collectionsByKey: new Map(),
      };
      groupsByKey.set(key, group);
      groups.push(group);
    }
    const plugin = skillPluginIdentity(skill);
    const item = {
      ...skill,
      selected: skill.id === selectedSkillId,
      description: String(skill.description || ""),
      variant: "",
      plugin,
    };
    if (!plugin) {
      group.skills.push(item);
      continue;
    }
    const collectionKey = skillCatalogCollectionKey(group.key, plugin.name);
    let collection = group.collectionsByKey.get(collectionKey);
    if (!collection) {
      collection = { key: collectionKey, kind: "plugin", label: plugin.name, skills: [] };
      group.collectionsByKey.set(collectionKey, collection);
      group.collections.push(collection);
    }
    collection.skills.push(item);
  }
  for (const group of groups) {
    const allSkills = [...group.skills, ...group.collections.flatMap((collection) => collection.skills)];
    const duplicateNames = countSkillNames(allSkills);
    for (const skill of allSkills) {
      if ((duplicateNames.get(normalizeSearch(skill.name)) || 0) > 1 && skill.plugin) {
        skill.variant = skill.plugin.version || skill.plugin.channel;
      }
    }
    group.count = allSkills.length;
    group.collapsed = !normalizedQuery && collapsedGroups.has(group.key);
    group.containsSelected = allSkills.some((skill) => skill.selected);
    for (const collection of group.collections) {
      collection.count = collection.skills.length;
      collection.collapsed = !normalizedQuery && collapsedCollections.has(collection.key);
      collection.containsSelected = collection.skills.some((skill) => skill.selected);
    }
    delete group.collectionsByKey;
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

export function skillCatalogGroupKey(skill) {
  return `group:${String(skill?.scope || "user")}:${String(skill?.source_kind || "other")}`;
}

export function skillCatalogCollectionKey(groupKey, collectionName) {
  return `collection:${String(groupKey || "")}:${String(collectionName || "other")}`;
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
  const translated = String(translatedText || "");
  const displayText = normalizedMode === "translation" ? translated : String(document?.content || "");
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
    translatedText: translated,
    displayText,
    canReadDocument: Boolean(displayText.trim()),
    hasTranslation: Boolean(translated.trim()),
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

function normalizeKeySet(value) {
  return value instanceof Set ? value : new Set(Array.isArray(value) ? value : []);
}

function countSkillNames(skills) {
  const counts = new Map();
  for (const skill of skills) {
    const name = normalizeSearch(skill.name);
    counts.set(name, (counts.get(name) || 0) + 1);
  }
  return counts;
}

function skillPluginIdentity(skill) {
  if (skill?.source_kind !== "codex_plugin") return null;
  const location = String(skill.location || "").replace(/\\/g, "/");
  const match = location.match(/\/plugins\/cache\/([^/]+)\/([^/]+)\/([^/]+)\/skills(?:\/|$)/);
  if (!match) return { name: "other", channel: "", version: "" };
  return { channel: match[1], name: match[2], version: match[3] };
}
