import puppeteer from 'puppeteer-core';
import { mkdtempSync, readdirSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PDFDocument, rgb, degrees } from '@cantoo/pdf-lib';

export const BASE = process.env.BASE ?? 'http://localhost:4391';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const dir = mkdtempSync(join(tmpdir(), 'offcut-'));
let failed = 0;
export function ok(pass, what) { console.log(`${pass ? 'PASS' : 'FAIL'}  ${what}`); if (!pass) failed++; }

export async function start() {
  const browser = await puppeteer.launch({ executablePath: process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true });
  const client = await browser.target().createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dir });
  const page = await browser.newPage();
  await page.setViewport({ width: 1440, height: 900 });
  page.on('dialog', (d) => d.accept());
  const errors = [], outside = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !m.text().includes('too coarse for baseline JPEG') && errors.push(m.text()));
  page.on('request', (r) => { if (r.method() !== 'GET' || !(r.url().startsWith(BASE) || /^(blob:|data:)/.test(r.url()))) outside.push(`${r.method()} ${r.url()}`); });
  const end = async () => {
    ok(errors.length === 0, `no console errors ${errors.join(' | ')}`);
    ok(outside.length === 0, `no uploads and no outside requests ${outside.join(' ')}`);
    await browser.close();
    process.exit(failed ? 1 : 0);
  };
  return { browser, page, end };
}
export async function downloaded(name) {
  for (let i = 0; i < 100; i++) { const p = join(dir, name); if (existsSync(p)) return readFileSync(p); await sleep(100); }
  throw new Error(`${name} not saved; have ${readdirSync(dir)}`);
}
export async function clickText(page, text) {
  const done = await page.evaluate((t) => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === t && !x.disabled); b?.click(); return !!b; }, text);
  if (!done) throw new Error(`no enabled button "${text}"`);
}
export const textHas = (page, t, timeout = 30000) => page.waitForFunction((x) => document.body.innerText.includes(x), { timeout }, t);
export async function pdf(name, pages) {
  const doc = await PDFDocument.create();
  for (const { label, size = [595, 842], rotate = 0, crop } of pages) {
    const p = doc.addPage(size);
    p.drawText(label, { x: 60, y: size[1] - 120, size: 36, color: rgb(0, 0, 0) });
    p.setRotation(degrees(rotate));
    if (crop) p.setCropBox(...crop);
  }
  const path = join(dir, name);
  writeFileSync(path, await doc.save());
  return path;
}
/** A detailed, photo-like picture made in the browser. */
export async function picture(page, name, w, h, type) {
  const b64 = await page.evaluate(async (w, h, type) => {
    const c = new OffscreenCanvas(w, h), x = c.getContext('2d');
    const g = x.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#28506e'); g.addColorStop(1, '#e0a060');
    x.fillStyle = g; x.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) { x.fillStyle = `hsla(${(i * 47) % 360} 45% ${25 + (i % 50)}% / .35)`; x.beginPath(); x.arc((i * 7919) % w, (i * 104729) % h, 5 + (i % 90) * w / 2500, 0, 7); x.fill(); }
    const d = x.getImageData(0, 0, w, h); let s = 1;
    for (let i = 0; i < d.data.length; i += 4) { s = (s * 16807) % 2147483647; const n = (s % 13) - 6; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; }
    x.putImageData(d, 0, 0);
    const blob = await c.convertToBlob({ type, quality: 0.95 });
    return new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });
  }, w, h, type);
  const path = join(dir, name);
  writeFileSync(path, Buffer.from(b64, 'base64'));
  return path;
}
