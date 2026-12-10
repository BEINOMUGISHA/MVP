/**
 * One-off codemod: point every mobile screen at the shared `Text` component.
 *
 * React Native's `Text` carries no typeface, so the phone was drawing the
 * system face everywhere. The shared component carries Inter by default.
 *
 * The change is import-only: the component accepts the same props as the
 * React Native one, so no call site has to change.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = ['app', 'components', 'features'];
const SHARED = '@/components/ui/text';
const SKIP = new Set(['components/ui/text.tsx']);

function walk(dir, out = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    const info = statSync(full);
    if (info.isDirectory()) {
      walk(full, out);
    } else if (full.endsWith('.tsx')) {
      out.push(full);
    }
  }
  return out;
}

let changed = 0;
const changedFiles = [];

for (const root of ROOTS) {
  for (const file of walk(root)) {
    const rel = file.replace(/\\/g, '/');
    if (SKIP.has(rel)) continue;

    const before = readFileSync(file, 'utf8');
    let after = before;
    let touched = false;

    // Pull `Text` out of the React Native import.
    after = after.replace(/import\s*\{([^}]*)\}\s*from\s*'react-native';/g, (match, names) => {
      const list = names
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean);
      if (!list.includes('Text')) return match;
      touched = true;
      const kept = list.filter((n) => n !== 'Text');
      if (kept.length === 0) return '';
      const oneLine = `import { ${kept.join(', ')} } from 'react-native';`;
      if (oneLine.length <= 100) return oneLine;
      return `import {\n  ${kept.join(',\n  ')},\n} from 'react-native';`;
    });

    if (!touched) continue;

    // Make sure the shared component is imported, merging if it already is.
    const existing = after.match(/import\s*\{([^}]*)\}\s*from\s*'@\/components\/ui\/text';/);
    if (existing) {
      const list = existing[1]
        .split(',')
        .map((n) => n.trim())
        .filter(Boolean);
      if (!list.includes('Text')) list.unshift('Text');
      after = after.replace(
        existing[0],
        `import { ${list.join(', ')} } from '${SHARED}';`,
      );
    } else {
      // Put it after the React Native import, which is where it reads best.
      after = after.replace(
        /^(import\s*\{[^}]*\}\s*from\s*'react-native';)/m,
        `$1\nimport { Text } from '${SHARED}';`,
      );
    }

    if (after !== before) {
      writeFileSync(file, after);
      changed += 1;
      changedFiles.push(rel);
    }
  }
}

console.log('changed files:', changed);
console.log(changedFiles.join('\n'));
