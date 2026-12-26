import { execFileSync } from 'node:child_process';
import { copyFileSync, statSync } from 'node:fs';
import { start, ok, test as run, sleep, NAME } from './browser.mjs';

const only = process.argv.slice(2), test = (what, go) => (!only.length || only.includes(what.split(' ')[0]) ? run(what, go) : null);

const F = '.taste-skill/qa/new/', py = (...a) => JSON.parse(execFileSync('python', ['.taste-skill/qa/verify.py', ...a], { encoding: 'utf8', env: { ...process.env, PYTHONIOENCODING: 'utf8' }, maxBuffer: 5e7 }));
const { page, open, give, type, text, has, saveWith, end } = await start();
const shot = (n) => page.screenshot({ path: `.taste-skill/shots/${NAME}-${n}.png` });
const keep = (r, n) => copyFileSync(r.path, `.taste-skill/qa/out-${NAME}-${n}`);
const label = (t) => page.getByLabel(t, { exact: true });

await test('compress', async () => {
  await open('compress-pdf'); let last = Infinity; const before = statSync(F + 'photos.pdf').size;
  await give(F + 'photos.pdf');
  for (const level of ['Light', 'Normal', 'Strong']) {
    await page.locator('.choices label', { hasText: level }).click(); await sleep(400); await has(/% smaller/, 90000);
    const r = await saveWith('Save PDF', level), v = py('same', F + 'photos.pdf', r.path); keep(r, `shrink-${level}.pdf`);
    console.log(level, before, '->', r.bytes.length, JSON.stringify(v.diff));
    ok(r.bytes.length < last && v.pages[0] === v.pages[1] && v.text.every(Boolean), `compress ${level}: smaller each step, words untouched`); last = r.bytes.length;
    ok(Math.max(...v.diff) < 9, `compress ${level}: every page still looks right`);
  }
  await shot('compress');
  await give(F + 'one.pdf'); await has(/Already small|% smaller/); console.log((await text()).slice(-160));
  for (const [f, w] of [['lock-aes-256.pdf', /Use Unlock a PDF/], ['fake.pdf', /could not be read/], ['empty.pdf', /could not be read/], ['cut.pdf', /could not be read|smaller|Already small/]]) { await open('compress-pdf'); await give(F + f); await has(w); ok(true, `compress ${f} explained`); }
  await give(F + 'huge.pdf'); await has(/Already small|% smaller/, 60000); ok(true, 'compress 1,500 pages');
});

await test('lock and unlock', async () => {
  for (const pw of ['simple', 'Pässwörd پاس 12!', 'x'.repeat(100)]) {
    await open('protect-pdf'); await give(F + 'long.pdf'); await type(label('Password'), pw);
    const r = await saveWith('Lock and save', 'l' + pw.length), v = py('info', r.path, pw); ok(v.locked && v.pw && v.pages === 300, `lock with "${pw.slice(0, 18)}": another program needs it, and it works (${v.how})`);
    ok(!py('info', r.path, 'wrong').pw, 'a wrong password is refused');
    await open('unlock-pdf'); await give(r.path); await type(label('Password'), 'nope'); await page.getByRole('button', { name: 'Unlock and save' }).click(); await has('That password did not work');
    await type(label('Password'), pw); const u = await saveWith('Unlock and save'); const w = py('same', F + 'long.pdf', u.path); ok(!py('info', u.path).locked && w.pages[1] === 300 && w.text.every(Boolean), 'unlocks again with nothing lost');
  }
  await shot('unlock');
  for (const k of ['rc4-40', 'rc4-128', 'aes-128', 'aes-256', 'odd']) { await open('unlock-pdf'); await give(`${F}lock-${k}.pdf`); await type(label('Password'), k === 'odd' ? 'پاس-ü1' : 'Open-Sesame9'); const u = await saveWith('Unlock and save'), v = py('info', u.path); ok(!v.locked && v.text[1]?.includes('Secret 2'), `unlock ${k}`); }
  await open('unlock-pdf'); await give(`${F}lock-rc4-128.pdf`); await type(label('Password'), 'boss'); const o = await saveWith('Unlock and save'); ok(py('info', o.path).text[0].includes('Secret 1'), 'owner password opens it too');
  await open('unlock-pdf'); await give(F + 'lock-owner.pdf'); await has('blocks editing'); const u = await saveWith('Save unlocked PDF'); ok(py('info', u.path).text[0].includes('Secret 1'), 'edit-blocked file freed');
  for (const [f, w] of [['one.pdf', /not locked/], ['fake.pdf', /could not be read/], ['empty.pdf', /could not be read/]]) { await open('unlock-pdf'); await give(F + f); await has(w); ok(true, `unlock ${f} explained`); }
  await open('protect-pdf'); await give(F + 'lock-aes-128.pdf'); await has(/Use Unlock a PDF/); ok(true, 'locking a locked file is explained');
});

