import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const run = (...args) => execFileSync('python', ['examples/extract.py', ...args],
  { encoding: 'utf8' }).replaceAll('\r\n', '\n').trimEnd();
const html = run('--format', 'html');
const baseline = JSON.parse(run());
const script = readFileSync('examples/extract.py', 'utf8').replaceAll('\r\n', '\n');
const data = { html, baseline, script };
const file = 'docs/traces.js';
const bundle = '// Generated with npm run build.\nwindow.LAB_DATA = ' + JSON.stringify(data, null, 2) + ';\n';
if (process.argv.includes('--check')) {
  if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== bundle) {
    throw new Error('Lab data is stale. Run npm run build and review the diff.');
  }
  console.log('Lab data matches the local example.');
} else writeFileSync(file, bundle);
