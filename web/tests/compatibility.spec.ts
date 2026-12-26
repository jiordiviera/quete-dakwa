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
  const light = page.getByRole('button', { name: 'Léger', exact: true });
  await light.click();
  await expect(light).toHaveAttribute('aria-pressed', 'true');
  await page.reload();
  await expect(light).toHaveAttribute('aria-pressed', 'true');
  const benskin = page.getByRole('link', { name: 'Journée de benskineur' });
  await expect(benskin).toHaveAttribute('href', /mode=benskin.*quality=light/);
  await benskin.click();
  await expect(page).toHaveURL(/mode=benskin.*quality=light/);
  await expect(page.getByRole('heading', { name: 'La 3D n’est pas disponible' })).toBeVisible({ timeout: 20_000 });
});