await test('watermark', async () => {
  await open('watermark-pdf'); await give(F + 'turned.pdf'); await has(/All 9 pages/); await sleep(500); await shot('watermark');
  let r = await saveWith('Save PDF', 'a'); keep(r, 'mark.pdf'); let ink = py('ink', r.path, F + 'turned.pdf'); console.log(JSON.stringify(ink));
  ok(ink.length === 9 && ink.every((b) => b && Math.abs((b[0] + b[2]) / 2 - 0.5) < 0.04 && Math.abs((b[1] + b[3]) / 2 - 0.5) < 0.04), 'watermark sits in the middle of every page, turned and cropped ones too');
  await type(label('Words'), 'سعد Confidential 机密 ✅'); await label('Repeat over the page').check(); await sleep(400); await shot('watermark-tile'); await sleep(600); r = await saveWith('Save PDF', 'b'); keep(r, 'tile.pdf'); ink = py('ink', r.path, F + 'turned.pdf'); ok(ink.every((b) => b && b[2] - b[0] > 0.8 && b[3] - b[1] > 0.6), `repeated watermark covers every page ${JSON.stringify(ink)}`);
  await type(label('Words'), '   '); await sleep(200); ok(await page.getByRole('button', { name: 'Save PDF' }).isDisabled(), 'empty watermark cannot be saved');
  await type(label('Words'), 'W'.repeat(60)); await give(F + 'huge.pdf'); await has(/All 1500 pages/, 60000); const t = Date.now(); r = await saveWith('Save PDF', 'c'); console.log('1500 pages', Date.now() - t, 'ms', r.bytes.length); ok(py('info', r.path).pages === 1500, '1,500 pages watermarked');
});

await test('numbers', async () => {
  await open('number-pages'); await give(F + 'turned.pdf'); await page.waitForSelector('.folio'); await sleep(500); await shot('numbers');
  for (const [place, x, y] of [['top left', 0, 0], ['top right', 1, 0], ['bottom middle', 0.5, 1], ['bottom right', 1, 1]]) {
    await page.locator(`label[title="${place}"]`).click(); const r = await saveWith('Save PDF', place), ink = py('ink', r.path, F + 'turned.pdf');
    if (place === 'bottom right') keep(r, 'numbers.pdf');
    const good = ink.every((b) => b && (x === 0 ? b[0] < 0.12 : x === 1 ? b[2] > 0.88 : Math.abs((b[0] + b[2]) / 2 - 0.5) < 0.03) && (y ? b[3] > 0.8 : b[1] < 0.2)); ok(good, `numbers ${place} on every page${good ? '' : ' ' + JSON.stringify(ink)}`);
  }
  await give(F + 'long.pdf'); await has(/of 300/, 60000); await type(label('First number'), '5'); await label('Skip the cover page').check(); await page.getByLabel(/Write/).check(); let r = await saveWith('Save PDF', 'long'), v = py('info', r.path); ok(!/Page 5 of/.test(v.text[0]) && v.text[1].includes('Page 5 of 303') && v.text[299].includes('Page 303 of 303'), 'cover skipped, starts at 5, ends right');
  await type(label('First number'), 'abc'); await has('Use a whole number'); await type(label('First number'), '1'); await give(F + 'one.pdf'); await has('nothing to number'); ok(true, 'bad numbers explained');
});

