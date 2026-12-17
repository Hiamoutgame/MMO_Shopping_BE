// Runs on `npm install` / `npm ci` (package.json "prepare"). Points git at the
// versioned hooks in .githooks/. Does nothing outside a git checkout (Docker
// build, CI artifacts), so it never breaks an install.
import { execFileSync } from 'node:child_process';
import { chmodSync, existsSync } from 'node:fs';

if (process.env.CI || !existsSync('.git')) process.exit(0);
try {
  execFileSync('git', ['config', 'core.hooksPath', '.githooks'], { stdio: 'ignore' });
  chmodSync('.githooks/pre-push', 0o755);
  console.log('[hooks] pre-push installed from .githooks/');
} catch {
  // git missing: skip silently.
}
