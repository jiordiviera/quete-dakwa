import { expect, test, type Page } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function playTime(page: Page, seconds: number) {
  await page.evaluate((duration) => new Promise<void>((resolve) => {
    let elapsed = 0, last = performance.now();
    function frame(now: number) {
      elapsed += Math.min(Math.max(0, now - last) / 1000, .05);
      last = now;
      if (elapsed < duration) requestAnimationFrame(frame);
      else resolve();
    }
    requestAnimationFrame(frame);
  }), seconds);
}

async function savedTour(page: Page) {
  return page.evaluate(() => JSON.parse(localStorage.getItem('quete-dakwa:benskin-tour') ?? 'null'));
}

async function driveTo(page: Page, destination: string | RegExp) {
  const found = page.getByText(destination, { exact: typeof destination === 'string' });
  let stalled = 0, reverse = 0, side = 1, turning = 0, lastDistance = Infinity;
  for (let i = 0; i < 430; i++) {
    if (await found.isVisible()) return;
    const state = await page.evaluate(() => {
      const compass = document.querySelector<HTMLElement>('[aria-label="Guidage"]');
      const hud = compass?.parentElement?.parentElement?.textContent ?? '';
      const speed = hud.match(/(\d+) km\/h/);
      const angle = compass?.querySelector('span')?.style.transform.match(/rotate\((-?[\d.]+)/);
      return { distance: Number.parseInt(compass?.textContent?.replace(/[^0-9]/g, '') ?? '', 10),
        speed: Number(speed?.[1] ?? 0), angle: Number(angle?.[1] ?? 0), stopping: hud.includes('Freinez dans la zone d’arrêt') };
    });
    const { distance, speed, angle, stopping } = state;
    if (!Number.isFinite(distance)) {
      // La moto peut être pressée contre un véhicule en mouvement.
      await page.keyboard.down('KeyS');
      await playTime(page, .35);
      await page.keyboard.up('KeyS');
      continue;
    }
    stalled = speed < 2 && distance > 3 && lastDistance === distance ? stalled + 1 : 0;
    lastDistance = distance;
    if (stalled > 18 && !reverse) { reverse = 9; side = Math.sign(angle) || 1; stalled = 0; }
    if (Math.abs(angle) < 155) turning = 0;
    else if (!turning) turning = Math.sign(angle);
    const target = distance < 9 || Math.abs(angle) > 25 ? 10 : 21;
    const brake = !reverse && (stopping || speed > target + 4);
    const throttle = reverse ? 'KeyS' : speed < target ? 'KeyW' : '';
    const steer = (reverse ? -side : turning || Math.sign(angle)) > 0 ? 'KeyD' : 'KeyA';
    const keys = brake ? ['Space'] : [throttle, Math.abs(angle) > 6 || reverse ? steer : ''].filter(Boolean);
    for (const key of keys) await page.keyboard.down(key);
    await playTime(page, .15);
    if (reverse) reverse--;
    for (const key of keys) await page.keyboard.up(key);
  }
  throw new Error(`Arrêt non atteint (${destination}) : ${JSON.stringify(await savedTour(page))}`);
}

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    let seed = 147;
    Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  });
});

async function enterTour(page: Page) {
  await page.goto('/');
  await page.getByRole('radio', { name: 'Léger', exact: true }).click();
  await page.getByRole('link', { name: /Tournée d’Akwa · service long/ }).click();
  await expect(page).toHaveURL(/mode=tournee/, { timeout: 25_000 });
  await expect(page.getByText('Commerçant · tournée facultative', { exact: true })).toBeVisible({ timeout: 90_000 });
  await expect(page.getByRole('progressbar')).toHaveCount(0, { timeout: 15_000 });
}

