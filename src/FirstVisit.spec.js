// @vitest-environment happy-dom
import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi, beforeEach } from 'vitest'
import { createRouter, createMemoryHistory } from 'vue-router'
import { rememberGoogle, takeGoogle } from './lib/authReturn.js'
import AuthGate from './AuthGate.vue'
const x = vi.hoisted(() => ({
  user: { id: 'u' },
  welcome: true,
  google: false,
  oauth: vi.fn(),
  sample: vi.fn(),
}))
vi.mock('./lib/supabase.js', () => ({
  supabase: {
    auth: {
      onAuthStateChange: () => ({
        data: { subscription: { unsubscribe() {} } },
      }),
      getSession: async () => ({
        data: {
          session: x.user ? { access_token: 'test', user: x.user } : null,
        },
      }),
      signInWithOAuth: x.oauth,
    },
    rpc: async () => ({ data: { welcome: x.welcome } }),
  },
}))
vi.mock('./lib/api.js', () => ({ authenticatedFetch: x.sample }))
vi.mock('./lib/transcriptInboxNavigation.js', () => ({
  clearInboxReturnContexts: vi.fn(),
}))
vi.mock('./layouts/AppShell.vue', () => ({
  __esModule: true,
  default: { template: '<div>Dashboard</div>' },
}))
vi.mock('./components/ui/GlobalWhisperFallback.vue', () => ({
  __esModule: true,
  default: { template: '<div />' },
}))
async function setup(path = '/overview') {
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [
      '/',
      '/overview',
      '/clients',
      '/clients/:clientId',
      '/tour',
      '/get-started',
      '/terms',
      '/privacy',
      '/sign-in',
    ].map((path) => ({
      path,
      name: path.includes(':') ? 'ClientWorkspace' : path,
      component: { template: '<div/>' },
      meta: path === '/' ? { public: true } : path === '/sign-in' ? { authEntry: 'signin' } : path === '/get-started' ? { authEntry: 'signup' } : {},
    })),
  })
  await router.push(path)
  vi.stubGlobal('fetch', async () => ({
    ok: true,
    json: async () => ({
      hasWorkspaceAccess: true,
      external: { google: x.google },
    }),
  }))
  const w = mount(AuthGate, { global: { plugins: [router] } })
  await flushPromises()
  return { w, router }
}
beforeEach(() => {
  takeGoogle()
  x.user = { id: 'u' }
  x.welcome = true
  x.google = false
  x.sample.mockReset()
})
it('existing account goes to dashboard', async () => {
  x.welcome = false
  const { w } = await setup()
  expect(w.text()).toContain('Dashboard')
})
it('skip goes to dashboard', async () => {
  const { w } = await setup()
  await w
    .findAll('button')
    .find((b) => b.text().includes('Skip'))
    .trigger('click')
  await flushPromises()
  expect(w.text()).toContain('Dashboard')
})
it('direct sample and retry', async () => {
  const { w, router } = await setup()
  expect(w.text()).toContain('Welcome to Helios')
  x.sample.mockRejectedValueOnce(Error())
  await w.find('button').trigger('click')
  await flushPromises()
  expect(w.text()).toContain('Try again')
  x.sample.mockResolvedValueOnce({
    ok: true,
    json: async () => ({
      success: true,
      data: { danielId: 'example', danielWorkedExampleReady: true },
    }),
  })
  await w.find('button').trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.path).toBe('/clients/example')
})
it('new client shortcut', async () => {
  const { w, router } = await setup()
  await w.findAll('button')[1].trigger('click')
  await flushPromises()
  expect(router.currentRoute.value.fullPath).toBe('/clients?start=new')
})
it.each([true, false])('Google availability %s', async (enabled) => {
  x.user = null
  x.google = enabled
  const { w } = await setup('/get-started')
  expect(w.text().includes('Continue with Google')).toBe(enabled)
  if (enabled) {
    x.oauth.mockResolvedValue({})
    await w
      .findAll('button')
      .find((b) => b.text().includes('Google'))
      .trigger('click')
    expect(x.oauth).toHaveBeenCalledWith(
      expect.objectContaining({ provider: 'google' }),
    )
  }
})

it('restores a Google destination after Supabase strips the homepage hash', async () => {
  rememberGoogle('/clients')
  const {router} = await setup('/')
  expect(router.currentRoute.value.fullPath).toBe('/clients')
  expect(takeGoogle()).toBe('')
})
it.each(['/#access_token=example', '/sign-in'])('opens overview after a valid return to %s', async path => {
  const {router} = await setup(path)
  expect(router.currentRoute.value.fullPath).toBe('/overview')
})
it('keeps ordinary visits public even with a session', async () => {
  const {router} = await setup('/')
  expect(router.currentRoute.value.fullPath).toBe('/')
})
it('keeps password resets separate', async () => {
  rememberGoogle('/clients')
  const {w} = await setup('/#type=recovery&access_token=example')
  expect(w.text()).toContain('Choose a new password')
})
it('shows retry for cancelled sign-in and clears the callback URL', async () => {
  x.user = null
  const {w,router} = await setup('/#error=access_denied')
  expect(router.currentRoute.value.fullPath).toBe('/sign-in')
  expect(w.text()).toContain('Sign-in did not finish')
})
