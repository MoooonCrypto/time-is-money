#!/usr/bin/env node
// PreToolUse hook (matcher: Bash). Blocks mutating git, deletions and package installs,
// including indirect forms that permission deny rules cannot see. Exit 2 = block.
let raw = '';
process.stdin.on('data', (d) => (raw += d));
process.stdin.on('end', () => {
  let cmd = '';
  try { cmd = JSON.parse(raw).tool_input.command || ''; } catch { process.exit(0); }
  const B = String.raw`(?:^|[;&|(\`\n]|\$\(|\s(?:sudo|env|command|time|nohup|exec)\s)\s*`; // command-position boundary
  const rules = [
    ['git の更新系操作',
      new RegExp(B + String.raw`git(?:\s+(?:-C\s+\S+|-c\s+\S+|--[\w-]+(?:=\S+)?))*\s+(?:add|commit|push|pull|fetch|merge|rebase|reset|checkout|switch|restore|stash|cherry-pick|revert|tag|clean|rm|mv|am|apply|worktree|submodule|gc|prune|reflog|update-ref|filter-branch|config|remote|branch)\b(?!\s+(?:--list|-l|--show-current|-a|-r|-v|-vv|list|-l\b)\b)`)],
    ['gh の更新系操作', new RegExp(B + String.raw`gh\s+(?:pr\s+(?:create|merge|close|edit|comment|review|ready)|issue\s+(?:create|edit|close|comment|delete)|release|repo|workflow\s+run|api\s+.*(?:-X|--method)\s+(?:POST|PUT|PATCH|DELETE))`, 'i')],
    ['ファイル/フォルダの削除', new RegExp(B + String.raw`(?:rm|rmdir|unlink|shred|trash|srm)\b`)],
    ['ファイル/フォルダの削除 (find)', /\bfind\b[^|;&]*(?:-delete|-exec\s+(?:rm|rmdir|unlink)\b)/],
    ['ファイル/フォルダの削除 (xargs)', /\bxargs\b[^|;&]*\b(?:rm|rmdir|unlink|trash)\b/],
    ['ファイル/フォルダの削除 (スクリプト経由)', /(?:rmtree|shutil\.rmtree|os\.(?:remove|unlink|rmdir)|Path\([^)]*\)\.(?:unlink|rmdir)|fs\.(?:rm|rmSync|rmdir|rmdirSync|unlink|unlinkSync)|FileUtils\.(?:rm|rm_rf|rm_r|remove)|File\.delete|removeItem\(at|unlink\s*\()/],
    ['ファイル/フォルダの削除 (mv /dev/null, 空のtruncate)', /\bmv\b[^|;&]*\s\/dev\/null\b/],
    ['外部モジュールのインストール', new RegExp(B + String.raw`(?:npm|pnpm|yarn|bun)\s+(?:install|i|ci|add|update|upgrade|remove|uninstall|link|dlx)\b`)],
    ['外部モジュールのインストール (expo)', /\b(?:npx\s+)?expo\s+install\b/],
    ['外部モジュールのインストール (pip等)', new RegExp(B + String.raw`(?:python3?\s+-m\s+)?(?:pip3?|pipx|uv\s+pip|uv|poetry|conda)\s+(?:install|add|sync)\b`)],
    ['外部モジュールのインストール (brew/pod/gem等)', new RegExp(B + String.raw`(?:brew\s+(?:install|upgrade|reinstall|uninstall|tap)|pod\s+(?:install|update|repo)|gem\s+install|bundle\s+(?:install|add|update)|cargo\s+(?:install|add)|go\s+(?:install|get)|swift\s+package\s+(?:update|resolve)|mint\s+install|carthage\s+(?:update|bootstrap)|npx\s+(?:--yes|-y)\b)`)],
    ['外部コードの取得と実行 (curl | sh)', /\b(?:curl|wget)\b[^|;&]*\|\s*(?:sudo\s+)?(?:ba|z)?sh\b/],
  ];
  for (const [name, re] of rules) {
    if (re.test(cmd)) {
      process.stderr.write(`[setup-iOS guardrail] ブロック: ${name}。ユーザーが自分で実行するか、ガードレールを解除してください。\nコマンド: ${cmd.slice(0, 200)}\n`);
      process.exit(2);
    }
  }
  process.exit(0);
});
