import { writeFileSync } from 'node:fs';
import { relative } from 'node:path';

export default async function* report(events) {
  const tests = [];
  let summary;
  for await (const event of events) {
    if (['test:pass', 'test:fail'].includes(event.type) && event.data.details?.type !== 'suite') {
      const data = event.data;
      tests.push({ file: data.file ? relative(process.cwd(), data.file).replaceAll('\\', '/') : 'unknown', name: data.name, status: data.skip ? 'skipped' : event.type === 'test:pass' ? 'passed' : 'failed', durationMs: data.details?.duration_ms, error: data.details?.error?.message });
    }
    if (event.type === 'test:summary' && event.data.file === undefined) summary = event.data;
  }
  const result = { generatedAt: new Date().toISOString(), tests, summary };
  writeFileSync('docs/audits/evidence/test-results.json', JSON.stringify(result, null, 2) + '\n');
  yield JSON.stringify({ tests: tests.length, passed: tests.filter((t) => t.status === 'passed').length, failed: tests.filter((t) => t.status === 'failed').length, skipped: tests.filter((t) => t.status === 'skipped').length }) + '\n';
  for (const test of tests.filter((t) => t.status === 'failed')) yield `${test.file}: ${test.name}: ${test.error}\n`;
}
