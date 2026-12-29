import { test, expect } from '@playwright/test';

test.describe('Zoom My Notes transcript inbox', () => {
  const MOCK_EMAIL = 'therapist@example.com';
  const MOCK_PASSWORD = 'password123';
  const MOCK_USER_ID = 'mock-user-id';

  function base64Url(value) {
    return Buffer.from(JSON.stringify(value)).toString('base64url');
  }

  const now = Math.floor(Date.now() / 1000);
  const MOCK_TOKEN = [
    base64Url({ alg: 'HS256', typ: 'JWT' }),
    base64Url({
      aud: 'authenticated',
      exp: now + 3600,
      iat: now,
      sub: MOCK_USER_ID,
      email: MOCK_EMAIL,
      role: 'authenticated'
    }),
    'playwright-signature'
  ].join('.');

  async function performLogin(page) {
    if (await page.getByLabel('Email address').isVisible()) {
      await page.getByLabel('Email address').fill(MOCK_EMAIL);
      await page.getByLabel('Password').fill(MOCK_PASSWORD);
      await page.locator('form').getByRole('button', { name: 'Sign in' }).click();
    }
  }

  test.beforeEach(async ({ page }) => {
    await page.route('**/auth/v1/token*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          access_token: MOCK_TOKEN,
          token_type: 'bearer',
          expires_in: 3600,
          refresh_token: 'mock-refresh',
          user: {
            id: MOCK_USER_ID,
            email: MOCK_EMAIL,
            role: 'authenticated',
            aud: 'authenticated',
            user_metadata: { full_name: 'Test Therapist' }
          }
        })
      });
    });

    await page.route('**/auth/v1/user', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          id: MOCK_USER_ID,
          email: MOCK_EMAIL,
          user_metadata: { full_name: 'Test Therapist' }
        })
      });
    });

    await page.route('**/rest/v1/profiles*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: MOCK_USER_ID, full_name: 'Test Therapist', role: 'therapist' }])
      });
    });

    await page.route('**/rest/v1/clients*', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify([{ id: 'client-1', display_name: 'Test Client', archived: false }])
      });
    });

    await page.route('**/rest/v1/sessions*', async route => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify([]) });
    });

    await page.route('**/api/google/status', async route => {
      await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ connected: false }) });
    });

    await page.route('**/api/billing/status*', route => route.fulfill({
      status: 200, contentType: 'application/json',
      body: JSON.stringify({ hasWorkspaceAccess: true, subscription: { status: 'trialing' } })
    }));

    await page.route('**/api/zoom/status', async route => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ connected: true, my_notes_ready: true })
      });
    });
  });

  test('shows a My Notes transcript in the existing protected triage workflow', async ({ page }) => {
    const fullTranscript = {
      id: 'note-transcript-1',
      noteId: 'note-123',
      meetingId: '987654321',
      sourceTitle: 'Emotional regulation follow-up',
      structuredTranscript: {
        speakers: [{ speaker_id: '1', display_name: 'Therapist' }],
        items: [{ speaker_id: '1', start_time: '00:00:01.000', text: 'Welcome to the session.' }]
      },
      zoomGeneratedSummary: 'The client described increased anxiety before work and discussed a plan to slow down and notice triggers.',
      format: 'ZOOM_MY_NOTES',
      text: '[00:00:01.000] Therapist: Welcome to the session.',
      source: 'zoom_my_notes',
      status: 'unassigned',
      clientId: null,
      sessionRef: null,
      sourceOccurredAt: '2026-08-21T13:00:00.000Z',
      receivedAt: '2026-08-21T14:00:00.000Z',
      updatedAt: '2026-08-21T14:00:00.000Z',
      requestedLens: null,
      sourceRetention: 'keep_until_review',
      reviewChoicesSavedAt: null,
      completedAt: null,
      attentionClearedAt: null
    };
    await page.route('**/api/zoom/transcripts*', async route => {
      const url = new URL(route.request().url());
      const payload = url.searchParams.get('id')
        ? { transcript: fullTranscript }
        : { transcripts: [{ ...fullTranscript, structuredTranscript: { speakers: fullTranscript.structuredTranscript.speakers }, text: null }] };
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify(payload)
      });
    });

    await page.goto('/transcripts');
    await performLogin(page);
    await expect(page.getByTestId('workspace-shell')).toBeVisible({ timeout: 15000 });

    // Current auth flow returns to the default workspace after sign-in.
    // Navigate explicitly to the protected transcript route once the session exists.
    await page.goto('/transcripts');
      await page.goto('/transcripts');
      await expect(
          page.getByRole('heading', { name: 'Transcript Inbox', exact: true })
      ).toBeVisible({ timeout: 15000 });

    const row = page.locator('[data-transcript-id="note-transcript-1"]');
    await expect(row).toBeVisible();
    await expect(row).toContainText('Needs client');
    await expect(row).toContainText('Meeting 987654321');
    await expect(row.getByRole('combobox')).toBeVisible();
    await expect(row).toContainText('Named speakers: Therapist');
    await expect(row).toContainText('Zoom note');
    await expect(row).toContainText('increased anxiety before work');

    await row.getByRole('button', { name: 'Preview transcript' }).click();
    await expect(row.getByText('Transcript preview')).toBeVisible();
    await expect(row.getByText('Therapist', { exact: true })).toBeVisible();
    await expect(row.getByText('Welcome to the session.')).toBeVisible();
    await expect(row.getByText('0:01')).toBeVisible();

    await row.getByRole('button', { name: 'Open full transcript' }).click();
    await expect(page.getByRole('heading', { level: 1, name: 'Zoom meeting 987654321' })).toBeVisible();
    await expect(page.getByText('Helio will not guess.')).toBeVisible();

    await expect(page.getByPlaceholder('Search this transcript')).toBeVisible();
    await expect(page.getByText('Welcome to the session.')).toBeVisible();
    await page.getByRole('button', { name: 'Raw source' }).click();
    await expect(page.getByText('[00:00:01.000] Therapist: Welcome to the session.')).toBeVisible();
  });

  test('imports Zoom notes from Today and Transcript Inbox with the same prominent action', async ({ page }) => {
    await page.route('**/api/zoom/transcripts*', route => route.fulfill({
      status: 200, contentType: 'application/json', body: JSON.stringify({ transcripts: [] })
    }));
    let imports = 0;
    await page.route('**/api/zoom/reconcile-my-notes', async route => {
      expect(route.request().method()).toBe('POST');
      imports++;
      await route.fulfill({
        status: 200, contentType: 'application/json',
        body: JSON.stringify({ imported: 0, refreshed: 0, imports: [] })
      });
    });
    await page.goto('/overview');
    await performLogin(page);
    await expect(page.getByTestId('workspace-shell')).toBeVisible({ timeout: 15000 });
    await page.goto('/overview');
    const today = page.getByRole('region', { name: 'Zoom imports' });
    const importButton = today.getByRole('button', { name: 'Import Zoom notes', exact: true });
    await expect(importButton).toBeVisible();
    await importButton.click();
    await expect(today.getByText('0 notes imported.')).toBeVisible();
    expect(imports).toBe(1);

    await page.goto('/transcripts');
    const inboxButton = page.getByRole('button', { name: 'Import Zoom notes', exact: true });
    await expect(inboxButton).toBeVisible();
    await inboxButton.click();
    await expect(page.getByText('Zoom Notes checked. No missing transcripts found.')).toBeVisible();
    expect(imports).toBe(2);
  });
});
