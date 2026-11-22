#!/usr/bin/env node
// Fails on Cursor names left in the port, skill frontmatter drift, bare pstack commands, and broken relative links.
// Usage: node scripts/check.mjs [--quiet]

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, posix, relative } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const SKIP_DIRS = new Set([".git", "node_modules", "test"]);
const ALLOWED_FILES = new Set(["docs/porting.md", "LICENSE", "scripts/check.mjs"]);
// A line about upstream itself may name Cursor when it ends with <!-- upstream -->.
const ATTRIBUTION = /cursor\/plugins|github\.com\/cursor\b|<!-- upstream -->\s*$/;

const CURSOR_TERMS = [
  [/\bCursor\b/, "Cursor"],
  [/\.cursor\b|\.cursor-plugin/, ".cursor path"],
  [/\.mdc\b|\bmdc\b/, ".mdc rule"],
  [/\bAskQuestion\b/, "AskQuestion"],
  [/generalPurpose/, "generalPurpose"],
  [/readonly: ?(true|false)/, "readonly:"],
  [/environment: ?"(cloud|local)"/, "environment:"],
  [/cloud_base_branch/, "cloud_base_branch"],
  [/file_attachments/, "file_attachments"],
  [/`Task`|\bTask (tool|subagent|call|spawn)/, "Task tool"],
  [/\btodo ?list\b/i, "todolist"],
  [/\bclaude-(opus|fable|sonnet|haiku)-\d/, "Cursor model slug"],
  [/\bgemini-\d|\bgrok\b|\bgpt-\d/i, "non-Claude slug"],
  [/inherit-parent/, "inherit-parent"],
  [/agent-transcripts/, "agent-transcripts"],
  [/update_state|SendToUser|api2\.cursor/, "Cursor Automations"],
  [/\bdeslop\b|cursor-team-kit|control-ui|control-cli/, "cursor-team-kit"],
  [/is_background/, "is_background"],
  [/[Cc]ustom [Mm]odes?\b/, "Custom Mode"],
  [/[Cc]loud agents?\b/, "cloud agent"],
];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    if (SKIP_DIRS.has(name)) return [];
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

const files = walk(ROOT).map((p) => relative(ROOT, p).split("\\").join("/"));
const textFiles = files.filter((f) => /\.(md|sh|json)$/.test(f));
const skills = readdirSync(join(ROOT, "skills")).filter((n) => existsSync(join(ROOT, "skills", n, "SKILL.md")));
const problems = [];
const fail = (file, line, msg) => problems.push(`${file}${line ? `:${line}` : ""}: ${msg}`);

// 1. Cursor names.
for (const file of textFiles) {
  if (ALLOWED_FILES.has(file)) continue;
  readFileSync(join(ROOT, file), "utf8").split("\n").forEach((text, i) => {
    if (ATTRIBUTION.test(text)) return;
    for (const [re, label] of CURSOR_TERMS) if (re.test(text)) fail(file, i + 1, `${label}: ${text.trim().slice(0, 140)}`);
  });
}

// 2. Bare pstack commands. A user types /pstack:<name>.
const bare = new RegExp(`(?<![\\w:./\\-\\[\`(])\`?/(${skills.join("|")})\\b(?![/\\w-]|\\.\\w)`);
for (const file of textFiles.filter((f) => f.endsWith(".md"))) {
  if (ALLOWED_FILES.has(file)) continue;
  readFileSync(join(ROOT, file), "utf8").split("\n").forEach((text, i) => {
    const m = text.match(bare);
    if (m) fail(file, i + 1, `bare command /${m[1]}, write /pstack:${m[1]}`);
  });
}

// 3. Skill and agent frontmatter.
const frontmatter = (text) => text.match(/^---\n([\s\S]*?)\n---/)?.[1];
for (const skill of skills) {
  const file = `skills/${skill}/SKILL.md`;
  const fm = frontmatter(readFileSync(join(ROOT, file), "utf8"));
  if (!fm) { fail(file, 1, "no frontmatter"); continue; }
  const name = fm.match(/^name:\s*["']?([^"'\n]+)["']?\s*$/m)?.[1];
  if (name !== skill) fail(file, 1, `name ${JSON.stringify(name)} differs from folder ${skill}`);
  if (!/^description:/m.test(fm)) fail(file, 1, "no description");
  if (!/^disable-model-invocation: true$/m.test(fm)) fail(file, 1, "missing disable-model-invocation: true");
  for (const key of ["icon", "color"]) if (new RegExp(`^${key}:`, "m").test(fm)) fail(file, 1, `${key}: is Cursor-only`);
}
const MODELS = new Set(["opus", "sonnet", "haiku", "fable", "inherit"]);
for (const file of files.filter((f) => /^agents\/[^/]+\.md$/.test(f))) {
  const fm = frontmatter(readFileSync(join(ROOT, file), "utf8"));
  if (!fm) { fail(file, 1, "no frontmatter"); continue; }
  const model = fm.match(/^model:\s*(\S+)/m)?.[1];
  if (model && !MODELS.has(model)) fail(file, 1, `model ${model} is not a Claude Code alias`);
}

// 4. Relative links.
const LINK = /\]\(([^)\s]+)\)/g;
for (const file of textFiles.filter((f) => f.endsWith(".md"))) {
  const text = readFileSync(join(ROOT, file), "utf8").replace(/`[^`\n]*`/g, "");
  for (const [, href] of text.matchAll(LINK)) {
    const target = href.replace(/[#?].*/, "");
    if (!target || /^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith("$")) continue;
    const path = posix.normalize(posix.join(posix.dirname(file), target));
    if (path.startsWith("..") || !existsSync(join(ROOT, path))) fail(file, null, `broken link ${href}`);
  }
}

// 5. Manifests parse and agree.
const plugin = JSON.parse(readFileSync(join(ROOT, ".claude-plugin/plugin.json"), "utf8"));
const market = JSON.parse(readFileSync(join(ROOT, ".claude-plugin/marketplace.json"), "utf8"));
const entry = market.plugins?.find((p) => p.name === plugin.name);
if (!entry) fail(".claude-plugin/marketplace.json", null, `no plugin entry named ${plugin.name}`);
JSON.parse(readFileSync(join(ROOT, "hooks/hooks.json"), "utf8"));

for (const p of problems) console.log(`FAIL ${p}`);
if (problems.length) {
  console.log(`\n${problems.length} problem(s).`);
  process.exit(1);
}
if (!process.argv.includes("--quiet")) console.log(`ok: ${skills.length} skills, ${textFiles.length} text files checked.`);
