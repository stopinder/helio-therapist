import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import Clients from './Clients.vue'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  archive: vi.fn(),
  push: vi.fn()
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push }) }))
vi.mock('../lib/clients.js', () => ({
  listClients: mocks.list,
  setClientArchived: mocks.archive,
  listUpcomingClientAppointments: async () => [],
  createClient: vi.fn()
}))
vi.mock('../lib/sampleWorkspace.js', () => ({
  createSampleWorkspace: vi.fn(),
  isSampleClient: () => false
}))

const client = { id: 'client-one', display_name: 'Fictional client', archived: false }
const clickButton = async (page, label) => {
  await page.get('button[aria-label="' + label + '"]').trigger('click')
  await flushPromises()
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.list.mockResolvedValue([{ ...client }])
  mocks.archive.mockImplementation(async ({ archived }) => ({ ...client, archived }))
})

it('archives from the row in one click and restores with Undo without opening the workspace', async () => {
  const page = mount(Clients)
  await flushPromises()
  await clickButton(page, 'Archive Fictional client')
  expect(mocks.archive).toHaveBeenCalledWith({ clientId: client.id, archived: true })
  expect(page.get('[role="status"]').text()).toContain('Fictional client archived.')
  expect(page.find('button[aria-label="Archive Fictional client"]').exists()).toBe(false)

  await page.findAll('button').find(button => button.text() === 'Undo').trigger('click')
  await flushPromises()
  expect(mocks.archive).toHaveBeenLastCalledWith({ clientId: client.id, archived: false })
  expect(page.find('button[aria-label="Archive Fictional client"]').exists()).toBe(true)
  expect(mocks.push).not.toHaveBeenCalled()
})

it('keeps an active client visible when the archive is blocked by an open session', async () => {
  mocks.archive.mockRejectedValueOnce(Object.assign(new Error('Open session'), { code: 'CLIENT_HAS_OPEN_SESSION' }))
  const page = mount(Clients)
  await flushPromises()
  await clickButton(page, 'Archive Fictional client')
  expect(page.get('[role="alert"]').text()).toContain('Finish the open session')
  expect(page.find('button[aria-label="Archive Fictional client"]').exists()).toBe(true)
})
