import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { start, ok, test as run, sleep, NAME, dir } from './browser.mjs';

const only = process.argv.slice(2), test = (what, go) => (!only.length || only.includes(what) ? run(what, go) : null);
const F = '.taste-skill/qa/new/', Q = '.taste-skill/qa/files/';
const look = (path, ...spots) => JSON.parse(execFileSync('python', ['-c', `import sys,json
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
i=Image.open(sys.argv[1]); ex=dict(i.getexif()); m=i.mode; j=i.convert('RGBA')
print(json.dumps({'type':i.format,'size':i.size,'exif':len(ex),'mode':m,'px':[j.getpixel((min(j.width-1,int(float(a.split(',')[0])*j.width)),min(j.height-1,int(float(a.split(',')[1])*j.height)))) for a in sys.argv[2:]]}))`, path, ...spots], { encoding: 'utf8' }));
const { page, open, give, type, text, has, saveWith, end } = await start();
const shot = (n) => page.screenshot({ path: `.taste-skill/shots/${NAME}-${n}.png` });
const button = (n) => page.getByRole('button', { name: n, exact: true });
const red = ([r, g, b]) => r > 180 && g < 90 && b < 90, blue = ([r, g, b]) => b > 180 && r < 90 && g < 90;

await test('crop', async () => {
  await open('crop-image'); await give(F + 'photo.jpg'); await has('1080 × 720 pixels'); await shot('crop-image');
  let r = await saveWith('Save photo', 'a'), v = look(r.path); ok(v.size.join() === '1080,720' && v.type === 'JPEG', 'free crop has the promised size');
  for (const [n, a, b] of [['Square', 1, 1], ['4:5', 4, 5], ['16:9', 16, 9], ['Passport', 35, 45]]) { await button(n).click(); await sleep(150); r = await saveWith('Save photo', n.replace(':', 'x')); v = look(r.path); ok(Math.abs(v.size[0] / v.size[1] - a / b) < 0.01, `${n} shape: ${v.size}`); }
  await open('crop-image'); await give(F + 'photo.jpg'); await has('pixels'); const frame = page.locator('.frame');
  await button('Turn right').click(); await has('720 × 1080'); await frame.focus(); for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowUp'); for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowRight');
  r = await saveWith('Save photo', 'turn'); v = look(r.path, '0.95,0.05', '0.05,0.95'); ok(red(v.px[0]) && !red(v.px[1]), `turned right: red corner moves to the top right ${v.px}`);
  await button('Flip').click(); await sleep(200); for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft'); await frame.focus(); for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowLeft'); r = await saveWith('Save photo', 'flip'); v = look(r.path, '0.05,0.05'); ok(red(v.px[0]), 'flipped: red corner is top left');
  const seen = await page.evaluate(() => { const c = document.querySelector('.leaf canvas'), p = c.getContext('2d').getImageData(10, 10, 1, 1).data; return [...p]; }); ok(red(seen), 'the preview shows the same thing as the saved photo');
  await button('Turn right').click(); await sleep(150); const p2 = await page.evaluate(() => { const c = document.querySelector('.leaf canvas'); return [...c.getContext('2d').getImageData(c.width - 10, 10, 1, 1).data]; }); ok(red(p2), 'turning right after a flip still turns right');
  await open('crop-image'); await give(F + 'photo.jpg'); await has('pixels'); await button('Square').click(); await sleep(150); const box = await page.locator('.leaf').boundingBox(), c = await page.locator('.corner.se').boundingBox();
  await page.mouse.move(c.x + 40, c.y + 40); await page.mouse.down(); await page.mouse.move(2, 2, { steps: 5 }); await page.mouse.up(); let t = await text(); const m = /(\d+) × (\d+) pixels/.exec(t); ok(m[1] > 5 && Math.abs(m[1] - m[2]) < 3, `dragged far past the edge: stays a square and never vanishes (${m[0]})`);
  await give(F + 'turned.jpg'); await sleep(1500); t = await text(); ok(/720 × 720 pixels/.test(t), `phone photo that is stored sideways opens upright, ${/\d+ × \d+/.exec(t)}`);
  for (const [f, w] of [['clear.png', 'PNG'], ['dot.png', 'PNG'], ['strip.jpg', 'JPEG']]) { await open('crop-image'); await give(F + f); await has('pixels'); r = await saveWith('Save photo', f); v = look(r.path, '0,0'); ok(v.type === w && (f !== 'clear.png' || v.px[0][3] === 0), `${f} keeps its type, ${v.size}${f === 'clear.png' ? ', and stays see-through' : ''}`); }
  await open('crop-image'); await give(Q + 'iphone.heic'); await has(/pixels|HEIC/); console.log('HEIC:', (await text()).slice(0, 230));
  for (const f of ['fake.pdf', 'one.pdf']) { await give(F + f); await has('Choose an image'); } await open('crop-image'); await give(Q + 'empty.jpg'); await has('could not open'); ok(true, 'wrong and empty files explained');
});
await test('big', async () => {
  for (const [slug, word] of [['crop-image', /pixels/], ['hide-in-photo', /Drag on the photo/]]) {
    await open(slug); const t = Date.now(); await give(F + 'big108.jpg'); await has(word, 60000); const o = Date.now() - t; if (slug === 'hide-in-photo') await button('Add a box').click();
    const s = Date.now(), r = await saveWith('Save photo', slug), v = look(r.path); console.log(slug, 'open', o, 'save', Date.now() - s, v.size); ok(v.size[0] * v.size[1] > 3.8e7, `108-megapixel photo works in ${slug}`);
  }
});
await test('hide', async () => {
  for (const [mode, name] of [['Blocks', 'blocks'], ['Solid black', 'black']]) {
    await open('hide-in-photo'); await give(F + 'photo.jpg'); await has('Drag on the photo'); await page.getByLabel(mode).check(); const b = await page.locator('.draw').boundingBox(), at = (x, y) => [b.x + x * b.width, b.y + y * b.height];
    await page.mouse.move(...at(0.02, 0.02)); await page.mouse.down(); await page.mouse.move(...at(0.35, 0.35), { steps: 5 }); await page.mouse.up(); await has('1 box'); await sleep(200); await shot('hide-' + name);
    const r = await saveWith('Save photo', name), v = look(r.path, '0.1,0.1', '0.95,0.95', '0.005,0.005'); ok(v.size.join() === '1200,800' && blue(v.px[1]) && (mode === 'Blocks' ? true : v.px[0].slice(0, 3).every((n) => n < 12)) && red(v.px[2]) && v.exif === 0, `${mode}: covered inside, untouched outside`);
    if (mode === 'Blocks') { const n = JSON.parse(execFileSync('python', ['-c', `import sys,json
from PIL import Image
i=Image.open(sys.argv[1]).convert('RGB').crop((60,60,380,250)).quantize(256).convert('RGB'); q={tuple(c//24 for c in p) for p in i.getdata()}; print(json.dumps(len(q)))`, r.path], { encoding: 'utf8' })); ok(n < 45, `blocks leave only a handful of colours (${n})`); }
  }
  await page.locator('.frame').focus(); await page.keyboard.press('Delete'); await sleep(150); ok(/Drag on the photo/.test(await text()), 'Delete key removes the chosen box');
  for (let i = 0; i < 60; i++) await button('Add a box').click(); await has('60 boxes'); await saveWith('Save photo', 'many'); ok(true, '60 boxes at once');
});
await test('convert', async () => {
  await open('convert-image'); await give([F + 'photo.jpg', F + 'clear.png', F + 'dot.png', Q + 'photo.avif', Q + 'photo.bmp', Q + 'photo.tiff', Q + 'iphone.heic', Q + 'cmyk.jpg', Q + 'empty.jpg', Q + 'move.gif']); await page.waitForFunction(() => document.querySelectorAll('.cuts li').length === 10 && !document.querySelector('.cuts [aria-busy=true]'), null, { timeout: 60000 }); await shot('convert');
  const rows = await page.locator('.cuts .line').allInnerTexts(); console.log(rows.map((r) => r.replace(/\s+/g, ' ')).join(' | '));
  for (const [t, e] of [['jpeg', 'jpg'], ['png', 'png'], ['webp', 'webp']]) { await page.locator('.bar select').selectOption(t); await sleep(500); await page.waitForFunction(() => !document.querySelector('.cuts [aria-busy=true]'), null, { timeout: 60000 }); const [d] = await Promise.all([page.waitForEvent('download'), page.locator('.cuts li').nth(1).getByRole('button', { name: /^Save/ }).click()]); const p = join(dir, e + d.suggestedFilename()); await d.saveAs(p); const v = look(p, '0,0'); ok(d.suggestedFilename() === `clear.${e}` && v.type === t.toUpperCase() && v.size.join() === '400,300' && (t === 'jpeg' ? v.px[0].join() === '255,255,255,255' : v.px[0][3] === 0), `PNG to ${t}, ${t === 'jpeg' ? 'see-through parts turn white' : 'stays see-through'}`); }
  const [z] = await Promise.all([page.waitForEvent('download'), button('Save all').click()]); ok(z.suggestedFilename().endsWith('.zip'), 'all saved in one zip');
});
await test('sums', async () => {
  const field = (n) => page.getByLabel(n, { exact: true });
  await open('unit-converter'); const conv = async (k, n, a, b, want) => { await button(k).click(); await page.locator('select').nth(0).selectOption(a); await page.locator('select').nth(1).selectOption(b); await type(field('Number'), n); await sleep(60); const got = await page.locator('.tool [role=status]').innerText(); ok(got.split('\n')[0] === want, `${n} ${a} = ${want} ${b}${got.split('\n')[0] === want ? '' : ` GOT ${got}`}`); };
  await conv('Length', '1', 'feet', 'metres', '0.3048'); await conv('Length', '5', 'miles', 'kilometres', '8.0467'); await conv('Weight', '70', 'kilograms', 'pounds', '154.3236'); await conv('Weight', '1', 'tola', 'grams', '11.6638'); await conv('Temperature', '-40', 'Celsius', 'Fahrenheit', '-40'); await conv('Temperature', '98.6', 'Fahrenheit', 'Celsius', '37'); await conv('Temperature', '-300', 'Celsius', 'Kelvin', 'Nothing is colder than absolute zero.'); await conv('Temperature', '0', 'Kelvin', 'Celsius', '-273.15');
  await conv('Area', '5', 'marla (272.25 sq ft)', 'square feet', '1,361.25'); await conv('Area', '1', 'kanal (20 marla of 272.25)', 'marla (272.25 sq ft)', '20'); await conv('Area', '1', 'acres', 'kanal (20 marla of 272.25)', '8'); await conv('Volume', '1', 'UK gallons', 'litres', '4.5461'); await conv('Speed', '100', 'kilometres an hour', 'miles an hour', '62.1371'); await conv('File size', '1', 'GiB (1,024 MiB)', 'MB', '1,073.7418');
  await conv('Length', '0', 'feet', 'metres', '0'); await conv('Length', '1,000', 'metres', 'kilometres', '1'); await conv('Length', 'abc', 'feet', 'metres', 'Use digits only, like 12.5.'); await conv('Length', '1e300', 'kilometres', 'millimetres', '1.0000e+306'); await conv('Length', '0.0000001', 'millimetres', 'kilometres', '1.0000e-13'); await shot('units');
  await open('loan'); const loan = async (p, r, t, want) => { await type(field('Amount you borrow'), p); await type(field('Interest a year, %'), r); await type(page.locator('.text.big').nth(2), t); await sleep(80); const got = (await page.locator('.tool [role=status]').innerText()).replace(/\s+/g, ' '); ok(got.includes(want), `loan ${p} at ${r}% for ${t}: ${want}${got.includes(want) ? '' : ` GOT ${got}`}`); };
  await loan('100000', '10', '1', '8,792 a month'); await loan('200000', '6.5', '30', '1,264 a month'); await loan('12000', '0', '1', '1,000 a month'); await loan('0', '10', '1', 'Fill in an amount'); await loan('1000', '5', '101', 'Fill in an amount'); await loan('1000', 'x', '1', 'Fill in an amount'); await loan('999999999999', '1200', '100', 'a month'); await loan('5000000', '22', '20', 'a month'); await page.locator('summary').click(); await sleep(150); const rows = await page.locator('tbody tr').allInnerTexts(); ok(rows.length === 20 && /\t0$/.test(rows.at(-1)), 'year table ends with nothing owed'); await shot('loan');
  await open('bmi'); await type(field('Height in cm'), '175'); await type(field('Weight in kg'), '70'); await has('BMI 22.9'); ok((await text()).includes('57 kg to 76 kg'), 'BMI in metric'); await shot('bmi'); await page.getByLabel('Feet and pounds').check(); await type(field('Feet'), '5'); await type(field('Inches'), '9'); await type(field('Weight in pounds'), '154'); await has('BMI 22.7'); await type(field('Weight in pounds'), '99999'); await has('Check those numbers'); ok(true, 'BMI in feet and pounds, silly numbers explained');
  await open('days-between'); const days = async (a, b, ...want) => { await field('From').fill(a); await field('To').fill(b); for (const [n, v] of [['From', a], ['To', b]]) await field(n).evaluate((e, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }, v); await sleep(80); const got = (await page.locator('.tool [role=status]').first().innerText()).replace(/\s+/g, ' '); ok(want.every((w) => got.includes(w)), `${a} to ${b}: ${want.join(', ')}${want.every((w) => got.includes(w)) ? '' : ` GOT ${got}`}`); };
  await days('2026-01-01', '2026-12-31', '364 days', '11 months, 30 days', '52 weeks', '260 days from Monday'); await days('2024-02-28', '2024-03-01', '2 days', '2 days from Monday to Friday'); await days('2026-12-26', '2026-12-28', '2 days', '0 days from Monday'); await days('2026-12-28', '2026-12-26', '2 days'); await days('2026-03-05', '2026-03-05', '0 days'); await days('1900-01-01', '2100-01-01', '73,049 days', '200 years');
  await days('2026-01-01', '2026-12-31', '364'); await page.getByLabel('Count the last day too').check(); await has('365 days'); await type(page.locator('.field input'), '-1'); await has('Wednesday, December 31, 2025'); await type(page.locator('.field input'), '99999999'); await has('Pick a date and type'); ok(true, 'last day counted, dates added and taken away'); await shot('days');
});
await test('compare', async () => {
  await open('compare-text'); const put = async (a, b) => { for (const [s, v] of [['#old', a], ['#new', b]]) await page.locator(s).evaluate((e, v) => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(e, v); e.dispatchEvent(new Event('input', { bubbles: true })); }, v); };
  await put('The cat sat on the mat.\nLine two.', 'The dog sat on the mat.\nLine two!'); await page.waitForSelector('.changes'); let d = await page.locator('del').allInnerTexts(), i = await page.locator('ins').allInnerTexts(); ok(d.join() === 'cat,.' && i.join() === 'dog,!', `changed words found: ${d} -> ${i}`); await shot('compare');
  await put('same\r\ntext', 'same\ntext'); await has('exactly the same'); await put('یہ پرانا جملہ ہے', 'یہ نیا جملہ ہے'); await sleep(500); d = await page.locator('del').allInnerTexts(); ok(d.join() === 'پرانا', `Urdu words compared whole: ${d}`);
  await put('<b>x</b><script>alert(1)</script>', '<b>y</b>'); await sleep(400); ok(await page.locator('.changes b').count() === 0, 'pasted code is shown as text, never run');
  const long = (n, s) => Array.from({ length: n }, (_, k) => `line ${k * s} some words ${(k * 7919 * s) % 1000}`).join('\n'); let t = Date.now(); await put(long(9000, 1), long(9000, 3)); await has(/Added in/, 20000); await sleep(300); await page.locator('.changes').waitFor(); console.log('9,000 different lines', Date.now() - t); t = Date.now(); await put(long(60000, 1), long(60000, 1) + '\nnew'); await has('whole lines are compared', 30000); console.log('60,000 lines', Date.now() - t); ok(true, 'very long texts finish');
  await put('', 'x'); await has('Paste both versions'); ok(true, 'empty side explained');
});
await end();
