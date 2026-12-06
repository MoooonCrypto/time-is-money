---
name: setup-iOS
description: Set up AI guardrails for this iOS/Expo project so Claude cannot, on its own, change git state, delete files or folders, or install external modules. Applies three layers (permission deny rules, a PreToolUse Bash hook, and rules in AGENTS.md). Use when the user runs /setup-iOS, or asks to lock down, restrict, protect, or "禁止設定" the AI's git writes, deletions, or package installs (npm/pod/brew/pip etc.), or asks to remove/relax those restrictions.
---

# setup-iOS — layered guardrails for AI operations

Restrictions applied: (1) no git/gh operations that change anything (read-only `status`, `log`, `diff`, `show`, `blame`, `gh pr view|list|checks` stay allowed); (2) no deleting files or folders; (3) no installing external modules or hand-adding dependencies.

## Three layers (each covers gaps in the others)

| Layer | Where | Strength | Gap |
|---|---|---|---|
| Deny rules | `.claude/settings.json` `permissions.deny` | Enforced by the harness, beats permission modes. Also denies Edit/Write on settings, hooks and dependency manifests. | Matches command text only; misses indirect forms |
| Bash hook | `.claude/hooks/guardrail.js` (from `assets/guardrail-hook.js`) | Regex on the real command: catches `xargs rm`, `find -delete`, `python -c rmtree`, `fs.rm`, `curl \| sh`, `git -C x push`, chained commands. Allows read-only `git branch --list`-style forms. | Still pattern-based; cannot see deletions done inside a script file |
| Agent rules | marker block in `AGENTS.md` (and `CLAUDE.md` if present), from `assets/agent-rules.md` | Covers what commands cannot: no bypass attempts, no hand-editing manifests, subagents inherit the rules, only the user can lift them | Advice, not enforcement |

Why all three: deny rules and the hook are enforced but only see command text; the agent rules shape intent so Claude does not hunt for another route when blocked.

## Steps

1. Preview: `node .claude/skills/setup-iOS/scripts/apply-guardrails.js --dry-run`, summarize the deny list, hook, and AGENTS.md block for the user.
2. Apply: `node .claude/skills/setup-iOS/scripts/apply-guardrails.js`. It is idempotent and keeps other settings keys (e.g. `enabledPlugins`). Do not commit the result yourself; git writes are what is being denied.
3. Tell the user to restart the session or run `/permissions` and `/hooks` to confirm.
4. Relax later: `node .claude/skills/setup-iOS/scripts/apply-guardrails.js --remove` (removes deny rules, hook registration, and the AGENTS.md block; leaves `.claude/hooks/guardrail.js` for the user to delete). The user must run this themselves, since the settings files are deny-listed for Edit/Write.

## Limits to state honestly

- Cannot be fully airtight: the agent can still write a script file and run it, or overwrite a file's contents with the Write tool. For stronger guarantees recommend the sandbox or a restricted permission mode.
- `npx expo prebuild --clean -p ios` removes the generated `ios/` directory; it is deliberately allowed because the workflow needs it (AGENTS.md). Add `Bash(npx expo prebuild:*)` to the script's DENY list to block it.
- `npm run verify` and `npm run test:swift-core` stay allowed.
- The deny rule `git branch:*` also blocks `git branch --list` (the hook alone would allow it); use `git status` for the current branch.
- Because `package.json` is edit-denied, the user must edit scripts/config in it themselves; relax with `--remove` first if they want Claude to.
