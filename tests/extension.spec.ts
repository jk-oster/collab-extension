import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import { launchExtension } from './helpers';

const FIXTURE_HTML = `<!doctype html>
<html lang="en">
  <head>
    <title>Smoke fixture</title>
    <style>html { font-size: 10px; }</style>
  </head>
  <body>
    <input id="keep" value="keep" />
    <div id="editable" contenteditable="true">edit me</div>
  </body>
</html>`;

function trackPageErrors(page: Page): string[] {
  const errors: string[] = [];

  page.on('pageerror', (error) => errors.push(`pageerror: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(`console: ${message.text()}`);
  });

  return errors;
}

function trackFirestoreRequests(context: BrowserContext): string[] {
  const requests: string[] = [];

  context.on('request', (request) => {
    if (request.url().includes('firestore.googleapis.com')) {
      requests.push(`${request.method()} ${request.url()}`);
    }
  });

  return requests;
}

test('content UI mounts in an open shadow root without touching page content', async () => {
  const { context } = await launchExtension();

  try {
    const page = await context.newPage();
    const errors = trackPageErrors(page);
    const firestoreRequests = trackFirestoreRequests(context);

    await page.route('https://example.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: FIXTURE_HTML }),
    );
    await page.goto('https://example.com/fixture');

    const shadowHost = page.locator('collab-extension-ui');
    await expect(shadowHost).toBeAttached();
    expect(await shadowHost.evaluate((element) => element.shadowRoot !== null)).toBe(true);

    await expect(page.locator('.col-ex-sidebar')).toBeVisible();
    await expect(page.locator('.col-ex-btn').first()).toBeVisible();
    expect(
      await page.locator('.col-ex-btn').first().evaluate((element) => getComputedStyle(element).fontSize),
      'The shadow UI must keep its own scale on a 10px host root',
    ).toBe('14px');
    expect(
      await page.locator('collab-extension-ui').evaluate((element) => getComputedStyle(element).fontSize),
    ).toBe('16px');

    await expect(page.locator('#keep')).toHaveValue('keep');
    await expect(page.locator('#editable')).toHaveText('edit me');

    expect(errors, 'The content script must not raise uncaught errors').toEqual([]);
    expect(firestoreRequests, 'The smoke suite must not create or join a session').toEqual([]);
  } finally {
    await context.close();
  }
});

test('sidebar fits a narrow viewport without clipping', async () => {
  const { context } = await launchExtension();

  try {
    const page = await context.newPage();
    await page.setViewportSize({ width: 360, height: 740 });
    await page.route('https://example.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: FIXTURE_HTML }),
    );
    await page.goto('https://example.com/narrow');

    await page.getByRole('button', { name: 'Open Collab' }).click();
    const sidebar = page.getByRole('complementary', {
      name: 'Collaborative browsing sidebar',
    });
    await expect(sidebar).toBeVisible();
    await expect
      .poll(async () => {
        const box = await sidebar.boundingBox();
        return box ? Math.round(box.x + box.width) : Number.POSITIVE_INFINITY;
      })
      .toBeLessThanOrEqual(360);
  } finally {
    await context.close();
  }
});

test('create session opens the guided sheet without writing to Firestore', async () => {
  const { context } = await launchExtension();

  try {
    const page = await context.newPage();
    const firestoreRequests = trackFirestoreRequests(context);
    await page.route('https://example.com/**', (route) =>
      route.fulfill({ status: 200, contentType: 'text/html', body: FIXTURE_HTML }),
    );
    await page.goto('https://example.com/sheet');

    await page.getByRole('button', { name: 'Open Collab' }).click();
    await page.getByRole('button', { name: 'Create session' }).click();

    const sheet = page.getByRole('dialog', { name: 'Start a session' });
    await expect(sheet).toBeVisible();
    await expect(page.getByLabel('Your name')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Start a session' })).toBeVisible();

    await page.getByRole('button', { name: 'Close', exact: true }).click();
    await expect(sheet).toBeHidden();
    expect(firestoreRequests, 'Opening the sheet must not write to Firestore').toEqual([]);
  } finally {
    await context.close();
  }
});

test('popup shows the settings controls', async () => {
  const { context, extensionId, popupPath } = await launchExtension();

  try {
    const page = await context.newPage();
    const errors = trackPageErrors(page);
    const firestoreRequests = trackFirestoreRequests(context);

    await page.goto(`chrome-extension://${extensionId}/${popupPath}`);

    await expect(page.locator('.col-ex-container')).toBeVisible();
    await expect(
      page.getByRole('heading', { name: 'Collab' }),
    ).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Session' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Cursor' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Profile' })).toBeVisible();
    await expect(page.getByRole('checkbox', { name: 'Sync cursor position' })).toBeVisible();
    await expect(page.getByLabel('Update interval')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Create' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Join' })).toBeVisible();

    expect(errors, 'The popup must not raise uncaught errors').toEqual([]);
    expect(firestoreRequests, 'The smoke suite must not create or join a session').toEqual([]);
  } finally {
    await context.close();
  }
});
