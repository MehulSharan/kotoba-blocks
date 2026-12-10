#!/usr/bin/env node
// check-reanimated-deps.js — static guard for the pre-Sweep-D hotfix:
// "[Reanimated] Dependencies should only be used on the web and are always
// ignored on native." Reanimated 4 hooks ignore a manual `dependencies`
// argument on native (and WARN once per session in dev) — closure tracking
// does the work automatically. The web rigs can never catch this (the
// argument is legal on web), so this scans the SOURCE for any Reanimated
// hook invoked with a second+ argument and fails loudly.
//
// Exit 0 = clean, exit 1 = violations (file:line listed).

const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, '..', 'kotoba-blocks', 'src');

// Hook name -> max number of arguments a legal (deps-free) call may pass.
// useAnimatedReaction(prepare, react) takes 2; the 3rd is the deps array.
const HOOKS = {
  useAnimatedStyle: 1,
  useAnimatedProps: 1,
  useAnimatedScrollHandler: 1,
  useDerivedValue: 1,
  useWorkletCallback: 1,
  useAnimatedReaction: 2,
};

/** Blank out comments and string contents so bracket/paren counting is
 *  honest. Keeps newlines and byte length so line numbers stay true. */
function stripCommentsAndStrings(src) {
  const out = src.split('');
  let i = 0;
  const n = src.length;
  while (i < n) {
    const c = src[i];
    // line comment
    if (c === '/' && src[i + 1] === '/') {
      while (i < n && src[i] !== '\n') out[i++] = ' ';
      continue;
    }
    // block comment
    if (c === '/' && src[i + 1] === '*') {
      out[i++] = ' ';
      out[i++] = ' ';
      while (i < n && !(src[i] === '*' && src[i + 1] === '/')) {
        if (src[i] !== '\n') out[i] = ' ';
        i++;
      }
      if (i < n) {
        out[i++] = ' ';
        if (i < n) out[i++] = ' ';
      }
      continue;
    }
    // single/double quoted strings (no escapes can escape us: we honor \)
    if (c === "'" || c === '"') {
      const q = c;
      out[i++] = ' ';
      while (i < n && src[i] !== q) {
        if (src[i] === '\\') {
          out[i++] = ' ';
          if (i < n && src[i] !== '\n') out[i++] = ' ';
        } else if (src[i] !== '\n') {
          out[i++] = ' ';
        } else {
          break; // unterminated — bail, leave the rest alone
        }
      }
      if (i < n && src[i] === q) out[i++] = ' ';
      continue;
    }
    // template literals (contents + interpolations all blanked)
    if (c === '`') {
      out[i++] = ' ';
      while (i < n && src[i] !== '`') {
        if (src[i] === '\\') {
          out[i++] = ' ';
          if (i < n) out[i++] = ' ';
        } else {
          if (src[i] !== '\n') out[i] = ' ';
          i++;
        }
      }
      if (i < n) out[i++] = ' ';
      continue;
    }
    i++;
  }
  return out.join('');
}

/** Count top-level arguments of the call whose open-paren is at `open`.
 *  Returns { args, close } or null if unbalanced within the file. */
function countArgs(text, open) {
  let depth = 0;
  let commas = 0;
  for (let i = open; i < text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[' || c === '{') {
      depth++;
    } else if (c === ')' || c === ']' || c === '}') {
      depth--;
      if (depth === 0) return { args: commas + 1, close: i };
    } else if (c === ',' && depth === 1) {
      commas++;
    }
  }
  return null;
}

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(e.name)) out.push(p);
  }
  return out;
}

const violations = [];
const scanned = [];
for (const file of walk(SRC)) {
  const raw = fs.readFileSync(file, 'utf8');
  const clean = stripCommentsAndStrings(raw);
  for (const [hook, maxArgs] of Object.entries(HOOKS)) {
    const re = new RegExp(hook + '\\s*(?:<[^>()<>]*>)?\\s*\\(', 'g');
    let m;
    while ((m = re.exec(clean)) !== null) {
      const open = m.index + m[0].length - 1; // index of '('
      const r = countArgs(clean, open);
      if (!r) continue; // unparseable — not our fight
      if (r.args > maxArgs) {
        const line = raw.slice(0, m.index).split('\n').length;
        violations.push(
          `${path.relative(SRC, file)}:${line} — ${hook} called with ${r.args} args ` +
            `(max ${maxArgs}); arg 2+ is the web-only \`dependencies\` array ` +
            `— remove it, closure tracking already handles it on native`
        );
      }
    }
  }
  scanned.push(path.relative(SRC, file));
}

console.log(
  `reanimated-deps guard: scanned ${scanned.length} source files for ${Object.keys(HOOKS).length} hook signatures`
);
if (violations.length > 0) {
  console.log(`FAIL — ${violations.length} violation(s):`);
  for (const v of violations) console.log('  ' + v);
  process.exit(1);
}
console.log('CLEAN — every Reanimated hook call is deps-free');
