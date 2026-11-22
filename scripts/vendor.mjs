#!/usr/bin/env node
// Copies pstack into another repository as project-level Claude Code config, for environments that
// load a repo's .claude/ folder but not plugins (such as claude.ai/code cloud sessions).
// Usage: node scripts/vendor.mjs <target-repo>
// Re-running replaces the previous copy: files listed in .claude/pstack-files.txt are removed first.
//
// Layout in the target (the "pstack root" becomes <target>/.claude):
//   .claude/skills/<name>/      pstack skills, commands become /<name>
//   .claude/agents/*.md         poteto-agent, comment-sicko
//   .claude/output-styles/      poteto (/output-style poteto)
//   .claude/docs/               the guide and porting notes
//   .claude/hooks/pstack-session-start.sh, registered in .claude/settings.json
//   .claude/PSTACK.md           the README
//   .claude/pstack-files.txt    every file this script wrote

import { execSync } from "node:child_process";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const target = process.argv[2] && resolve(process.argv[2]);
if (!target || !existsSync(join(target, ".git"))) {
  console.error("usage: node scripts/vendor.mjs <target-git-repo>");
  process.exit(2);
}
const CLAUDE = join(target, ".claude");
const MANIFEST = join(CLAUDE, "pstack-files.txt");
const SKIP = new Set([".DS_Store", "node_modules", ".git"]);
// Tests, decorative images, and notes for maintaining the port stay in pstack-claude.
const SKIP_PATHS = new Set(["skills/statechart/scripts/test", "docs/guide/images", "docs/porting.md"]);
const HOOK = ".claude/hooks/pstack-session-start.sh";
const HOOK_COMMAND = `bash "$CLAUDE_PROJECT_DIR/${HOOK}"`;

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (SKIP.has(name) || SKIP_PATHS.has(relative(ROOT, path))) return [];
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

// Plugin names become project names: /pstack:x → /x, pstack:poteto-agent → poteto-agent.
function rewrite(text) {
  return text
    .replaceAll("${CLAUDE_PLUGIN_ROOT}", "${CLAUDE_PROJECT_DIR}/.claude")
    .replace(/(?<![\w-])pstack:(?=[a-z<])/g, "");
}

const plan = new Map(); // target-relative path → { bytes, executable }
const add = (dest, src, transform = true) => {
  let bytes = readFileSync(src);
  if (transform && /\.(md|sh)$/.test(src)) bytes = Buffer.from(rewrite(bytes.toString("utf8")));
  plan.set(dest, { bytes, executable: (statSync(src).mode & 0o111) !== 0 });
};
for (const src of walk(join(ROOT, "skills"))) add(`.claude/${relative(ROOT, src)}`, src);
for (const src of walk(join(ROOT, "agents"))) add(`.claude/${relative(ROOT, src)}`, src);
for (const src of walk(join(ROOT, "output-styles"))) add(`.claude/${relative(ROOT, src)}`, src);
for (const src of walk(join(ROOT, "docs"))) add(`.claude/${relative(ROOT, src)}`, src);
// The images stay in pstack-claude, so the guide links to them there.
for (const [p, e] of plan) if (p.startsWith(".claude/docs/guide/")) e.bytes = Buffer.from(e.bytes.toString("utf8").replaceAll("](./images/", "](https://github.com/kmekers/pstack-claude/blob/main/docs/guide/images/"));
add(".claude/PSTACK.md", join(ROOT, "README.md"));
const readme = plan.get(".claude/PSTACK.md");
readme.bytes = Buffer.concat([Buffer.from("> This is a copy of [kmekers/pstack-claude](https://github.com/kmekers/pstack-claude) as project config, so cloud sessions get it without installing a plugin. Commands are `/<name>`, such as `/poteto-mode`. Do not edit it here. To update, run `node scripts/vendor.mjs <this-repo>` from pstack-claude.\n\n"), readme.bytes]);
add(".claude/PSTACK-LICENSE", join(ROOT, "LICENSE"), false);

const version = JSON.parse(readFileSync(join(ROOT, ".claude-plugin/plugin.json"), "utf8")).version;
let commit = "unknown";
try { commit = execSync("git rev-parse --short HEAD", { cwd: ROOT }).toString().trim(); } catch {}
const hook = `#!/usr/bin/env bash
# pstack ${version} (${commit}), copied by kmekers/pstack-claude scripts/vendor.mjs. Do not edit; re-run the script.
root="\${CLAUDE_PROJECT_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}/.claude"
text="pstack ${version} is copied into this repo at \${root}. In pstack files, \\\${CLAUDE_PROJECT_DIR}/.claude and \\\${CLAUDE_PLUGIN_ROOT} both mean that folder. When a pstack skill says to run another pstack skill, Read \${root}/skills/<name>/SKILL.md and follow it; the Skill tool refuses pstack skills. Users type /<name>, such as /poteto-mode. Agents are poteto-agent and comment-sicko. Per-role models come from ~/.claude/rules/pstack-models.md when it exists."
python3 - "$text" <<'PY' 2>/dev/null || printf '%s\\n' "$text"
import json, sys
print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": sys.argv[1]}}))
PY
`;
plan.set(HOOK, { bytes: Buffer.from(hook), executable: true });

// Refuse to overwrite a file pstack did not write before.
const previous = existsSync(MANIFEST) ? readFileSync(MANIFEST, "utf8").split("\n").filter(Boolean) : [];
const owned = new Set(previous);
const clashes = [...plan.keys()].filter((p) => existsSync(join(target, p)) && !owned.has(p));
if (clashes.length) {
  console.error(`refusing to overwrite files pstack did not write:\n  ${clashes.join("\n  ")}`);
  process.exit(1);
}
for (const p of previous) rmSync(join(target, p), { force: true });
for (const [p, { bytes, executable }] of plan) {
  mkdirSync(dirname(join(target, p)), { recursive: true });
  writeFileSync(join(target, p), bytes);
  chmodSync(join(target, p), executable ? 0o755 : 0o644);
}
writeFileSync(MANIFEST, `# Written by kmekers/pstack-claude scripts/vendor.mjs, pstack ${version} (${commit}).\n.claude/pstack-files.txt\n${[...plan.keys()].sort().join("\n")}\n`);

// Register the hook, and drop the plugin entries so the plugin and this copy never load together.
const settingsPath = join(CLAUDE, "settings.json");
const settings = existsSync(settingsPath) ? JSON.parse(readFileSync(settingsPath, "utf8")) : {};
delete settings.extraKnownMarketplaces?.["pstack-claude"];
if (settings.extraKnownMarketplaces && !Object.keys(settings.extraKnownMarketplaces).length) delete settings.extraKnownMarketplaces;
delete settings.enabledPlugins?.["pstack@pstack-claude"];
if (settings.enabledPlugins && !Object.keys(settings.enabledPlugins).length) delete settings.enabledPlugins;
settings.hooks ??= {};
settings.hooks.SessionStart ??= [];
const registered = settings.hooks.SessionStart.some((g) => g.hooks?.some((h) => h.command === HOOK_COMMAND));
if (!registered) settings.hooks.SessionStart.push({ hooks: [{ type: "command", command: HOOK_COMMAND }] });
writeFileSync(settingsPath, `${JSON.stringify(settings, null, 2)}\n`);

console.log(`pstack ${version} (${commit}): ${plan.size} files into ${relative(process.cwd(), CLAUDE) || CLAUDE}`);
