// PreToolUse hook: runs the local CI gate (`npm run check`) before any
// `git push` issued through the Bash or PowerShell tool, and blocks the push
// (exit code 2) when it fails.
//
// Written in Node rather than shell + jq because jq is not installed on every
// dev machine; without it the previous shell version silently let every push
// through.
import { spawnSync } from 'node:child_process';

const MAX_OUTPUT_LINES = 80;

function readStdin() {
  return new Promise(resolve => {
    let data = '';
    process.stdin.setEncoding('utf8');
    process.stdin.on('data', chunk => (data += chunk));
    process.stdin.on('end', () => resolve(data));
  });
}

let command = '';
try {
  const input = JSON.parse(await readStdin());
  command = String(input?.tool_input?.command ?? '');
} catch {
  // Unreadable hook input: nothing to check, don't get in the way.
  process.exit(0);
}

// `git push`, also with options in between (`git -C path push`), but not
// other commands that merely mention the words.
if (!/\bgit\b[^|;&\n]*\bpush\b/.test(command)) {
  process.exit(0);
}

const result = spawnSync('npm run check', {
  cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(),
  shell: true,
  encoding: 'utf8',
  env: { ...process.env, CI: '1', FORCE_COLOR: '0' },
});

if (result.status === 0) {
  process.exit(0);
}

const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`
  .trimEnd()
  .split(/\r?\n/)
  .slice(-MAX_OUTPUT_LINES)
  .join('\n');

console.error(output);
console.error(
  '\nLocal CI failed (`npm run check`) - push blocked. Fix lint, formatting, type errors or tests, then push again.'
);
process.exit(2);
