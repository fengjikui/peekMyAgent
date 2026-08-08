import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { TextDecoder } from "node:util";
import { codexHomeDir } from "../core/app-paths.mjs";
import { userHome } from "../core/platform.mjs";

export const SKILL_LIBRARY_CONTRACT_VERSION = 1;

export const SKILL_LIBRARY_LIMITS = Object.freeze({
  catalogSkills: 800,
  directoriesPerRoot: 12_000,
  discoveryDepth: 12,
  metadataBytes: 64 * 1024,
  filesPerSkill: 240,
  fileBytes: 2 * 1024 * 1024,
  filePathChars: 512,
});

const SKILL_ENTRY_FILE = "SKILL.md";
const SKIPPED_DIRECTORIES = new Set([
  ".git",
  ".hg",
  ".svn",
  "node_modules",
  "__pycache__",
  "coverage",
  "dist",
  "tmp",
]);
const SAFE_TEXT_EXTENSIONS = new Set([
  ".bash",
  ".c",
  ".cc",
  ".cfg",
  ".cjs",
  ".cpp",
  ".cs",
  ".css",
  ".csv",
  ".fish",
  ".go",
  ".gql",
  ".graphql",
  ".h",
  ".hpp",
  ".html",
  ".ini",
  ".java",
  ".js",
  ".json",
  ".jsonc",
  ".jsx",
  ".kt",
  ".md",
  ".mdx",
  ".mjs",
  ".ps1",
  ".py",
  ".rb",
  ".rs",
  ".rst",
  ".scss",
  ".sh",
  ".sql",
  ".svelte",
  ".swift",
  ".toml",
  ".ts",
  ".tsv",
  ".tsx",
  ".txt",
  ".vue",
  ".xml",
  ".yaml",
  ".yml",
  ".zsh",
]);
const SAFE_EXTENSIONLESS_FILES = new Set(["dockerfile", "license", "makefile", "readme"]);
const SENSITIVE_FILE_PATTERN = /^(?:\.env(?:\..*)?|credentials?|id_[a-z0-9_-]+|.*\.(?:key|pem|p12|pfx))$/i;
const UTF8_DECODER = new TextDecoder("utf-8", { fatal: true });

export function defaultSkillLibraryRoots({ cwd = process.cwd(), env = process.env, platform = process.platform } = {}) {
  const home = userHome({ env, platform });
  const roots = [];
  const add = (sourceKind, scope, location, rootPath) => {
    if (!rootPath) return;
    roots.push({ sourceKind, scope, location, path: rootPath });
  };

  for (const [sourceKind, relativePath] of [
    ["shared", [".agents", "skills"]],
    ["claude", [".claude", "skills"]],
    ["opencode", [".opencode", "skills"]],
  ]) {
    add(sourceKind, "project", relativePath.join("/"), path.join(cwd, ...relativePath));
  }

  if (home) {
    add("shared", "user", "~/.agents/skills", path.join(home, ".agents", "skills"));
    add("claude", "user", "~/.claude/skills", path.join(home, ".claude", "skills"));
    const configHome = env.XDG_CONFIG_HOME || path.join(home, ".config");
    add("opencode", "user", "~/.config/opencode/skills", path.join(configHome, "opencode", "skills"));
    add("opencode", "user", "~/.config/opencode/skill", path.join(configHome, "opencode", "skill"));
  }

  try {
    const codexHome = codexHomeDir({ env, platform });
    add("codex", "user", "~/.codex/skills", path.join(codexHome, "skills"));
    add("codex_plugin", "user", "~/.codex/plugins/cache", path.join(codexHome, "plugins", "cache"));
  } catch {
    // A missing home keeps the library empty instead of blocking Viewer startup.
  }

  return roots;
}

export class SkillLibraryService {
  constructor({ roots, cwd = process.cwd(), env = process.env, platform = process.platform, limits, errors } = {}) {
    this.roots = Array.isArray(roots) ? roots : defaultSkillLibraryRoots({ cwd, env, platform });
    this.limits = { ...SKILL_LIBRARY_LIMITS, ...(limits || {}) };
    this.errors = {
      badRequest: errors?.badRequest || ((message) => serviceError(400, message)),
      notFound: errors?.notFound || ((message) => serviceError(404, message)),
      tooLarge: errors?.tooLarge || ((message) => serviceError(413, message)),
    };
    this.catalogCache = null;
    this.entriesById = new Map();
  }

