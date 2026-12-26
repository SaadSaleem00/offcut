import { start, ok, BASE, pdf, downloaded, clickText, sleep, textHas, dir } from './kit.mjs';
import { join } from 'node:path';
const { page, end } = await start();
const cases = [
  ['plain', { label: 'Plain' }], ['turned', { label: 'Turned', rotate: 90 }], ['flipped', { label: 'Flip', rotate: 180 }],
  ['side', { label: 'Side', rotate: 270 }], ['cropped', { label: 'Crop', crop: [50, 100, 400, 600] }],
];
const url = `${BASE}/sign-pdf/`;
const drawn = () => page.waitForFunction(() => { const c = document.querySelector('.leaf canvas'); return c && c.width > 300; });
// Bounds of blue ink on page 1, as fractions of the page
const ink = () => page.$eval('.leaf canvas', (c) => {
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let l = 1e9, r = -1, t = 1e9, b = -1;
  for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) { const i = (y * c.width + x) * 4; if (Math.abs(d[i] - 26) + Math.abs(d[i + 1] - 63) + Math.abs(d[i + 2] - 196) < 90) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } }
  return [l / c.width, t / c.height, r / c.width, b / c.height];
});
for (const [name, spec] of cases) {
  const file = await pdf(`${name}.pdf`, [{ ...spec, label: ' ' }]);
  await page.goto(url, { waitUntil: 'networkidle0' }); await sleep(800);
  await (await page.$('input[type=file]')).uploadFile(file); await drawn();
  const p = await (await page.$('.pad canvas')).boundingBox();
  await page.mouse.move(p.x + 40, p.y + 100); await page.mouse.down();
  for (let i = 0; i <= 40; i++) await page.mouse.move(p.x + 40 + i * 5, p.y + 80 + Math.sin(i / 3) * 40);
  await page.mouse.up();
  await clickText(page, 'Place on page'); await page.waitForSelector('.mark');
  const m = await (await page.$('.mark')).boundingBox();
  await page.mouse.move(m.x + m.width / 2, m.y + m.height / 2); await page.mouse.down();
  await page.mouse.move(m.x + m.width / 2 + 120, m.y + m.height / 2 - 60, { steps: 6 }); await page.mouse.up();
  const g = await (await page.$('.grip')).boundingBox();
  await page.mouse.move(g.x + 14, g.y + 14); await page.mouse.down(); await page.mouse.move(g.x + 54, g.y + 24, { steps: 4 }); await page.mouse.up();
  await page.keyboard.press('ArrowLeft');
  const want = await page.$eval('.mark', (x) => { const s = x.style; const l = parseFloat(s.left), t = parseFloat(s.top); return [l, t, l + parseFloat(s.width), t + parseFloat(s.height)].map((v) => v / 100); });
  if (name === 'plain') await page.screenshot({ path: '.taste-skill/shots/sign.png' });
  const t = Date.now(); await clickText(page, 'Save signed PDF'); await downloaded(`${name}-signed.pdf`);
  const ms = Date.now() - t;
  await page.goto(url, { waitUntil: 'networkidle0' }); await sleep(500);
  await (await page.$('input[type=file]')).uploadFile(join(dir, `${name}-signed.pdf`)); await drawn(); await sleep(700);
  const got = await ink();
  const off = Math.max(...want.map((v, i) => Math.abs(v - got[i])));
  if (off >= 0.012) { console.log({ want, got }); await page.screenshot({ path: `.taste-skill/shots/bad-${name}.png` }); }
  ok(off < 0.012, `${name}: saved signature sits where it was placed (off by ${(off * 100).toFixed(2)}% of the page, ${ms} ms)`);
}
await page.click('input[name=way]:not(:checked)'); await page.type('.typed', 'Test Name');
await clickText(page, 'Place on page'); ok(!!(await page.waitForSelector('.mark')), 'typed signature works');
await end();
