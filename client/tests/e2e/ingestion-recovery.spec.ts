import { expect, test } from '@playwright/test';

test('rejects an invalid PDF and retries a rejected survey save without losing answers', async ({ page }) => {
  const learner = { id: 'defense-test', studentId: 'DEFENSE-TEST', name: 'Hồ sơ kiểm thử', email: 'defense@example.test' };
  await page.addInitScript((user) => {
    localStorage.setItem('majormatch_auth_token', 'synthetic-token');
    localStorage.setItem('majormatch_auth_user', JSON.stringify(user));
  }, learner);
  let writes = 0;
  let uploads = 0;
  await page.route('**/api/**', async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/upload-transcript')) uploads++;
    if (path.endsWith('/survey/riasec') && route.request().method() === 'POST') {
      writes++;
      expect(Object.values(route.request().postDataJSON().answers)).toEqual(Array(10).fill(4));
      await route.fulfill(writes === 1 ? { status: 503, json: {} } : { json: { status: 'success' } });
    } else {
      await route.fulfill({ status: 404, json: {} });
    }
  });

  await page.goto('/upload');
  await page.locator('input[type=file]').setInputFiles({ name: 'broken.pdf', mimeType: 'application/pdf', buffer: Buffer.from('invalid PDF content') });
  await expect(page.getByRole('alert').filter({ hasText: 'không phải là tệp PDF hợp lệ' })).toBeVisible();
  expect(uploads).toBe(0);
  const answers = page.getByRole('button', { name: 'Mức 4 trên 5' });
  await expect(answers).toHaveCount(10);
  for (const answer of await answers.all()) await answer.click();
  await expect(page.getByText('Chưa lưu được khảo sát. Vui lòng thử lại.')).toBeVisible();
  await expect(page.getByText(/Đã lưu/)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Mức 4 trên 5', pressed: true })).toHaveCount(10);
  await page.getByRole('button', { name: 'Lưu tiến trình' }).click();
  await expect(page.getByText(/Đã lưu/)).toBeVisible();
  await expect(page.getByText('Chưa lưu được khảo sát. Vui lòng thử lại.')).toHaveCount(0);
  expect(writes).toBe(2);
});