  list({ refresh = false } = {}) {
    if (!refresh && this.catalogCache) return cloneJson(this.catalogCache);
    const roots = normalizeRoots(this.roots);
    const entries = [];
    const seenPaths = new Set();
    let warnings = 0;

    for (const root of roots) {
      const result = discoverSkills(root, this.limits);
      warnings += result.warnings;
      for (const entry of result.entries) {
        if (seenPaths.has(entry.realPath)) continue;
        seenPaths.add(entry.realPath);
        entries.push(entry);
        if (entries.length >= this.limits.catalogSkills) break;
      }
      if (entries.length >= this.limits.catalogSkills) break;
    }

    entries.sort(compareSkillEntries);
    this.entriesById = new Map(entries.map((entry) => [entry.id, entry]));
    const publicSkills = entries.map(publicSkillSummary);
    const rootCounts = new Map();
    for (const skill of publicSkills) rootCounts.set(skill.root_id, (rootCounts.get(skill.root_id) || 0) + 1);
    this.catalogCache = {
      contract_version: SKILL_LIBRARY_CONTRACT_VERSION,
      generated_at: new Date().toISOString(),
      skill_count: publicSkills.length,
      truncated: publicSkills.length >= this.limits.catalogSkills,
      warning_count: warnings,
      roots: roots
        .filter((root) => rootCounts.has(root.id))
        .map((root) => ({
          id: root.id,
          source_kind: root.sourceKind,
          scope: root.scope,
          location: root.location,
          skill_count: rootCounts.get(root.id) || 0,
        })),
      skills: publicSkills,
    };
    return cloneJson(this.catalogCache);
  }

  readDocument({ skillId, file = SKILL_ENTRY_FILE } = {}) {
    const safeSkillId = sanitizeSkillId(skillId);
    if (!safeSkillId) throw this.errors.badRequest("Missing or invalid Skill id.");
    let entry = this.entriesById.get(safeSkillId);
    if (!entry) {
      this.list({ refresh: true });
      entry = this.entriesById.get(safeSkillId);
    }
    if (!entry) throw this.errors.notFound("Skill not found.");

    const relativeFile = normalizeRelativeFile(file, this.limits.filePathChars);
    if (!relativeFile) throw this.errors.badRequest("Invalid Skill file path.");
    const fileListing = listSkillFiles(entry, this.limits);
    const selected = fileListing.files.find((item) => item.path === relativeFile);
    if (!selected) throw this.errors.notFound("Skill file not found or not readable.");
    if (selected.size_bytes > this.limits.fileBytes) {
      throw this.errors.tooLarge(`Skill file is too large. Limit is ${this.limits.fileBytes} bytes.`);
    }

    const absoluteFile = path.join(entry.realPath, ...relativeFile.split("/"));
    const realFile = safeRealPath(absoluteFile);
    if (!realFile || !pathWithin(entry.realPath, realFile)) {
      throw this.errors.badRequest("Skill file resolves outside its trusted Skill directory.");
    }
    const stat = safeLstat(absoluteFile);
    if (!stat?.isFile() || stat.isSymbolicLink()) throw this.errors.notFound("Skill file is not a regular file.");
    const buffer = fs.readFileSync(realFile);
    if (buffer.length > this.limits.fileBytes) {
      throw this.errors.tooLarge(`Skill file is too large. Limit is ${this.limits.fileBytes} bytes.`);
    }
    let content;
    try {
      content = UTF8_DECODER.decode(buffer);
    } catch {
      throw this.errors.badRequest("Skill file is not valid UTF-8 text.");
    }
    if (content.includes("\0")) throw this.errors.badRequest("Skill file is not readable text.");

    return {
      contract_version: SKILL_LIBRARY_CONTRACT_VERSION,
      skill: {
        ...publicSkillSummary(entry),
        file_count: fileListing.files.length,
        files_truncated: fileListing.truncated,
        files: fileListing.files,
      },
      document: {
        path: relativeFile,
        role: selected.role,
        language: selected.language,
        size_bytes: buffer.length,
        content_chars: content.length,
        sha256: createHash("sha256").update(buffer).digest("hex"),
        translation_kind: relativeFile === SKILL_ENTRY_FILE ? "skill_document" : "skill_resource",
        content,
      },
    };
  }
}

function normalizeRoots(roots) {
  const output = [];
  const seen = new Set();
  for (const [index, candidate] of (roots || []).entries()) {
    const rootPath = String(candidate?.path || "").trim();
    if (!rootPath) continue;
    const realPath = safeRealPath(rootPath);
    if (!realPath || !safeStat(realPath)?.isDirectory() || seen.has(realPath)) continue;
    seen.add(realPath);
    output.push({
      id: `root-${hashId(realPath)}`,
      realPath,
      sourceKind: sanitizeToken(candidate.sourceKind, "other"),
      scope: candidate.scope === "project" ? "project" : "user",
      location: sanitizeDisplayLocation(candidate.location, `Skill root ${index + 1}`),
    });
  }
  return output;
}

