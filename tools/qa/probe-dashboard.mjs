const BASE = 'http://localhost:3000';
for (const route of [
  '/dashboard',
  '/dashboard/financials',
  '/dashboard/properties',
  '/admin',
  '/wallet',
  '/saved',
]) {
  const r = await fetch(BASE + route);
  const t = await r.text();
  const text = t
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  console.log(
    route + ' -> ' + r.status + ' len=' + t.length + ' text=' + JSON.stringify(text.slice(0, 160)),
  );
}