await test('crop', async () => {
  await open('crop-pdf'); await give(F + 'turned.pdf'); await page.waitForSelector('.frame'); await sleep(500); await shot('crop');
  let r = await saveWith('Save PDF', 'a'); const a = py('info', F + 'turned.pdf').sizes, b = py('info', r.path).sizes; ok(b.every((s, i) => Math.abs(s[0] - a[i][0] * 0.84) < 2 && Math.abs(s[1] - a[i][1] * 0.84) < 2), 'every page keeps the framed part, turned ones too');
  await label('Page by page').check(); await page.getByRole('button', { name: 'Next page' }).click(); await sleep(800); await page.locator('.corner.nw').scrollIntoViewIfNeeded(); const box = await page.locator('.leaf').boundingBox(), c = await page.locator('.corner.nw').boundingBox();
  await page.mouse.move(c.x + 1, c.y + 1); await page.mouse.down(); await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 }); await page.mouse.up(); await shot('crop-one');
  r = await saveWith('Save PDF', 'b'); keep(r, 'crop.pdf'); const s = py('info', r.path).sizes; console.log(JSON.stringify([s, a, await page.locator('.frame').getAttribute('style')])); ok(Math.abs(s[1][0] - a[1][0] / 2) < 4 && Math.abs(s[1][1] - a[1][1] / 2) < 4 && s[2][0] === a[2][0], 'page 2 cropped alone by dragging a corner');
  const im = py('info', r.path); console.log('page 2 of crop shows', JSON.stringify(im.text[1]));
});

await test('text', async () => {
  await open('pdf-to-text'); await give(F + 'words.pdf'); await has(/words\.pdf, \d+ words/); const t = await page.locator('textarea').inputValue(); console.log(JSON.stringify(t)); ok(/First line of words\nSecond line of words\n+New paragraph here/.test(t), 'lines kept'); ok(/سادہ/.test(t), 'Urdu words read');
  await give(F + 'urdu.pdf'); await has(/urdu\.pdf, \d+ words/); const u = await page.locator('textarea').inputValue(); console.log(JSON.stringify(u)); ok(u.includes('جملہ ہے اور یہ دوسرا') && u.includes('دوسری سطر 2024 میں') && u.includes('Left column second line.'), 'Urdu lines read in the right order');
  await give(F + 'words.pdf'); await has(/words\.pdf, \d+ words/);
  await saveWith('Save as text file').then((r) => ok(r.name === 'words.txt' && r.bytes[0] === 0xef, 'text file saved'));
  await give(F + 'huge.pdf'); await has(/huge\.pdf, 6,000 words/, 60000); ok(true, '1,500 pages read'); await open('pdf-to-text'); await give(F + 'lock-owner.pdf'); await has(/lock-owner\.pdf, \d+ words/); ok(true, 'reads a file that only blocks editing'); await give('.taste-skill/qa/files/poster.pdf'); await has(/No words found|poster\.pdf, /); 
});

await test('black out', async () => {
  await open('redact-pdf'); await give(F + 'secrets.pdf'); await page.waitForSelector('.draw'); await sleep(600); const b = await page.locator('.draw').boundingBox();
  const at = (x, y) => [b.x + x * b.width, b.y + y * b.height];
  await page.mouse.move(...at(0.08, 0.08)); await page.mouse.down(); await page.mouse.move(...at(0.6, 0.14), { steps: 6 }); await page.mouse.up(); await has('1 box on 1 page');
  await shot('redact'); const r = await saveWith('Save PDF'); keep(r, 'redact.pdf'); const v = py('hunt', r.path, 'ZEBRA'); console.log(JSON.stringify(v));
  ok(!v.hits.length && !v.raw && !JSON.stringify(v).includes('ZEBRA'), 'nothing secret is left anywhere: words, form, notes, title, contents list, attachment');
  ok(v.text[1].includes('Page two stays text') && v.links[1][0] === 'https://example.com/', 'untouched pages keep text and web links');
  const ink = py('ink', r.path, F + 'secrets.pdf')[0]; ok(ink && ink[1] < 0.1, 'box drawn where asked');
  await page.keyboard.press('Delete'); await sleep(100); console.log((await text()).slice(0, 200)); await page.getByRole('button', { name: 'Add a box' }).click(); await sleep(100); await page.getByRole('button', { name: 'Remove box' }).click();
  await give(F + 'turned.pdf'); await sleep(900); for (let i = 0; i < 9; i++) { await page.getByRole('button', { name: 'Add a box' }).click(); if (i < 8) await page.getByRole('button', { name: 'Next page' }).click(); } await has('9 boxes on 9 pages'); const t = await saveWith('Save PDF', 't'), o = py('info', F + 'turned.pdf').sizes, s = py('info', t.path).sizes; keep(t, 'redact-turned.pdf'); ok(JSON.stringify(o) === JSON.stringify(s), 'turned and odd-sized pages keep their size');
});
await end();