function discoverSkills(root, limits) {
  const entries = [];
  const stack = [{ directory: root.realPath, depth: 0 }];
  let visited = 0;
  let warnings = 0;
  while (stack.length && visited < limits.directoriesPerRoot && entries.length < limits.catalogSkills) {
    const current = stack.pop();
    visited += 1;
    let children;
    try {
      children = fs.readdirSync(current.directory, { withFileTypes: true });
    } catch {
      warnings += 1;
      continue;
    }
    children.sort((left, right) => left.name.localeCompare(right.name));
    const entryFile = children.find((child) => child.name === SKILL_ENTRY_FILE && child.isFile());
    if (entryFile) {
      const entry = skillEntry(root, current.directory, path.join(current.directory, SKILL_ENTRY_FILE), limits);
      if (entry) entries.push(entry);
    }
    if (current.depth >= limits.discoveryDepth) continue;
    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index];
      if (!child.isDirectory() || child.isSymbolicLink() || SKIPPED_DIRECTORIES.has(child.name)) continue;
      stack.push({ directory: path.join(current.directory, child.name), depth: current.depth + 1 });
    }
  }
  if (stack.length) warnings += 1;
  return { entries, warnings };
}

function skillEntry(root, skillPath, entryFile, limits) {
  const realPath = safeRealPath(skillPath);
  const realEntryFile = safeRealPath(entryFile);
  if (!realPath || !realEntryFile || !pathWithin(root.realPath, realPath) || !pathWithin(realPath, realEntryFile)) return null;
  const metadata = parseSkillMetadata(readFilePrefix(realEntryFile, limits.metadataBytes));
  const relativeDir = toPosixPath(path.relative(root.realPath, realPath)) || ".";
  const fallbackName = path.basename(realPath);
  return {
    id: `skill-${hashId(realPath)}`,
    rootId: root.id,
    root,
    realPath,
    relativeDir,
    name: sanitizeSkillName(metadata.name, fallbackName),
    description: sanitizeDescription(metadata.description),
  };
}

function listSkillFiles(entry, limits) {
  const files = [];
  const stack = [{ directory: entry.realPath, relative: "", depth: 0 }];
  let truncated = false;
  while (stack.length && files.length < limits.filesPerSkill) {
    const current = stack.pop();
    let children;
    try {
      children = fs.readdirSync(current.directory, { withFileTypes: true });
    } catch {
      continue;
    }
    children.sort((left, right) => left.name.localeCompare(right.name));
    for (let index = children.length - 1; index >= 0; index -= 1) {
      const child = children[index];
      if (child.isSymbolicLink() || child.name.startsWith(".") || SENSITIVE_FILE_PATTERN.test(child.name)) continue;
      const relative = current.relative ? `${current.relative}/${child.name}` : child.name;
      const absolute = path.join(current.directory, child.name);
      if (child.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.has(child.name) && current.depth < limits.discoveryDepth) {
          stack.push({ directory: absolute, relative, depth: current.depth + 1 });
        }
        continue;
      }
      if (!child.isFile() || !isSafeTextFile(child.name)) continue;
      const stat = safeLstat(absolute);
      if (!stat?.isFile() || stat.isSymbolicLink()) continue;
      files.push({
        path: toPosixPath(relative),
        role: skillFileRole(relative),
        language: skillFileLanguage(child.name),
        size_bytes: stat.size,
        readable: stat.size <= limits.fileBytes,
      });
      if (files.length >= limits.filesPerSkill) {
        truncated = true;
        break;
      }
    }
  }
  if (stack.length) truncated = true;
  files.sort((left, right) => {
    if (left.path === SKILL_ENTRY_FILE) return -1;
    if (right.path === SKILL_ENTRY_FILE) return 1;
    return left.path.localeCompare(right.path);
  });
  return { files, truncated };
}

function publicSkillSummary(entry) {
  return {
    id: entry.id,
    root_id: entry.rootId,
    name: entry.name,
    description: entry.description,
    source_kind: entry.root.sourceKind,
    scope: entry.root.scope,
    location: joinDisplayPath(entry.root.location, entry.relativeDir),
    entry_file: SKILL_ENTRY_FILE,
  };
}

function parseSkillMetadata(text) {
  const source = String(text || "").replace(/\r\n/g, "\n");
  if (!source.startsWith("---\n")) return {};
  const end = source.indexOf("\n---", 4);
  if (end < 0) return {};
  const lines = source.slice(4, end).split("\n");
  const metadata = {};
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^([A-Za-z][A-Za-z0-9_-]*):(?:\s*(.*))?$/);
    if (!match) continue;
    const key = match[1];
    let value = String(match[2] || "").trim();
    if (value === ">" || value === "|") {
      const folded = value === ">";
      const block = [];
      while (index + 1 < lines.length && /^(?:\s+|$)/.test(lines[index + 1])) {
        index += 1;
        block.push(lines[index].replace(/^\s{1,4}/, ""));
      }
      value = folded ? block.join(" ").replace(/\s+/g, " ").trim() : block.join("\n").trim();
    }
    metadata[key] = unquoteYamlScalar(value);
  }
  return metadata;
}

