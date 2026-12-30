import { expect, test } from '@playwright/test';

// Le test du jeu complet utilise le rendu logiciel de Chromium : il ne
// prétend pas mesurer les FPS d'un téléphone ni modifier les règles du jeu.
test.use({
  launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] },
  viewport: { width: 900, height: 600 },
});
test.describe.configure({ timeout: 120_000 });

test('une ancienne partie reprend à la deuxième mission dans le vrai quartier', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Chargement 3D complet sur Chromium desktop ; tests mobile de compatibilité séparés.');
  await page.addInitScript(() => {
    localStorage.setItem('quete-dakwa:mission', JSON.stringify({step:'fini', money:2200, rode:true}));
  });
  await page.goto('/jouer/?quality=light&lang=fr');
  await expect(page.getByText('Mission 2/3', {exact:true})).toBeVisible({timeout:100_000});
  await expect(page.getByText('Reparlez au client : il a un service à demander.')).toBeVisible();
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0, {timeout:10_000});
});

test('la commande supplémentaire affiche trois bouteilles puis paie le taximan au clavier', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Parcours 3D complet sur Chromium desktop.');
  await page.addInitScript(() => {
    localStorage.setItem('quete-dakwa:mission', JSON.stringify({step:'eau-extra', money:400, rode:false}));
    localStorage.setItem('quete-dakwa:position', JSON.stringify({x:80, z:-118.5, yaw:2.35619}));
  });
  await page.goto('/jouer/?quality=light&lang=fr');
  await expect(page.getByText('Mission 3/3', {exact:true})).toBeVisible({timeout:100_000});
  await expect(page.getByText(/Sac : 3 bouteilles/)).toBeVisible();
  await expect(page.getByText('Taximan', {exact:true})).toBeVisible({timeout:10_000});
  await page.keyboard.press('KeyE');
  await expect(page.getByRole('button', {name:/Livrer la bouteille/})).toBeVisible();
  await page.keyboard.press('Digit1');
  await expect(page.getByText(/Sac : 2 bouteilles/)).toBeVisible();
  await expect(page.getByText('Rapportez les bouteilles au chargeur.')).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('quete-dakwa:mission')!))).toMatchObject({step:'eau-retour', money:750});
});

test('le rendu réaliste se compile et charge la texture GPU dans le quartier jouable', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Chargement 3D complet sur Chromium desktop.');
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', m => {
    if (m.type() === 'error' && /shader|THREE\.WebGLProgram/i.test(m.text())) errors.push(m.text());
  });
  const files = ['street-grain-realism.png','coastal-sky.jpg','hero-street.glb','char-street-joueur.glb','char-street-eau.glb','char-street-plantain.glb','district-facades.glb','street-vehicles.glb'];
  const textures = Promise.all(files.map(name=>page.waitForResponse(r=>r.url().endsWith('/art/'+name)&&r.ok(),{timeout:100_000})));

  await page.goto('/jouer/?quality=auto&look=realism&ombres=0&lang=fr&stats');
  await expect(page.getByText('Mission 1/3', {exact:true})).toBeVisible({timeout:100_000});
  await textures;
  await expect(page.locator('canvas')).toBeVisible();
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  await expect(page).toHaveTitle(/230 lots de façades · 457 véhicules détaillés/, { timeout: 20_000 });
  await page.keyboard.press('KeyW');
  await expect(page.getByText('Mission 1/3', {exact:true})).toBeVisible();
  expect(errors).toEqual([]);
});

test('les véhicules d’origine restent jouables si le GLB facultatif échoue', async ({page}, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop', 'Chargement 3D complet sur Chromium desktop.');
  await page.route('**/art/street-vehicles.glb', route => route.abort());
  await page.goto('/jouer/?quality=auto&look=realism&ombres=0&lang=fr&stats');
  await expect(page.getByText('Mission 1/3', {exact:true})).toBeVisible({timeout:100_000});
  await expect(page).toHaveTitle(/230 lots de façades · 0 véhicules détaillés/, {timeout:20_000});
  await expect(page.getByRole('progressbar')).toHaveCount(0);
});