test('la tournée se joue au clavier, reprend au comptoir et paie une fois', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'Parcours complet au clavier');
  test.setTimeout(720_000);
  await page.setViewportSize({ width: 800, height: 480 });
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await enterTour(page);
  await test.step('Rejoindre le commerçant', () => driveTo(page, /Embarquer le commerçant/));
  await page.keyboard.press('Digit1');
  await expect(page.getByText(/1\/3 · Comptoir/)).toBeVisible();
  await test.step('Rouler jusqu’au comptoir', () => driveTo(page, /Le comptoir est fermé pour l’inventaire/));
  const stopped = await savedTour(page);
  expect(stopped).toMatchObject({ contract: 'decision', earned: 0, rides: 0 });
  expect(stopped.fuel).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByRole('button', { name: /Attendre à l’arrêt/ })).toBeVisible({ timeout: 90_000 });
  await page.screenshot({ path: testInfo.outputPath('choix-au-comptoir.png') });
  expect(await savedTour(page)).toMatchObject({ contract: 'decision', earned: 0, rides: 0 });
  await page.keyboard.press('Digit1');
  await expect(page.getByText(/1\/3 · Attendez à l’arrêt/)).toBeVisible();
  await expect(page.getByText(/2\/3 · Livrez le colis/)).toBeVisible({ timeout: 150_000 });
  await expect(page.getByText('Commerçant à bord · colis', { exact: true })).toBeVisible();
  await test.step('Livrer le colis', () => driveTo(page, /3\/3 · Retour au départ/));
  await expect(page.getByText('Commerçant à bord · reçu de livraison', { exact: true })).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('retour-avec-recu.png') });
  await test.step('Rapporter le reçu', () => driveTo(page, /Reçu remis\. Tournée réglée/));
  expect(await savedTour(page)).toMatchObject({ contract: 'paid', earned: 1800, rides: 1 });
  await page.screenshot({ path: testInfo.outputPath('tournee-reglee.png') });
  await page.reload();
  await expect(page.getByText('Arrêtez-vous près d’un client', { exact: true })).toBeVisible({ timeout: 90_000 });
  expect(await savedTour(page)).toMatchObject({ contract: 'paid', earned: 1800, rides: 1 });
  expect(errors).toEqual([]);
});

test('la tournée est jouable depuis le joystick tactile', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'Vérifie les événements tactiles');
  test.setTimeout(120_000);
  await enterTour(page);
  const start = await savedTour(page);
  const joystick = page.getByRole('group', { name: /Joystick : haut accélérer/ });
  const box = await joystick.boundingBox();
  expect(box).toBeTruthy();
  const touch = await page.context().newCDPSession(page);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: box!.x + box!.width / 2, y: box!.y + box!.height * .2 }] });
  await playTime(page, 1.8);
  await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect.poll(async () => (await savedTour(page)).fuel, { timeout: 20_000 }).toBeGreaterThan(start.fuel + .2);
  await page.screenshot({ path: testInfo.outputPath('tournee-tactile.png') });
});

test('bilan Trelund : focus modal et reprise au jour suivant', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name === 'mobile', 'Scénario de focus clavier ; les contrôles mobiles sont testés ailleurs');
  test.setTimeout(240_000);
  await page.setViewportSize({ width: 800, height: 480 });
  await enterTour(page);
  // Fixture pour tester seulement l’interface de bilan, pas une course simulée.
  const saved = await savedTour(page);
  const fixture = { ...saved, time: 660, contract: 'declined', wait: 0, earned: 1800, fuel: 100, rides: 1, ride: null,
    end: { day: saved.day, rides: 1, earned: 1800, fuel: 100, owed: 2000, left: -300, savings: saved.savings - 300 } };
  await page.addInitScript((state) => localStorage.setItem('quete-dakwa:benskin-tour', JSON.stringify(state)), fixture);
  await page.reload();
  const modal = page.getByRole('dialog', { name: 'Bilan de la journée' });
  await expect(modal).toBeVisible({ timeout: 90_000 });
  const next = modal.getByRole('button', { name: 'Journée suivante' });
  await next.focus();
  await page.keyboard.press('Tab');
  expect(await modal.evaluate(e => e.contains(document.activeElement))).toBe(true);
  await next.click();
  await expect(modal).toBeHidden();
  await expect.poll(async () => (await savedTour(page)).day).toBe(saved.day + 1);
});
