import { expect, test } from '@playwright/test';

// Le test du jeu complet utilise le rendu logiciel de Chromium : il ne
// prétend pas mesurer les FPS d'un téléphone ni modifier les règles du jeu.
test.use({ launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } });

test('une ancienne partie reprend à la deuxième mission dans le vrai quartier', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Chargement 3D complet sur Chromium desktop ; tests mobile de compatibilité séparés.');
  test.setTimeout(120_000);
  await page.addInitScript(() => {
    localStorage.setItem('quete-dakwa:mission', JSON.stringify({step:'fini', money:2200, rode:true}));
  });
  await page.goto('/jouer/?quality=light&lang=fr');
  await expect(page.getByText('Mission 2/3', {exact:true})).toBeVisible({timeout:100_000});
  await expect(page.getByText('Reparlez au client : il a un service à demander.')).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0, {timeout:10_000});
});
