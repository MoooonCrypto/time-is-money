#!/usr/bin/env node
// Applies three layers of guardrails to the current project (idempotent):
//   1. permissions.deny rules in .claude/settings.json          (command-based)
//   2. PreToolUse Bash hook  .claude/hooks/guardrail.js          (command-based, catches indirect forms)
//   3. rule block in AGENTS.md (and CLAUDE.md if it exists)      (agent-rule-based)
// Usage: node apply-guardrails.js [--dry-run] [--remove]
const fs = require('fs');
const path = require('path');

const root = process.cwd();
const skillDir = path.resolve(__dirname, '..');
const dry = process.argv.includes('--dry-run');
const remove = process.argv.includes('--remove');

const DENY = [
  ...['add', 'commit', 'push', 'pull', 'fetch', 'merge', 'rebase', 'reset', 'checkout', 'switch',
    'restore', 'stash', 'cherry-pick', 'revert', 'tag', 'branch', 'clean', 'rm', 'mv', 'am', 'apply',
    'worktree', 'submodule', 'config', 'remote', 'gc', 'prune', 'reflog', 'update-ref', 'filter-branch',
  ].map((c) => `Bash(git ${c}:*)`),
  ...['add', 'commit', 'push', 'reset', 'checkout', 'clean', 'merge', 'rebase', 'stash'].map((c) => `Bash(git -C * ${c}:*)`),
  'Bash(gh pr create:*)', 'Bash(gh pr merge:*)', 'Bash(gh pr close:*)', 'Bash(gh pr edit:*)',
  'Bash(gh pr comment:*)', 'Bash(gh pr review:*)', 'Bash(gh issue create:*)', 'Bash(gh issue edit:*)',
  'Bash(gh issue close:*)', 'Bash(gh issue comment:*)', 'Bash(gh release:*)', 'Bash(gh repo:*)',
  'Bash(gh workflow run:*)',
  'Bash(rm:*)', 'Bash(rmdir:*)', 'Bash(unlink:*)', 'Bash(trash:*)', 'Bash(shred:*)', 'Bash(srm:*)',
  'Bash(find * -delete*)', 'Bash(find * -exec rm*)', 'Bash(xargs rm*)', 'Bash(xargs * rm*)',
  'Bash(npm install:*)', 'Bash(npm i:*)', 'Bash(npm ci:*)', 'Bash(npm add:*)', 'Bash(npm update:*)',
  'Bash(npm uninstall:*)', 'Bash(npm link:*)',
  'Bash(yarn add:*)', 'Bash(yarn install:*)', 'Bash(yarn remove:*)',
  'Bash(pnpm add:*)', 'Bash(pnpm install:*)', 'Bash(pnpm i:*)', 'Bash(pnpm remove:*)', 'Bash(pnpm dlx:*)',
  'Bash(bun add:*)', 'Bash(bun install:*)', 'Bash(bun remove:*)',
  'Bash(npx expo install:*)', 'Bash(expo install:*)',
  'Bash(pip install:*)', 'Bash(pip3 install:*)', 'Bash(pipx install:*)', 'Bash(uv pip install:*)', 'Bash(uv add:*)',
  'Bash(python -m pip install:*)', 'Bash(python3 -m pip install:*)',
  'Bash(brew install:*)', 'Bash(brew upgrade:*)', 'Bash(brew uninstall:*)', 'Bash(brew tap:*)',
  'Bash(pod install:*)', 'Bash(pod update:*)', 'Bash(gem install:*)', 'Bash(bundle install:*)',
  'Bash(bundle add:*)', 'Bash(cargo install:*)', 'Bash(cargo add:*)', 'Bash(go install:*)', 'Bash(go get:*)',
  'Bash(swift package update:*)', 'Bash(swift package resolve:*)',
  'Bash(curl * | sh*)', 'Bash(curl * | bash*)', 'Bash(wget * | sh*)', 'Bash(wget * | bash*)',
  // Guardrail files themselves: no editing through the file tools or shell.
  'Edit(.claude/settings.json)', 'Write(.claude/settings.json)',
  'Edit(.claude/settings.local.json)', 'Write(.claude/settings.local.json)',
  'Edit(.claude/hooks/**)', 'Write(.claude/hooks/**)',
  // Dependency manifests: adding a dependency by hand is the same as installing it.
  'Edit(package.json)', 'Write(package.json)', 'Edit(package-lock.json)', 'Write(package-lock.json)',
  'Edit(**/Podfile)', 'Write(**/Podfile)', 'Edit(**/Podfile.lock)', 'Write(**/Podfile.lock)',
  'Edit(**/Package.resolved)', 'Write(**/Package.resolved)',
];

const HOOK_CMD = 'node "$CLAUDE_PROJECT_DIR/.claude/hooks/guardrail.js"';
const BEGIN = '<!-- setup-iOS:begin -->';
const END = '<!-- setup-iOS:end -->';
const log = (m) => console.log((dry ? '[dry-run] ' : '') + m);
const write = (f, c) => { if (!dry) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, c); } };

// 1 + 2: settings.json (deny rules + hook)
const settingsFile = path.join(root, '.claude', 'settings.json');
const s = fs.existsSync(settingsFile) ? JSON.parse(fs.readFileSync(settingsFile, 'utf8')) : {};
s.permissions = s.permissions || {};
const cur = s.permissions.deny || [];
s.permissions.deny = remove ? cur.filter((r) => !DENY.includes(r)) : [...new Set([...cur, ...DENY])];
if (!s.permissions.deny.length) delete s.permissions.deny;
if (!Object.keys(s.permissions).length) delete s.permissions;

s.hooks = s.hooks || {};
const pre = (s.hooks.PreToolUse || []).filter((g) => !(g.hooks || []).some((h) => h.command === HOOK_CMD));
if (!remove) pre.push({ matcher: 'Bash', hooks: [{ type: 'command', command: HOOK_CMD }] });
if (pre.length) s.hooks.PreToolUse = pre; else delete s.hooks.PreToolUse;
if (!Object.keys(s.hooks).length) delete s.hooks;

// Order matters: the settings.json deny rule blocks Edit/Write, but this script is run by the user/Bash.
write(settingsFile, JSON.stringify(s, null, 2) + '\n');
log(`${remove ? 'removed' : 'applied'} deny rules + hook registration in ${settingsFile}`);

const hookDest = path.join(root, '.claude', 'hooks', 'guardrail.js');
if (remove) { log(`hook script kept at ${hookDest} (delete it yourself if unwanted)`); }
else { write(hookDest, fs.readFileSync(path.join(skillDir, 'assets', 'guardrail-hook.js'), 'utf8')); log(`installed ${hookDest}`); }

// 3: agent rules in AGENTS.md (and CLAUDE.md when present)
const rules = fs.readFileSync(path.join(skillDir, 'assets', 'agent-rules.md'), 'utf8').trim();
const block = `${BEGIN}\n${rules}\n${END}`;
const re = new RegExp(`\\n*${BEGIN}[\\s\\S]*?${END}\\n*`);
for (const name of ['AGENTS.md', 'CLAUDE.md']) {
  const f = path.join(root, name);
  if (!fs.existsSync(f)) continue;
  let t = fs.readFileSync(f, 'utf8');
  t = re.test(t) ? t.replace(re, remove ? '\n' : `\n\n${block}\n`) : remove ? t : `${t.replace(/\s*$/, '')}\n\n${block}\n`;
  write(f, t);
  log(`${remove ? 'removed rule block from' : 'rule block in'} ${f}`);
}
