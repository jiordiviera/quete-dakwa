import { expect, test, type Page } from '@playwright/test';

test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

async function playTime(page: Page, seconds: number) {
  // Le moteur plafonne le delta par image. Attendre du temps simulé,
  // même si le rendu logiciel de Chromium produit des images irrégulières.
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

async function savedPosition(page: Page) {
  return page.evaluate(() => {
    dispatchEvent(new Event('pagehide'));
    return JSON.parse(localStorage.getItem('quete-dakwa:position')!) as { x: number; z: number };
  });
}

test('la marche bute contre un taxi stationné puis permet de reculer', async ({ page }, testInfo) => {
  test.setTimeout(150_000);
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  // Face au taxi VEH_taxi_old_sedan.0156 ; le trajet jusqu'au centre est libre de murs.
  const spawn = { x: 38.301388, z: -66.341798, yaw: Math.PI * .75 };
  await page.addInitScript((start) => localStorage.setItem('quete-dakwa:position', JSON.stringify(start)), spawn);
  await page.goto('/jouer/?quality=light&lang=fr&fige');
  await expect(page.getByText('Mission 1/3', { exact: true })).toBeVisible({ timeout: 100_000 });
  await expect(page.getByRole('progressbar')).toHaveCount(0, { timeout: 15_000 });

  const mobile = testInfo.project.name === 'mobile';
  const joystick = page.getByRole('group', { name: /Joystick : marcher/ });
  const session = mobile ? await page.context().newCDPSession(page) : null;
  const box = mobile ? await joystick.boundingBox() : null;
  async function press(forwards: boolean) {
    if (session && box) {
      const touchPoints = [{ x: box.x + box.width / 2, y: box.y + box.height * (forwards ? .19 : .81) }];
      await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
    } else await page.keyboard.down(forwards ? 'KeyW' : 'KeyS');
  }
  async function release(forwards: boolean) {
    if (session) await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    else await page.keyboard.up(forwards ? 'KeyW' : 'KeyS');
  }

  const progress = ({ x, z }: { x: number; z: number }) =>
    -(x - spawn.x) * Math.sin(spawn.yaw) - (z - spawn.z) * Math.cos(spawn.yaw);
  await press(true);
  await playTime(page, 2.8);
  await release(true);
  const contact = progress(await savedPosition(page));
  expect(contact).toBeGreaterThan(1.6);
  expect(contact).toBeLessThan(2.4);
  await press(false);
  await playTime(page, .8);
  await release(false);
  expect(progress(await savedPosition(page))).toBeLessThan(contact - .65);
  expect(errors).toEqual([]);
});
