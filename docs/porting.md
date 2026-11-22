# Porting pstack from Cursor to Claude Code

This plugin is a native Claude Code port of [pstack](https://github.com/cursor/plugins/tree/main/pstack) by Lauren Tan (MIT), imported from `cursor/plugins@7a58391` (pstack 0.15.46). Upstream ships Cursor-worded skills plus an adapter table that the agent must read first. This port rewrites the skills in Claude Code terms, so no adapter exists and no skill asks the agent to translate anything.

Use this file when you pull a newer upstream version. Every rule below is one the port already applies. `node scripts/check.mjs` fails on any Cursor name that slips back in.

## Ground rules

- Keep the author's voice, structure, and rules. Change only what names a Cursor tool, path, model, feature, or product, plus prose that only makes sense in Cursor. Do not rewrite for style, do not shorten, and do not add new rules.
- Write the Claude Code name directly. Never write "Cursor's X, which in Claude Code is Y". After the port, Cursor appears only in attribution and in `docs/porting.md`.
- When a Cursor-only feature has no Claude Code counterpart, delete the step or sentence if nothing depends on it. If later steps depend on it, replace it with the nearest Claude Code mechanism listed below.

## The plugin root

`${CLAUDE_PLUGIN_ROOT}` is the plugin root, the folder that holds `skills/`, `agents/`, and `docs/`. Claude Code substitutes it when a skill loads through `/pstack:<name>`, and the pstack SessionStart hook prints its real path into every session. A file read with `Read` shows the literal text `${CLAUDE_PLUGIN_ROOT}`, which means that same folder.

Write every cross-file path as `${CLAUDE_PLUGIN_ROOT}/skills/<name>/...` or `${CLAUDE_PLUGIN_ROOT}/docs/...` when the agent must open it. Relative markdown links between files (`[arena](../arena/SKILL.md)`) stay as they are, because they render on GitHub.

## Running another pstack skill

Every pstack skill keeps `disable-model-invocation: true`, so nothing fires unless the user types it or another pstack skill routes to it. The `Skill` tool refuses those skills. So:

- Inside a skill, "the **swarm** skill" or "run **swarm**" means: `Read` `${CLAUDE_PLUGIN_ROOT}/skills/swarm/SKILL.md` and follow it. The convention is stated once in poteto-mode, worker.md, and the SessionStart hook, so leave bold skill names alone.
- When the user should type a command, write `/pstack:<name>`, never a bare `/<name>`. This holds for every pstack skill, including `/pstack:poteto-mode`.
- Bundled Claude Code skills keep their bare names: `/loop`, `/simplify`, `/code-review`, `/security-review`, `/goal`, `/init`.

## Tools

| Cursor | Claude Code |
| --- | --- |
| `Task` tool, Task subagent, Task call | `Agent` tool |
| `AskQuestion` | `AskUserQuestion`. In headless `claude -p` runs it is absent, so ask in plain text. |
| todolist, todo list, "copy the steps into the todolist tool" | the task list: `TaskCreate` one task per step, `TaskUpdate` as each starts and finishes. Write "task list", not "todolist". |
| Grep, Glob, Read, Edit, Write, Shell | `Grep`, `Glob`, `Read`, `Edit`, `Write`, `Bash` |
| Cursor's built-in `create-skill` | write the SKILL.md by hand per the Authoring a skill playbook. `/skill-creator` helps when the user has it installed. |
| Plan Mode | plan mode (shift+tab, or `/plan`) |
| Custom Mode (option+enter keeps a skill on) | the `pstack:poteto` output style (`/output-style pstack:poteto`). It tells Claude to start each new task with poteto-mode. |
| `/loop` | `/loop` (a Claude Code bundled skill with the same job) |

## Agent tool fields

| Cursor | Claude Code |
| --- | --- |
| `subagent_type: "poteto-agent"` | `subagent_type: "pstack:poteto-agent"` |
| `comment-sicko` | `subagent_type: "pstack:comment-sicko"` |
| `subagent_type: generalPurpose` | `subagent_type: "general-purpose"` |
| `readonly: true` | `subagent_type: "Explore"`, and the brief says "do not edit files". Check `git status` afterward. Explore cannot use MCP tools that write. |
| `readonly: false`, "agent mode" | `general-purpose` or `pstack:poteto-agent` |
| `environment: "cloud"` | `isolation: "worktree"`. Name the branch or commit the worker checks out. |
| `environment: "local"` | omit |
| `cloud_base_branch: <b>` | tell the worker to check out `<b>` first, with `isolation: "worktree"` |
| `run_in_background: true` | omit. Subagents run in the background by default and notify on finish. Pass `run_in_background: false` only when the next step blocks on the result. |
| `resume` an agent | `SendMessage` to that agent's id or name |
| `file_attachments` | list the absolute paths in the brief |
| `is_background: true` (agent frontmatter) | `background: true` |
| Cursor cloud agent, Project worker | a subagent with `isolation: "worktree"`, or a separate Claude Code session the user starts |

## Models

Claude Code's `Agent` tool takes `model` (`opus`, `sonnet`, `haiku`, `fable`, or omitted for the parent's model) and `effort` (`low`, `medium`, `high`, `xhigh`, `max`). A role value is `<model> <effort>`, such as `opus xhigh`, or `inherit`.

