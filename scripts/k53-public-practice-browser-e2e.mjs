import { chromium } from 'playwright';
import { spawn } from 'node:child_process';

const server = spawn('npm', ['run', 'dev', '--', '--host', '127.0.0.1'], {
  stdio: 'ignore',
  env: { ...process.env, VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' }
});
let browser;
try {
  const base = 'http://127.0.0.1:3000';
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      const response = await fetch(base + '/practice');
      if (response.ok) { ready = true; break; }
    } catch {}
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  if (!ready) throw new Error('Vite practice route did not become available');

  browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await page.goto(base + '/practice', { waitUntil: 'networkidle' });
  await page.getByText('YOUR PRACTICE', { exact: true }).waitFor({ timeout: 15000 });
  await page.getByRole('button', { name: /Start test/ }).first().click();
  await page.getByRole('heading', { name: /At a STOP sign/ }).waitFor();

  for (let i = 0; i < 5; i++) {
    await page.getByRole('button', { name: /Come to a complete stop and proceed only when safe|Give way and stop if necessary|Stop behind the stop line and wait for green|Signal, check mirrors and blind spot, and move only when safe|Use appropriate lights, reduce speed and increase following distance/ }).click().catch(async () => {
      const options = page.locator('.practice-option');
      await options.nth([1,0,1,0,1][i]).click();
    });
    if (i < 4) await page.getByRole('button', { name: /Next question/ }).click();
  }
  await page.getByRole('button', { name: /Submit test/ }).click();
  await page.getByRole('heading', { name: 'Answer review' }).waitFor();
  await page.getByText('You got 5 of 5 questions correct.').waitFor();
  await page.getByRole('button', { name: /Back to test library/ }).click();
  await page.locator('.practice-library h2').waitFor({ timeout: 15000 });
  console.log('Public K53 practice browser journey passed at mobile viewport.');
} finally {
  if (browser) await browser.close();
  server.kill('SIGTERM');
}
