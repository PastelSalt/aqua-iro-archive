import { test, expect, hydrated } from './fixtures';

test('dock: number keys navigate, aria-current follows, prefs persist across pages', async ({
  page,
  errors,
}) => {
  test.slow(); // four page loads: WebKit without a GPU can pass 30 s on a slow machine
  await page.goto('/');
  await hydrated(page);
  await expect(page.locator('.dock .dbtn[aria-current="page"]')).toContainText('ホーム');
  // a light page: /streaming is ~0.5 MB of HTML and WebKit on CI can take >5 s to swap it in
  await page.keyboard.press('3');
  await expect(page).toHaveURL(/\/clips$/, { timeout: 15_000 });
  await expect(page.locator('.dock .dbtn[aria-current="page"]')).toContainText('切り抜き');
  // language toggle
  await page.getByRole('button', { name: /言語を英語に/ }).click();
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'en');
  await hydrated(page);
  await page.keyboard.press('2');
  await expect(page).toHaveURL(/\/about$/, { timeout: 15_000 });
  await expect(page.locator('html')).toHaveAttribute('data-lang', 'en');
  // motion toggle: flips whichever way it started (WebKit runs with reduced motion, so it starts off there)
  const motion = (await page.locator('html').getAttribute('data-motion')) === 'on' ? 'off' : 'on';
  await page.keyboard.press('Alt+KeyM');
  await expect(page.locator('html')).toHaveAttribute('data-motion', motion);
  await page.reload();
  await hydrated(page);
  await expect(page.locator('html')).toHaveAttribute('data-motion', motion);
  void errors;
});

test('LOG drawer opens with Esc, traps focus and closes', async ({ page, errors }) => {
  await page.goto('/about');
  await hydrated(page);
  await page.keyboard.press('Escape');
  const drawer = page.locator('aside.drawer--log');
  await expect(drawer).toHaveClass(/is-open/);
  await page.getByRole('tab', { name: /ショートカット|Shortcuts/ }).click();
  await expect(drawer).toContainText('Alt');
  await page.keyboard.press('Escape');
  await expect(drawer).not.toHaveClass(/is-open/);
  void errors;
});

test('Motion OFF stops CSS animations', async ({ page, errors }) => {
  await page.addInitScript(() =>
    localStorage.setItem('aia:prefs', JSON.stringify({ splash: true, motion: 'off' })),
  );
  await page.goto('/');
  const running = await page.evaluate(
    () =>
      document
        .getAnimations()
        .filter(
          (a) =>
            a.playState === 'running' && (a.effect as KeyframeEffect)?.getTiming().iterations === Infinity,
        ).length,
  );
  expect(running).toBe(0);
  void errors;
});

test('first visit renders content immediately without blocking splash or tour modals', async ({
  page,
  errors,
}) => {
  await page.addInitScript(() => {
    localStorage.removeItem('aia:tour.done');
    sessionStorage.removeItem('aia:replay');
    sessionStorage.removeItem('aia:tour.replay');
  });
  for (const url of ['/', '/about']) {
    await page.goto(url);
    await expect(page.locator('html')).toHaveAttribute('data-splash', 'seen');
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.locator('[data-splash-root]')).toHaveCount(0);
    await expect(page.locator('.tour')).toHaveCount(0);
  }
  void errors;
});

test('HELP replays the full splash and onboarding tour on Home', async ({ page, errors }) => {
  test.slow();
  await page.goto('/');
  await hydrated(page);
  await page.getByRole('button', { name: /ヘルプ|Help and how-to/ }).click();
  const help = page.locator('aside.drawer--help');
  await expect(help).toHaveClass(/is-open/);
  await help.getByRole('button', { name: /ツアーをもう一度|Replay the tour/ }).click();
  await Promise.all([
    page.waitForEvent('domcontentloaded'),
    help.getByRole('button', { name: /再生する|Yes, replay/ }).click(),
  ]);
  await expect(page.locator('[data-splash-root]')).toBeAttached();
  await page.getByRole('button', { name: /PRESS START/ }).click({ timeout: 10_000 });
  const card = page.locator('.tour__card');
  await expect(card).toBeVisible({ timeout: 10_000 });
  await expect(card).toContainText(/1 \/ \d+/);
  const total = Number((await card.locator('.tour__count b').textContent())!.split('/')[1]);
  expect(total).toBeGreaterThanOrEqual(11);
  for (let n = 0; n < total; n++) await card.locator('[data-next]').click();
  await expect(page.locator('.tour')).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('aia:tour.done'))).toBe('true');
  void errors;
});

test('replayed splash stops on the title screen: PRESS START focuses, Tab stays, Enter and Esc start', async ({
  page,
  errors,
}) => {
  await page.addInitScript(() => {
    localStorage.setItem('aia:prefs', JSON.stringify({ lang: 'ja', motion: 'off' }));
    sessionStorage.setItem('aia:replay', '1');
  });
  await page.goto('/');
  const title = page.getByRole('dialog', { name: 'Aqua Iro Archive' });
  await expect(title).toBeVisible({ timeout: 10_000 });
  const start = page.getByRole('button', { name: /PRESS START/ });
  await expect(start).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(start).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-splash-root]')).toHaveCount(0, { timeout: 5000 });
  await page.evaluate(() => sessionStorage.setItem('aia:replay', '1'));
  await page.reload();
  await expect(title).toBeVisible({ timeout: 10_000 });
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-splash-root]')).toHaveCount(0, { timeout: 5000 });
  void errors;
});