| Cursor slug or term | Claude Code role value |
| --- | --- |
| `claude-opus-5-5-xhigh-fast` | `opus xhigh` |
| `claude-opus-5-5-high-fast` | `opus high` |
| `claude-opus-5-5-<e>-fast` | `opus <e>` |
| `claude-fable-5-2-high` | `fable high` |
| `gemini-4-neon-xhigh`, any `gemini-*`, `grok-*`, `gpt-*` seat in a panel | `sonnet xhigh` (the third family in a Claude-only panel) |
| `inherit-parent`, `auto` | `inherit`: omit `model` and `effort` |
| `-fast` | drop it. Fast mode is a session toggle (`/fast`), not a model. |
| "vendor" in a cross-judge rule | "model family" (`fable`, `opus`, `sonnet`, `haiku`). A judge comes from a family other than the parent session's. |
| "Opus 5.5 always runs its `-fast` slug" | delete |
| `~/.cursor/rules/pstack-models.mdc` | `~/.claude/rules/pstack-models.md`. Claude Code loads every `.md` in `~/.claude/rules/` into each session, so the role lines are in context. If they are not, read the file. |
| `alwaysApply: true` frontmatter | none. The file has no frontmatter. |
| `# defaults: 3` | `# defaults: claude-1` |
| "If the Task tool rejects a slug" | "If the Agent tool rejects a model or effort" |

Default roles (written by `/pstack:setup-pstack`, used when a line is missing):

```
feature, refactoring: opus xhigh
bug-fix: opus xhigh
perf-issue: opus xhigh
hillclimb: opus xhigh
judgment and prose: opus xhigh
arena runners: fable high, opus high, sonnet xhigh
arena cross-judge pool: sonnet high, opus high
swarm workers: opus high
interrogate reviewers: fable high, opus high, sonnet xhigh
```

A panel entry may also be `cli:<command>`, such as `cli:codex exec` or `cli:gemini -p`. That seat runs as a `general-purpose` subagent that pipes its brief through the named CLI with `Bash` and reports the CLI's answer. It is how a Claude Code user gets a non-Claude reviewer back. It is never a default.

## Paths

| Cursor | Claude Code |
| --- | --- |
| `.cursor/skills/`, `~/.cursor/skills/` | `.claude/skills/`, `~/.claude/skills/` |
| `~/.cursor/plugins/`, `.cursor-plugin/plugin.json` | `~/.claude/plugins/`, `.claude-plugin/plugin.json` |
| `plugins/cache/` | `~/.claude/plugins/cache/` |
| `.cursor/rules/*.mdc`, always-applied rule, `AGENTS.md` as the agent's rules file | `CLAUDE.md`, or `.claude/rules/*.md`. A rule scoped to files uses `paths:` frontmatter. |
| `~/.cursor/projects/<slug>/agent-transcripts/<uuid>/<uuid>.jsonl` | `~/.claude/projects/<slug>/<session-id>.jsonl`. `<slug>` is the absolute workspace path with every `/` and `.` turned into `-`, so `/Users/you/proj` is `-Users-you-proj`. The newest `.jsonl` directly in that folder is the current session. Subagent transcripts live in `<session-id>/subagents/`. Read only the active workspace's folder. |
| `https://github.com/cursor/plugins/blob/main/pstack/<path>` | `${CLAUDE_PLUGIN_ROOT}/<path>` when the file ships in this plugin |
| `cursor.com/docs/...` | the matching `code.claude.com/docs/...` page, or delete the link |

## Cursor products and features

| Cursor | Claude Code |
| --- | --- |
| `/deslop` from `cursor-team-kit` | `/simplify` (bundled) |
| `control-ui`, `control-cli` from `cursor-team-kit` | the project's `verify-*` skill. Without one, drive the real app yourself (Playwright for a web UI, the built binary for a CLI) and offer `/pstack:create-verification-skill`. |
| Cursor's built-in babysit skill | delete the comparison. The Babysit playbook is the only babysit. |
| Bugbot | bot reviewers in general: Bugbot, Claude Code Review (`@claude review`, `/code-review --comment`), Copilot, CodeRabbit. Their comments are ordinary GitHub review threads, triaged the same way. A step that starts or waits for Bugbot becomes "request a bot review if the repo has one configured, else run `/code-review` locally". |
| Cursor Automations, routines, `update_state`, `SendToUser`, `api2.cursor.sh` webhooks | a scheduled run: `claude -p "<prompt>"` from cron or a CI schedule, or the claude-code-action GitHub Action. Delete when nothing depends on it. |
| Grok Bot | delete |
| Cursor (the product) as "the editor", "the IDE" | Claude Code, or "your editor" when the editor itself is meant |
| Cursor's models API | the `model` values the `Agent` tool schema lists |

## Frontmatter

- Skills: keep `name`, `description`, `disable-model-invocation`. Drop `icon` and `color` (Cursor only). `name` must equal the folder name.
- Agents: `name`, `description`, `model` (alias), `effort`, `background`, `color`. Drop Cursor slugs and `is_background`.

## Removed

- `automations/benny` (Cursor Automations only) and `skills/make-bot-ui` (Cursor routines plus Grok Bot). Neither has a Claude Code counterpart that keeps their shape.
- `docs/harness/claude-code.md`, the adapter this port replaces.

## Added

- `.claude-plugin/plugin.json` and `.claude-plugin/marketplace.json`. The repo is its own marketplace.
- `hooks/hooks.json` with a SessionStart hook that prints the plugin root and the routing convention.
- `output-styles/poteto.md`, the persistent mode.
- `scripts/check.mjs`, which fails on leftover Cursor names, frontmatter drift, and broken relative links.
