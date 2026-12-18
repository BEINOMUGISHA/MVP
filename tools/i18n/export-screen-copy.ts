import { readdir, readFile, writeFile } from 'node:fs/promises';
import { relative, resolve } from 'node:path';
import ts from 'typescript';
import { APP_LOCALE_REGISTRY } from '../../packages/shared/src/i18n.ts';

interface CopyRow {
  file: string;
  line: number;
  kind: string;
  sourceText: string;
}

const root = process.cwd();
const sourceRoots = ['apps/web/src', 'apps/mobile/app', 'apps/mobile/components'].map((path) =>
  resolve(root, path),
);
const rows: CopyRow[] = [];
const translatableAttributes = new Set([
  'accessibilityHint',
  'accessibilityLabel',
  'description',
  'emptyText',
  'helperText',
  'label',
  'placeholder',
  'subtitle',
  'title',
]);
const userMessageCalls = new Set(['alert', 'error', 'info', 'success', 'warning', 'showMessage']);

async function collectFiles(directory: string): Promise<string[]> {
  let entries;
  try {
    entries = await readdir(directory, { withFileTypes: true });
  } catch {
    return [];
  }

  const nested = await Promise.all(
    entries.map((entry) => {
      const path = resolve(directory, entry.name);
      return entry.isDirectory()
        ? collectFiles(path)
        : /\.(tsx|jsx)$/.test(entry.name)
          ? [path]
          : [];
    }),
  );
  return nested.flat();
}

function normalize(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

function isUsefulCopy(value: string): boolean {
  return value.length > 1 && /[\p{L}]{2}/u.test(value) && !/^https?:\/\//i.test(value);
}

function record(
  file: string,
  sourceFile: ts.SourceFile,
  node: ts.Node,
  kind: string,
  value: string,
) {
  const sourceText = normalize(value);
  if (!isUsefulCopy(sourceText)) return;
  rows.push({
    file: relative(root, file).replaceAll('\\', '/'),
    line: sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1,
    kind,
    sourceText,
  });
}

function visit(file: string, sourceFile: ts.SourceFile, node: ts.Node) {
  if (ts.isJsxText(node)) record(file, sourceFile, node, 'jsx-text', node.text);

  if (
    ts.isJsxAttribute(node) &&
    node.initializer &&
    translatableAttributes.has(node.name.getText(sourceFile))
  ) {
    if (ts.isStringLiteral(node.initializer)) {
      record(file, sourceFile, node.initializer, 'jsx-attribute', node.initializer.text);
    } else if (ts.isJsxExpression(node.initializer) && node.initializer.expression) {
      const expression = node.initializer.expression;
      if (ts.isStringLiteral(expression) || ts.isNoSubstitutionTemplateLiteral(expression)) {
        record(file, sourceFile, expression, 'jsx-attribute', expression.text);
      }
    }
  }

  if (ts.isCallExpression(node)) {
    const callee = node.expression;
    const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : '';
    if (userMessageCalls.has(name)) {
      for (const argument of node.arguments.slice(0, 2)) {
        if (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument)) {
          record(file, sourceFile, argument, 'user-message', argument.text);
        }
      }
    }
  }

  ts.forEachChild(node, (child) => visit(file, sourceFile, child));
}

for (const file of (await Promise.all(sourceRoots.map(collectFiles))).flat()) {
  const sourceText = await readFile(file, 'utf8');
  const sourceFile = ts.createSourceFile(
    file,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  visit(file, sourceFile, sourceFile);
}

rows.sort(
  (left, right) =>
    left.file.localeCompare(right.file) ||
    left.line - right.line ||
    left.sourceText.localeCompare(right.sourceText),
);

function csv(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}

const columns = [
  'file',
  'line',
  'kind',
  'sourceText',
  'reviewedTranslation',
  'reviewer',
  'decision',
];
const outputDirectory = resolve(root, 'docs/i18n/review');
for (const locale of APP_LOCALE_REGISTRY.filter(({ id }) => id !== 'en')) {
  const output = [
    columns.map(csv).join(','),
    ...rows.map((row) =>
      [...Object.values(row), '', '', ''].map((value) => csv(String(value))).join(','),
    ),
  ];
  const target = resolve(outputDirectory, `screen-copy-${locale.id}.csv`);
  await writeFile(target, `\uFEFF${output.join('\r\n')}\r\n`, 'utf8');
}
console.log(
  `Wrote ${rows.length} screen-copy entries for ${APP_LOCALE_REGISTRY.length - 1} locales to ${outputDirectory}`,
);
