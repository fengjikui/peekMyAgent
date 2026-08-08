#!/usr/bin/env node
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startViewerServer } from "../src/viewer/server.mjs";

const temporaryRoot = fs.mkdtempSync(path.join(os.tmpdir(), "peek-skill-http-"));
const previousStateDir = process.env.PEEKMYAGENT_STATE_DIR;
process.env.PEEKMYAGENT_STATE_DIR = path.join(temporaryRoot, "state");
const workspace = path.join(temporaryRoot, "workspace");
const skillRoot = path.join(temporaryRoot, "skills");
const skillDir = path.join(skillRoot, "http-contract");
fs.mkdirSync(workspace, { recursive: true });
fs.mkdirSync(path.join(skillDir, "references"), { recursive: true });
fs.writeFileSync(path.join(skillDir, "SKILL.md"), "---\nname: http-contract\ndescription: Read on demand.\n---\n# HTTP contract\n");
fs.writeFileSync(path.join(skillDir, "references", "guide.md"), "# Guide\n");

let viewer;
try {
  viewer = await startViewerServer({
    cwd: workspace,
    storePath: path.join(temporaryRoot, "store.sqlite"),
    port: 0,
    skillLibraryRoots: [{ sourceKind: "shared", scope: "user", location: "~/.agents/skills", path: skillRoot }],
  });

  const catalogResponse = await fetch(`${viewer.url}/api/skills`);
  assert.equal(catalogResponse.status, 200);
  const catalog = await catalogResponse.json();
  assert.equal(catalog.skill_count, 1);
  assert.equal(catalog.skills[0].name, "http-contract");
  assert.equal(JSON.stringify(catalog).includes(temporaryRoot), false);

  const skillId = catalog.skills[0].id;
  const denied = await fetch(`${viewer.url}/api/skills/document?skill=${encodeURIComponent(skillId)}&file=SKILL.md`);
  assert.equal(denied.status, 403);

  const documentResponse = await fetch(
    `${viewer.url}/api/skills/document?skill=${encodeURIComponent(skillId)}&file=${encodeURIComponent("references/guide.md")}`,
    { headers: { "x-peekmyagent-intent": "skill-read" } },
  );
  assert.equal(documentResponse.status, 200);
  const document = await documentResponse.json();
  assert.equal(document.document.path, "references/guide.md");
  assert.equal(document.document.content, "# Guide\n");

  const traversal = await fetch(
    `${viewer.url}/api/skills/document?skill=${encodeURIComponent(skillId)}&file=${encodeURIComponent("../outside.md")}`,
    { headers: { "x-peekmyagent-intent": "skill-read" } },
  );
  assert.equal(traversal.status, 400);

  const home = await fetch(viewer.url);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /id="skillLibraryButton"/);

  console.log("Skill library HTTP smoke passed");
} finally {
  await viewer?.close?.();
  if (previousStateDir == null) delete process.env.PEEKMYAGENT_STATE_DIR;
  else process.env.PEEKMYAGENT_STATE_DIR = previousStateDir;
  fs.rmSync(temporaryRoot, { recursive: true, force: true });
}
