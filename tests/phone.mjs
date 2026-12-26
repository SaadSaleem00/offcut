import { start, ok, test, sleep, NAME, BASE } from './browser.mjs';
import { readFileSync } from 'node:fs';
const F = '.taste-skill/qa/new/', slugs = [...readFileSync('src/tools.ts', 'utf8').matchAll(/slug: '([^']+)'/g)].map((m) => m[1]);
const phone = NAME === 'firefox' ? { viewport: { width: 390, height: 780 } } : { viewport: { width: 390, height: 780 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 };
const { page, context, open, give, has, text, saveWith, end } = await start(phone);
const shot = (n) => page.screenshot({ path: `.taste-skill/shots/phone-${NAME}-${n}.png` });
const cdp = NAME === 'chromium' ? await context.newCDPSession(page) : null;
async function swipe(x, y, x2, y2) {
  if (!cdp) { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x2, y2, { steps: 8 }); await page.mouse.up(); return; }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] });
  for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x + ((x2 - x) * i) / 8, y: y + ((y2 - y) * i) / 8 }] }); await sleep(16); }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
const middle = (sel) => page.locator(sel).first().evaluate((e) => e.scrollIntoView({ block: 'center' })).then(() => sleep(250));
const wide = (n) => page.evaluate(() => document.documentElement.scrollWidth - innerWidth).then((w) => ok(w <= 0, `${n} fits a phone screen${w > 0 ? `, too wide by ${w}` : ''}`));
await test('crop', async () => {
  for (const [slug, file] of [['crop-image', 'photo.jpg'], ['crop-pdf', 'long.pdf']]) {
    await open(slug); await give(F + file); await page.waitForSelector('.frame'); await sleep(500); await middle('.leaf'); const g = () => page.locator('.frame').getAttribute('style'), a = await g(), c = await page.locator('.corner.nw').boundingBox();
    await swipe(c.x + 10, c.y + 10, c.x + 80, c.y + 70); await sleep(200); const b = await g(); ok(a !== b, `${slug}: a finger moves the corner`); await wide(slug); await shot(slug);
  }
});
await test('draw', async () => {
  for (const [slug, file] of [['redact-pdf', 'long.pdf'], ['hide-in-photo', 'photo.jpg']]) {
    await open(slug); await give(F + file); await page.waitForSelector('.draw'); await sleep(600); await middle('.draw'); const b = await page.locator('.draw').boundingBox(), y0 = await page.evaluate(() => scrollY);
    await swipe(b.x + 60, b.y + 60, b.x + 220, b.y + 150); await has('1 box'); ok(Math.abs(await page.evaluate(() => scrollY) - y0) < 3, `${slug}: a finger draws a box and the page does not scroll away`); await shot(slug); await wide(slug);
    await saveWith(slug === 'redact-pdf' ? 'Save PDF' : 'Save photo'); await wide(`${slug} after saving`);
  }
});
await test('others', async () => {
  for (const [slug, file, w] of [['compress-pdf', 'photos.pdf', /% smaller/], ['watermark-pdf', 'long.pdf', /All 300/], ['number-pages', 'long.pdf', /of 300/], ['protect-pdf', 'one.pdf', /1 page/], ['pdf-to-text', 'words.pdf', /words\.pdf, \d/], ['convert-image', 'photo.jpg', /photo\.jpg/]]) { await open(slug); await give(F + file); await has(w, 60000); await sleep(500); await wide(slug); await page.screenshot({ path: `.taste-skill/shots/phone-${NAME}-${slug}.png`, fullPage: slug !== 'pdf-to-text' }); }
  for (const s of ['loan', 'unit-converter', 'days-between', 'bmi', 'compare-text']) { await open(s); await sleep(200); await shot(s); }
});
await test('all', async () => { for (const width of [320, 390, 768]) { await page.setViewportSize({ width, height: 780 }); for (const s of ['', ...slugs]) { await page.goto(`${BASE}/${s ? s + '/' : ''}`, { waitUntil: 'load' }); await sleep(70); const w = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth); if (w > 0) ok(false, `${s || 'home'} too wide at ${width} by ${w}`); } } ok(true, `${slugs.length + 1} pages opened at three widths`); });
await end();
