import { chromium, firefox, webkit } from 'playwright';
import { existsSync, mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export const BASE = process.env.BASE ?? 'http://localhost:4391';
export const NAME = process.env.BROWSER ?? 'chromium';
export const dir = mkdtempSync(join(tmpdir(), 'offcut-'));
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
export function ok(pass, what) { console.log(`${pass ? 'PASS' : 'FAIL'}  ${what}`); if (!pass) failed++; }
export async function test(what, run) { try { await run(); } catch (e) { ok(false, `${what} stopped: ${e.message.split('\n')[0]}`); } }

export async function start(options = {}) {
  const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
  const browser = await (NAME === 'chromium' ? chromium.launch(existsSync(chrome) ? { executablePath: chrome } : {}) : { firefox, webkit }[NAME].launch(NAME === 'firefox' ? { channel: 'moz-firefox' } : {}));
  const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true, ...options });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  const errors = [], outside = [];
  page.on('pageerror', (e) => errors.push(`${page.url()} ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
  page.on('request', (r) => { if (r.method() !== 'GET' || !(r.url().startsWith(BASE) || /^(blob:|data:)/.test(r.url()))) outside.push(r.url()); });
  const type = async (box, value) => { await box.click(); await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); if (value) await box.pressSequentially(value); };
  const visit = (slug) => page.goto(`${BASE}/${slug}/`, { waitUntil: 'networkidle' });
  const open = (slug) => visit(slug).catch(async () => { await sleep(1000); return visit(slug); });
  const give = (files) => page.locator('input[type=file]').first().setInputFiles(files);
  const text = () => page.locator('.tool').innerText().then((t) => t.replace(/\s+/g, ' '));
  const has = (t, timeout = 30000) => page.getByText(t).first().waitFor({ timeout });
  const saveWith = async (button, name = '') => {
    const [got] = await Promise.all([page.waitForEvent('download', { timeout: 90000 }), page.getByRole('button', { name: button, exact: true }).click()]);
    const path = join(dir, `${name}${got.suggestedFilename()}`);
    await got.saveAs(path);
    return { path, name: got.suggestedFilename(), bytes: readFileSync(path) };
  };
  const end = async () => {
    ok(errors.length === 0, `no page errors ${[...new Set(errors)].join(' | ').slice(0, 600)}`);
    ok(outside.length === 0, `no uploads or outside requests ${outside.join(' ')}`);
    await browser.close();
    console.log(`${NAME}: ${failed ? `${failed} failed` : 'all passed'}`);
    process.exit(failed ? 1 : 0);
  };
  return { browser, context, page, open, give, type, text, has, saveWith, end };
}
