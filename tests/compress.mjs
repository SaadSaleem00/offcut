import { start, ok, BASE, picture, downloaded, clickText, sleep, textHas, dir } from './kit.mjs';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
const { page, end } = await start();
await page.goto(`${BASE}/compress-image/`, { waitUntil: 'networkidle0' });
const small = await picture(page, 'phone.jpg', 2000, 1500, 'image/jpeg');
const big = await picture(page, 'camera.jpg', 4000, 3000, 'image/jpeg');
const png = await picture(page, 'shot.png', 1200, 800, 'image/png');
await sleep(2500);
await page.setOfflineMode(true); // everything after this line runs with no internet
const settled = () => page.waitForFunction(() => document.querySelector('.cuts li') && !document.querySelector('[aria-busy=true]'), { timeout: 60000 });
const lines = () => page.$$eval('.cuts .line', (l) => l.map((x) => x.innerText.replace(/\s+/g, ' ')));
const input = () => page.$('input[type=file]');
const time = async (files, label) => { const t = Date.now(); await (await input()).uploadFile(...files); await settled(); console.log(`TIME  ${label}: ${Date.now() - t} ms`); };
await time([small], '3 MP JPG');
await page.screenshot({ path: '.taste-skill/shots/compress1.png' }).catch(() => {});
await time([big], '12 MP JPG');
await time([png], '1 MP PNG');
const same = await lines(); console.log(same);
ok(same.length === 3 && same.slice(0, 2).every((l) => /% smaller/.test(l)), 'JPGs shrink while offline');
for (const f of ['webp', 'jpeg', 'png']) {
  const t = Date.now(); await page.select('select', f); await sleep(250); await settled();
  console.log(f, Date.now() - t - 250, 'ms', await lines());
}
await page.select('select', 'webp'); await sleep(250); await settled();
await clickText(page, 'Save all');
const zip = await downloaded('offcut-images.zip');
ok(zip.readUInt32LE(0) === 0x04034b50 && ['phone-small.webp', 'camera-small.webp', 'shot-small.webp'].every((n) => zip.includes(n)), 'zip holds all three images');
await page.evaluate(() => document.querySelector('.cuts .acts button').click());
const webp = await downloaded('phone-small.webp');
ok(webp.toString('latin1', 8, 12) === 'WEBP', 'single save is a real WebP');
const bad = join(dir, 'broken.jpg'); writeFileSync(bad, 'not an image');
await (await input()).uploadFile(bad); await settled();
ok((await lines()).at(-1).includes('could not open'), 'broken image explains itself');
await page.setOfflineMode(false);
await end();
