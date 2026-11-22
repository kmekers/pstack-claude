#!/usr/bin/env bash
# Tells every session where pstack lives, so skills read with Read can find each other.
root="${CLAUDE_PLUGIN_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
text="pstack is installed at ${root} (\${CLAUDE_PLUGIN_ROOT} in pstack files means this folder). When a pstack skill says to run another pstack skill, Read ${root}/skills/<name>/SKILL.md and follow it; the Skill tool refuses pstack skills. Users type /pstack:<name>. Per-role models come from ~/.claude/rules/pstack-models.md when it exists."
python3 - "$text" <<'PY' 2>/dev/null || printf '%s\n' "$text"
import json, sys
print(json.dumps({"hookSpecificOutput": {"hookEventName": "SessionStart", "additionalContext": sys.argv[1]}}))
PY
