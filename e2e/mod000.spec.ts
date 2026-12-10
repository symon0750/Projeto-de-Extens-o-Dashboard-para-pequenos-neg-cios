import { expect, test } from '@playwright/test';

test.describe('MOD-000 E2E', () => {
  test('exibe tela clara de configuração ou tela de entrada conforme variáveis de ambiente', async ({
    page,
  }) => {
    await page.goto('/');

    const configHeading = page.getByRole('heading', {
      name: 'Configuração do ambiente incompleta',
    });
    const loginHeading = page.getByRole('heading', { name: 'Entrar na plataforma' });

    await expect(configHeading.or(loginHeading)).toBeVisible({ timeout: 10_000 });

    if (await configHeading.isVisible()) {
      await expect(page.getByText('VITE_SUPABASE_URL', { exact: true })).toBeVisible();
      await expect(page.getByText('VITE_SUPABASE_ANON_KEY', { exact: true })).toBeVisible();
    } else {
      await expect(loginHeading).toBeVisible();
      await page.getByRole('link', { name: 'Criar conta de comerciante' }).click();
      await expect(page.getByRole('heading', { name: 'Criar conta de comerciante' })).toBeVisible();
      await page.getByRole('link', { name: 'Entrar na plataforma' }).click();
      await page.getByRole('link', { name: 'Esqueci minha senha' }).click();
      await expect(page.getByRole('heading', { name: 'Recuperar senha' })).toBeVisible();
    }
  });
});
