import { expect, test, type Page } from '@playwright/test';

// Simule un navigateur dépourvu de WebGL sans modifier la logique de l'application.
async function disableWebGL(page: Page) {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
      value: function (this: HTMLCanvasElement, ...args: [string, ...unknown[]]) {
        if (args[0].toLowerCase().includes('webgl')) return null;
        return Reflect.apply(original, this, args);
      },
    });
  });
}

test('sans WebGL, le quartier affiche une erreur claire et permet de réessayer', async ({ page }) => {
  await disableWebGL(page);
  const uncaught: Error[] = [];
  page.on('pageerror', (error) => uncaught.push(error));
  await page.goto('/jouer/?mode=benskin&quality=light&lang=fr');
  await expect(page.getByRole('heading', { name: 'La 3D n’est pas disponible' })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Menu' })).toBeVisible();
  await page.getByRole('button', { name: 'Réessayer', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'La 3D n’est pas disponible' })).toBeVisible({ timeout: 20_000 });
  await expect(page).toHaveURL(/mode=benskin&quality=light/);
  expect(uncaught).toEqual([]);
});

test('la qualité légère est sélectionnable sur le menu et transmise au mode benskineur', async ({ page }) => {
  await disableWebGL(page);
  await page.goto('/?lang=fr');
  const light = page.getByRole('radio', { name: 'Léger', exact: true });
  await light.click();
  await expect(light).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(light).toHaveAttribute('aria-checked', 'true');
  const benskin = page.getByRole('link', { name: 'Journée de benskineur' });
  await expect(benskin).toHaveAttribute('href', /mode=benskin.*quality=light/);
  await benskin.click();
  await expect(page).toHaveURL(/mode=benskin.*quality=light/);
  await expect(page.getByRole('heading', { name: 'La 3D n’est pas disponible' })).toBeVisible({ timeout: 20_000 });
});

test('mesure facultative: aucune requête sans accord, puis tentative et erreur sans identifiant', async ({ page }) => {
  await disableWebGL(page);
  const events: Record<string, unknown>[] = [];
  await page.route('**/api/analytics', async (route) => {
    events.push(route.request().postDataJSON());
    await route.fulfill({ status: 204 });
  });
  await page.goto('/?lang=fr');
  const consent = page.getByRole('switch', { name: /Partager des statistiques anonymes/ });
  await expect(consent).not.toBeChecked();
  await page.getByRole('link', {name:'Journée de benskineur'}).click();
  await expect(page.getByRole('heading', {name:'La 3D n’est pas disponible'})).toBeVisible({timeout:20_000});
  expect(events).toHaveLength(0);
  await page.getByRole('link', {name:'Menu'}).click();
  await consent.click();
  await page.reload();
  await expect(consent).toBeChecked();
  await page.getByRole('link', {name:'Journée de benskineur'}).click();
  await expect(page.getByRole('heading', {name:'La 3D n’est pas disponible'})).toBeVisible({timeout:20_000});
  await expect.poll(() => events.map(e => e.event)).toEqual(['launch', 'error']);
  expect(events[1]).toMatchObject({mode:'benskin', error:'webgl'});
  expect(Object.keys(events[1]).sort()).toEqual(['device','error','event','mode','quality']);
  await page.getByRole('link', {name:'Menu'}).click();
  await consent.click();
  await page.getByRole('link', {name:'Journée de benskineur'}).click();
  await expect(page.getByRole('heading', {name:'La 3D n’est pas disponible'})).toBeVisible({timeout:20_000});
  expect(events).toHaveLength(2);
});

test('menus Trelund : les sélecteurs et le switch fonctionnent au clavier', async ({ page }) => {
  await page.goto('/?lang=fr');
  const french = page.getByRole('radio', { name: 'FR', exact: true });
  await french.focus();
  await french.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'EN', exact: true })).toBeChecked();
  await expect(page.getByRole('link', {name:'Akwa tour · long shift'})).toBeVisible();
  await page.getByRole('radio', { name: 'FR', exact: true }).click();
  const auto = page.getByRole('radio', { name: 'Auto', exact: true });
  await auto.focus();
  await auto.press('ArrowRight');
  await expect(page.getByRole('radio', { name: 'Léger', exact: true })).toBeChecked();
  const consent = page.getByRole('switch', { name: /Partager des statistiques anonymes/ });
  await expect(consent).not.toBeChecked();
  await consent.focus();
  await consent.press('Space');
  await expect(consent).toBeChecked();
  await consent.press('Space');
  await expect(consent).not.toBeChecked();
});