function readFilePrefix(filePath, maxBytes) {
  let handle;
  try {
    handle = fs.openSync(filePath, "r");
    const buffer = Buffer.alloc(maxBytes);
    const bytesRead = fs.readSync(handle, buffer, 0, maxBytes, 0);
    return buffer.subarray(0, bytesRead).toString("utf8");
  } catch {
    return "";
  } finally {
    if (handle != null) fs.closeSync(handle);
  }
}

function normalizeRelativeFile(value, maxChars) {
  const input = String(value || "").trim().replace(/\\/g, "/");
  if (!input || input.length > maxChars || input.includes("\0") || input.startsWith("/") || /^[A-Za-z]:\//.test(input)) return "";
  const normalized = path.posix.normalize(input);
  if (normalized === "." || normalized === ".." || normalized.startsWith("../") || normalized.includes("/../")) return "";
  return normalized;
}

function isSafeTextFile(fileName) {
  const lower = String(fileName || "").toLowerCase();
  return SAFE_TEXT_EXTENSIONS.has(path.extname(lower)) || SAFE_EXTENSIONLESS_FILES.has(lower);
}

function skillFileRole(relativePath) {
  if (relativePath === SKILL_ENTRY_FILE) return "instructions";
  const first = relativePath.split("/")[0].toLowerCase();
  if (/^references?$/.test(first)) return "reference";
  if (/^templates?$/.test(first)) return "template";
  if (/^examples?$/.test(first)) return "example";
  if (/^scripts?$/.test(first)) return "script";
  return "resource";
}

function skillFileLanguage(fileName) {
  const extension = path.extname(String(fileName || "").toLowerCase()).replace(/^\./, "");
  if (["md", "mdx"].includes(extension)) return "markdown";
  if (["yaml", "yml"].includes(extension)) return "yaml";
  if (["js", "mjs", "cjs", "jsx"].includes(extension)) return "javascript";
  if (["ts", "tsx"].includes(extension)) return "typescript";
  return extension || "text";
}

function compareSkillEntries(left, right) {
  return left.name.localeCompare(right.name) || left.root.sourceKind.localeCompare(right.root.sourceKind) || left.relativeDir.localeCompare(right.relativeDir);
}

function sanitizeSkillId(value) {
  const text = String(value || "").trim();
  return /^skill-[a-f0-9]{24}$/.test(text) ? text : "";
}

function sanitizeSkillName(value, fallback) {
  const text = String(value || "").replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
  return (text || fallback || "Unnamed Skill").slice(0, 160);
}

function sanitizeDescription(value) {
  return String(value || "").replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 600);
}

function sanitizeToken(value, fallback) {
  const text = String(value || "").trim().toLowerCase().replace(/[^a-z0-9_-]+/g, "_");
  return text.slice(0, 48) || fallback;
}

function sanitizeDisplayLocation(value, fallback) {
  const text = String(value || "").replace(/[\x00-\x1f\x7f]+/g, " ").replace(/\s+/g, " ").trim();
  return (text || fallback).slice(0, 240);
}

function unquoteYamlScalar(value) {
  const text = String(value || "").trim();
  if (text.startsWith('"') && text.endsWith('"')) {
    try {
      return JSON.parse(text);
    } catch {
      return text.slice(1, -1);
    }
  }
  if (text.startsWith("'") && text.endsWith("'")) return text.slice(1, -1).replace(/''/g, "'");
  return text;
}

function joinDisplayPath(root, relative) {
  return relative && relative !== "." ? `${String(root).replace(/[\\/]+$/, "")}/${relative}` : root;
}

function toPosixPath(value) {
  return String(value || "").split(path.sep).join("/");
}

function pathWithin(parent, child) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith(`..${path.sep}`) && relative !== ".." && !path.isAbsolute(relative));
}

function hashId(value) {
  return createHash("sha256").update(`peekmyagent-skill-v1\0${value}`).digest("hex").slice(0, 24);
}

function safeRealPath(value) {
  try {
    return fs.realpathSync.native(value);
  } catch {
    return null;
  }
}

function safeStat(value) {
  try {
    return fs.statSync(value);
  } catch {
    return null;
  }
}

function safeLstat(value) {
  try {
    return fs.lstatSync(value);
  } catch {
    return null;
  }
}

function serviceError(statusCode, message) {
  const error = new Error(message);
  error.statusCode = statusCode;
  return error;
}

function cloneJson(value) {
  return JSON.parse(JSON.stringify(value));
}
