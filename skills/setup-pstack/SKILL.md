---
name: setup-pstack
description: Configure which models pstack uses per role and at what reasoning budget. Detects your available models and writes a user rule that overrides the skill defaults. Use for /pstack:setup-pstack, "configure pstack models", "pstack budget", or changing pstack's model choices.
disable-model-invocation: true
---

# Setup pstack

Write `~/.claude/rules/pstack-models.md`, a user rule that sets pstack's model per role. Claude Code loads every `.md` file in `~/.claude/rules/` into each new session, so the role lines are always in context.

## Steps

### 1. Detect available models

The detected models are the `model` values that the `Agent` tool schema lists in this session (normally `opus`, `sonnet`, `haiku`, and `fable`), each with the `effort` values the schema lists (normally `low`, `medium`, `high`, `xhigh`, `max`). That is the dependable source. If the schema lists none, ask the user which of those models their plan includes. Never write a model you have not confirmed is available. The alias `inherit` is always valid even though it is not a detected model.

Then check for non-Claude CLIs a panel seat could use: run `command -v codex gemini` and note which exist. A `cli:<command>` seat is valid only when its command exists.

### 2. Load current state

The default role-to-model mapping is the rule shape shown in step 5 below. If `~/.claude/rules/pstack-models.md` already exists, read it and treat its `# budget` line and its role values as the current choices. Otherwise start from those defaults. A line whose role is not in step 5, such as `hardest tasks`, `architect runners`, `reflect tooling`, or `why investigators`, is from a retired role. Drop it.

A rule without the `# defaults: claude-1` line comes from an older setup. Replace any value that is not `<model> <effort>`, `inherit`, or `cli:<command>` with the role's step 5 default, and tell the user which values you replaced. Every other value is the user's choice and stays.

### 3. Budget, map, and confirm

**(a) Ask for a budget.** Use `AskUserQuestion`, or plain text in a headless run. Offer these three options with these exact labels, and name the current budget when the rule records one. With no rule, say that `large` matches the skill defaults.

- `large — xhigh reasoning`
- `medium — high reasoning`
- `small — medium reasoning`

**(b) Apply it.** Build the working table from the skill defaults, and on a re-run keep any role you changed by model, list, or alias (`inherit`, `cli:<command>`). Models are the ones Phase A of the **arena** skill defines, so Fable is its own family. Each role has a target effort, which is its default's effort moved by the budget. `large` keeps it, `medium` lowers it one step, and `small` lowers it two steps, on the ladder `xhigh` > `high` > `medium` > `low`. No role runs above `xhigh`, and a target at the bottom of the ladder stays there. Most defaults are at `xhigh`, and each budget label names where those land. Set the effort of every `<model> <effort>` value in the role, panel entries included, to the role's target. If that model does not accept that effort, use its highest detected effort at or below the target, else mark the role as needing a choice. `inherit` and `cli:<command>` do not change. So `medium` turns `opus xhigh` into `opus high` and `opus high` into `opus medium`, and `small` turns them into `opus medium` and `opus low`. A `sonnet xhigh` panel seat takes the same move, so `medium` writes `sonnet high` and `small` writes `sonnet medium`.

**(c) Show the roles and confirm.** Show every role with its value, marking any model not in the detected set as needing a choice. Also list each line step 2 dropped. Ask whether to accept as-is or change specific roles, offering the detected models at `xhigh` or below, plus `inherit` (this role runs on the parent session's model) and any `cli:<command>` that step 1 found. Use `AskUserQuestion` when it can hold the choices, else plain text. For panel roles (arena runners, interrogate reviewers) the value is a list, and one subagent runs per entry, alias entries included, so the list length sets the count. `arena cross-judge pool` is also a list, but Arena runs one judge. It tries only values whose model differs from the parent session's model, in list order, so order it by preference. An `inherit` value never judges. A `cli:<command>` value can judge. `swarm workers` is the default model for every worker unless a race or comparison assigns another model per arm.

### 4. Validate

Every `<model> <effort>` value written must use a detected model and an effort at `xhigh` or below. `inherit` always passes. A `cli:<command>` passes when step 1 found the command. If a chosen value is not available, stop and ask again.

### 5. Write the rule

Write `~/.claude/rules/pstack-models.md` with no frontmatter, then the comment lines, the `# defaults: claude-1` line, a `# budget` line with the chosen label and the effort that label names, and one line per role, using the same labels poteto-mode uses. Overwrite the whole file so re-runs stay idempotent. Never put the role lines in `CLAUDE.md`. Shape:

```
# pstack model configuration. One line per role. Delete a line to fall back to the skill default.
# A value is `<model> <effort>`: pass them as the Agent tool's `model` and `effort`.
# `inherit` as a value: the role runs on the parent session's model (omit `model` and `effort`). Alias entries in a panel list still count toward its fan-out.
# `cli:<command>` in a panel list: a non-Claude seat that pipes its brief through that command.
# defaults: claude-1
# budget: large (xhigh)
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

### 6. Confirm

Tell the user the rule was written and that it applies to new sessions. Re-running this skill updates it.

### 7. Offer a verification skill (optional)

Check whether the project has a way to drive the real app for proof (a `verify-*` skill in `.claude/skills/`, or an existing harness). If not, offer once: "want a project-local verification skill, so agents can drive the app the way a user does and prove changes work? I can generate one with /pstack:create-verification-skill." On yes, read `${CLAUDE_PLUGIN_ROOT}/skills/create-verification-skill/SKILL.md` and follow it. On no, move on without pushing.

### 8. Offer a formal verification skill (optional)

Check whether the project already has a formal verification skill (a project skill that runs a model checker, a proof, or another verifier against the code). If not, offer once: "want a formal verification skill, so agents can prove a key property of your code holds in every case in scope, not only the cases tests reach? I can generate one with /pstack:create-formal-verification-skill." On yes, read `${CLAUDE_PLUGIN_ROOT}/skills/create-formal-verification-skill/SKILL.md` and follow it. On no, move on without pushing.

### 9. Offer the persistent mode (optional)

Offer once: "want poteto-mode on for every task, not only when you type /pstack:poteto-mode? Run `/output-style pstack:poteto`." Do not change the user's settings yourself.
