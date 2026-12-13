import { test, expect } from '@playwright/test'

test('tagged landing visit sends exactly one sanitised request across SPA navigation', async ({ page }) => {
  const requests = []
  await page.route('https://capture.example.com/**', async route => {
    requests.push(route.request())
    await route.fulfill({ status: 200, body: '1', headers: { 'Access-Control-Allow-Origin': '*' } })
  })
  await page.goto('/?utm_source=apollo&utm_medium=email&utm_campaign=helios_test&email=private@example.com&utm_content=clinical-note#pricing')
  await expect.poll(() => requests.length).toBe(1)
  const request = requests[0]
  expect(request.headers().referer).toBeUndefined()
  expect(request.headers().cookie).toBeUndefined()
  expect(request.postDataJSON()).toEqual({ api_key: 'test-only', event: '$pageview', distinct_id: expect.any(String),
    properties: { $pathname: '/', $process_person_profile: false, $geoip_disable: true,
      utm_source: 'apollo', utm_medium: 'email', utm_campaign: 'helios_test' } })
  await page.evaluate(() => scrollTo(0, 0))
  await page.getByRole('link', { name: 'Sign in', exact: true }).first().click()
  await expect(page).toHaveURL(/sign-in/)
  await page.getByRole('link', { name: /Helios home/ }).first().click()
  await expect(page).toHaveURL(/\/$/)
  await page.waitForTimeout(500)
  expect(requests).toHaveLength(1)
})

test('sign-in and authenticated workspace send no PostHog traffic', async ({ page }) => {
  const requests = []
  await page.route('https://capture.example.com/**', route => { requests.push(route.request()); return route.abort() })
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  await page.addInitScript(() => {
    window.rejections = []
    window.addEventListener('unhandledrejection', event => window.rejections.push(String(event.reason)))
  })
  const userId = '11111111-1111-4111-8111-111111111111'
  const email = 'therapist@example.com'
  const now = Math.floor(Date.now() / 1000)
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const token = [encode({ alg: 'HS256', typ: 'JWT' }), encode({ aud: 'authenticated', exp: now + 3600, iat: now, sub: userId, email, role: 'authenticated' }), 'test-signature'].join('.')
  await page.route('**/auth/v1/token*', route => route.fulfill({ json: { access_token: token, token_type: 'bearer', expires_in: 3600, refresh_token: 'test-refresh', user: { id: userId, email, role: 'authenticated', aud: 'authenticated' } } }))
  await page.route('**/auth/v1/user', route => route.fulfill({ json: { id: userId, email } }))
  await page.route('**/rest/v1/**', route => route.fulfill({ json: [] }))
  await page.route('**/rest/v1/profiles*', route => route.fulfill({ json: { id: userId, role: 'therapist', full_name: 'Test Therapist' } }))
  await page.route('**/api/**', route => route.fulfill({ json: {} }))
  await page.route('**/api/billing/status*', route => route.fulfill({ json: { hasWorkspaceAccess: true, subscription: { status: 'trialing' } } }))
  await page.goto('/sign-in?utm_source=apollo&utm_campaign=helios_test')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password').fill('password123')
  await page.locator('form').getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/overview$/)
  await expect(page.getByTestId('workspace-shell')).toBeVisible()
  await page.getByRole('button', { name: 'Quick capture', exact: true }).click()
  await expect(page.getByRole('dialog', { name: 'Quick capture' })).toBeVisible()
  await page.getByRole('button', { name: 'Close quick capture' }).click()
  await page.getByRole('link', { name: 'Clients', exact: true }).first().click()
  await expect(page).toHaveURL(/\/clients$/)
  await page.waitForTimeout(500)
  expect(requests).toHaveLength(0)
  expect([...errors, ...await page.evaluate(() => window.rejections)]).toEqual([])
})

for (const width of [1440, 1121, 390, 320]) {
  test(`landing header follows scroll direction at ${width}px`, async ({page}) => {
    await page.setViewportSize({width, height:800})
    await page.route('https://**/*', route => route.abort())
    await page.goto('/')
    const header = page.locator('.landing-header')
    const brand = header.locator('.brand')
    const tour = header.locator('.tour-link')
    const mobile = width < 1121
    await expect(header).toBeVisible()
    await page.evaluate(() => document.fonts.ready)
    expect(await header.evaluate(el => el.scrollWidth <= innerWidth)).toBe(true)
    const bottom = () => header.evaluate(el => el.getBoundingClientRect().bottom)
    await page.evaluate(() => scrollTo(0, 900))
    await expect.poll(bottom).toBeLessThanOrEqual(0)
    await page.evaluate(() => scrollBy(0, -20))
    await expect.poll(() => header.evaluate(el => el.getBoundingClientRect().top)).toBe(0)
    if (mobile) {
      await header.getByRole('button', {name:'Menu'}).click()
      await page.evaluate(() => scrollBy(0, 150))
      await expect(header.locator('.header-cta')).toBeInViewport()
    }
    await header.locator('.pricing-nav-link').click()
    await expect(page.locator('#pricing-cta')).toBeInViewport()
    await page.evaluate(() => scrollBy(0, -20))
    await expect(brand).toBeInViewport()
    await brand.click()
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
    await tour.click()
    await expect(page.locator('#tour video')).toBeInViewport()
    await expect.poll(() => page.locator('#tour video').evaluate(el => !el.paused)).toBe(true)
    await page.emulateMedia({reducedMotion:'reduce'})
    await brand.focus()
    await expect(brand).toBeInViewport()
    await brand.press('Enter')
    await expect.poll(() => page.evaluate(() => scrollY)).toBe(0)
  })
}
