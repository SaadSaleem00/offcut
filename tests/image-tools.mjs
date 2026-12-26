import { start, ok, BASE, picture, downloaded, clickText, sleep, textHas } from './kit.mjs';
const { page, end } = await start(); const input = () => page.$('input[type=file]');
await page.goto(BASE); const photo = await picture(page, 'me.jpg', 3000, 4000, 'image/jpeg'), shot = await picture(page, 'shot.png', 1200, 800, 'image/png');
const open = async (slug) => { await page.setOfflineMode(false); await page.goto(`${BASE}/${slug}/`, { waitUntil: 'networkidle0' }); await sleep(2500); await page.setOfflineMode(true); };
const ready = () => page.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent === 'Save photo'); return b && !b.disabled; }, { timeout: 25000 });
const set = async (label, v) => { await page.evaluate((l, v) => { const e = [...document.querySelectorAll('label')].find((x) => x.textContent.startsWith(l)).querySelector('input'); Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }, label, v); await sleep(350); };
const dims = (buf) => page.evaluate(async (b) => { const r = Uint8Array.from(atob(b), (c) => c.charCodeAt(0)); const i = await createImageBitmap(new Blob([r])); return `${i.width}x${i.height}`; }, buf.toString('base64'));
await open('image-to-kb'); let t = Date.now(); await (await input()).uploadFile(photo); await ready(); console.log(`TIME  12 MP photo to 50 KB: ${Date.now() - t} ms`);
for (const kb of ['20', '50', '200']) { await set('Biggest', kb); await ready(); await clickText(page, 'Save photo'); const f = await downloaded(`me-${kb}kb.jpg`); ok(f.length <= kb * 1000 && f.length > kb * 550, `photo to ${kb} KB gives ${f.length} bytes, ${await dims(f)}`); }
await set('Biggest', '30'); await set('Width', '200'); await set('Height', '200'); await ready(); await clickText(page, 'Save photo'); const sq = await downloaded('me-30kb.jpg'); ok(sq.length <= 30000 && await dims(sq) === '200x200', `exact 200x200 under 30 KB (${sq.length} bytes)`);
await page.screenshot({ path: '.taste-skill/shots/kb.png' });
await set('Biggest', '1'); await set('Width', '3000'); await set('Height', '3000'); await textHas(page, 'cannot fit in that limit'); ok(true, 'impossible limit explained');
await set('Biggest', 'abc'); await textHas(page, 'Use whole numbers'); ok(true, 'bad number explained');
await open('resize-image'); await (await input()).uploadFile(shot); await ready(); await set('Width', '600'); await ready(); ok(await page.evaluate(() => [...document.querySelectorAll('label')].find((x) => x.textContent.startsWith('Height')).querySelector('input').value) === '400', 'resize keeps the shape');
await clickText(page, 'Save photo'); ok(await dims(await downloaded('shot-600x400.png')) === '600x400', 'resized PNG is right');
await page.select('.stack select', 'jpeg'); await sleep(350); await ready(); await clickText(page, 'Save photo'); ok((await downloaded('shot-600x400.jpg')).readUInt16BE(0) === 0xffd8, 'PNG converts to JPG');
await page.screenshot({ path: '.taste-skill/shots/resize.png' });
await page.setOfflineMode(false); await end();
