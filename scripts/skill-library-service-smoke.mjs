#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { SkillLibraryService } from "../src/server/skill-library-service.mjs";

const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "peek-skill-library-"));
const skillsRoot = path.join(temporaryRoot, "skills");
const outsideFile = path.join(temporaryRoot, "outside.md");
try {
  const auditSkill = path.join(skillsRoot, "audit-trace");
  fs.mkdirSync(path.join(auditSkill, "references"), { recursive: true });
  fs.mkdirSync(path.join(auditSkill, "scripts"), { recursive: true });
  fs.mkdirSync(path.join(auditSkill, ".private"), { recursive: true });
  fs.writeFileSync(
    path.join(auditSkill, "SKILL.md"),
    [
      "---",
      "name: audit-trace",
      "description: >",
      "  Inspect captured evidence",
      "  before drawing a conclusion.",
      "---",
      "# Audit Trace",
      "Read `references/checklist.md` before reporting.",
      "",
    ].join("\n"),
  );
  fs.writeFileSync(path.join(auditSkill, "references", "checklist.md"), "# Checklist\n\nKeep provenance visible.\n");
  fs.writeFileSync(path.join(auditSkill, "scripts", "verify.mjs"), "export const ok = true;\n");
  fs.writeFileSync(path.join(auditSkill, ".env"), "TOKEN=must-not-be-listed\n");
  fs.writeFileSync(path.join(auditSkill, ".private", "notes.md"), "hidden\n");
  fs.writeFileSync(path.join(auditSkill, "large.md"), "x".repeat(384));
  fs.writeFileSync(outsideFile, "outside secret\n");
  try {
    fs.symlinkSync(outsideFile, path.join(auditSkill, "references", "outside.md"));
  } catch {
    // Symlink creation may be unavailable on a restricted Windows host.
  }

  const simpleSkill = path.join(skillsRoot, "simple");
  fs.mkdirSync(simpleSkill, { recursive: true });
  fs.writeFileSync(path.join(simpleSkill, "SKILL.md"), "# Simple\n");

  const service = new SkillLibraryService({
    roots: [{ sourceKind: "shared", scope: "user", location: "~/.agents/skills", path: skillsRoot }],
    limits: { fileBytes: 256 },
  });
  const catalog = service.list();
  assert.equal(catalog.contract_version, 1);
  assert.equal(catalog.skill_count, 2);
  assert.equal(catalog.roots[0].skill_count, 2);
  assert.equal(catalog.skills[0].name, "audit-trace");
  assert.equal(catalog.skills[0].description, "Inspect captured evidence before drawing a conclusion.");
  assert.equal(JSON.stringify(catalog).includes(temporaryRoot), false, "catalog must not expose absolute paths");
  assert.equal(JSON.stringify(catalog).includes("Audit Trace"), false, "catalog must not preload Skill body content");

  const audit = catalog.skills.find((skill) => skill.name === "audit-trace");
  const instructions = service.readDocument({ skillId: audit.id });
  assert.equal(instructions.document.path, "SKILL.md");
  assert.equal(instructions.document.translation_kind, "skill_document");
  assert.match(instructions.document.content, /Read `references\/checklist\.md`/);
  assert.deepEqual(
    instructions.skill.files.map((file) => file.path),
    ["SKILL.md", "large.md", "references/checklist.md", "scripts/verify.mjs"],
  );
  assert.equal(instructions.skill.files.find((file) => file.path === "large.md").readable, false);
  assert.equal(JSON.stringify(instructions.skill.files).includes(".env"), false);
  assert.equal(JSON.stringify(instructions.skill.files).includes("outside.md"), false);
  assert.equal(JSON.stringify(instructions.skill.files).includes(".private"), false);

  const reference = service.readDocument({ skillId: audit.id, file: "references/checklist.md" });
  assert.equal(reference.document.translation_kind, "skill_resource");
  assert.equal(reference.document.role, "reference");
  assert.match(reference.document.content, /Keep provenance visible/);
  assert.equal(reference.document.sha256.length, 64);

  assert.throws(
    () => service.readDocument({ skillId: audit.id, file: "../outside.md" }),
    (error) => error.statusCode === 400 && /Invalid Skill file path/.test(error.message),
  );
  assert.throws(
    () => service.readDocument({ skillId: audit.id, file: "large.md" }),
    (error) => error.statusCode === 413 && /too large/.test(error.message),
  );
  assert.throws(
    () => service.readDocument({ skillId: "skill-000000000000000000000000" }),
    (error) => error.statusCode === 404,
  );

  const stable = new SkillLibraryService({
    roots: [{ sourceKind: "shared", scope: "user", location: "redacted", path: skillsRoot }],
    limits: { fileBytes: 256 },
  }).list();
  assert.equal(stable.skills.find((skill) => skill.name === "audit-trace").id, audit.id, "Skill ids must be stable for one canonical path");

  console.log("Skill library service smoke passed");
} finally {
  fs.rmSync(temporaryRoot, { recursive: true, force: true });
}
