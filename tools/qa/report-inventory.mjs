import { readFileSync } from 'node:fs';
const i = JSON.parse(readFileSync('docs/QA/.inventory.json', 'utf8'));
const stat = i.webPages
  .map((p) => p.route)
  .filter((r) => !r.includes(':'))
  .sort();
const dyn = i.webPages
  .map((p) => p.route)
  .filter((r) => r.includes(':'))
  .sort();
console.log('STATIC(' + stat.length + '):');
console.log(JSON.stringify(stat));
console.log('DYNAMIC(' + dyn.length + '):');
console.log(JSON.stringify(dyn));
console.log('API(' + i.apiRoutes.length + '):');
console.log(JSON.stringify(i.apiRoutes.map((a) => a.route).sort()));
