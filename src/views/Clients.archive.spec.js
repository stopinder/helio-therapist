import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, expect, it, vi } from 'vitest'
import Clients from './Clients.vue'

const mocks = vi.hoisted(() => ({
  appointments: vi.fn(),
  route: { value: { query: {} } },
  replace: vi.fn(),
  list: vi.fn(),
  archive: vi.fn(),
  push: vi.fn()
}))
vi.mock('vue-router', () => ({ useRouter: () => ({ push: mocks.push, currentRoute: mocks.route, replace: mocks.replace }) }))
vi.mock('../lib/clients.js', () => ({
  listClients: mocks.list,
  setClientArchived: mocks.archive,
  listUpcomingClientAppointments: mocks.appointments,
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
  mocks.appointments.mockResolvedValue([])
  mocks.route.value.query = {}
  mocks.list.mockResolvedValue([{ ...client }])
  mocks.archive.mockImplementation(async ({ archived }) => ({ ...client, archived }))
})

it('archives from the row in one click and restores with Undo without opening the workspace', async () => {
  const page = mount(Clients)
  await flushPromises()
  await clickButton(page, 'Archive Fictional client')
  expect(mocks.archive).toHaveBeenCalledWith({ clientId: client.id, archived: true })
  expect(page.get('[role="status"]').text()).toContain('Fictional client archived.')
  expect(page.get('button[aria-label="Restore Fictional client"]').exists()).toBe(true)
  expect(page.get('tr[role="link"]').text()).toContain('Archived')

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
  expect(page.get('[role="alert"]').text()).toContain('This client has an open session')
  expect(page.find('button[aria-label="Archive anyway"]').exists()).toBe(true)
})

it('distinguishes same-name clients by row and shows the blocked archive on the affected row', async () => {
  mocks.list.mockResolvedValue([{ ...client }, { ...client, id: 'client-two', reference: 'M' }])
  mocks.archive.mockResolvedValueOnce({ ...client, archived: true })
    .mockRejectedValueOnce(Object.assign(new Error('Open session'), { code: 'CLIENT_HAS_OPEN_SESSION' }))
  const page = mount(Clients)
  await flushPromises()
  await page.findAll('tr[role="link"]')[0].get('button').trigger('click')
  await flushPromises()
  await page.findAll('tr[role="link"]')[1].get('button').trigger('click')
  await flushPromises()
  expect(mocks.archive.mock.calls).toEqual([
    [{ clientId: 'client-one', archived: true }],
    [{ clientId: 'client-two', archived: true }]
  ])
  expect(page.findAll('tr[role="link"]')[1].get('[role="alert"]').text()).toContain('open session')
})

it('opens the linked session or explicitly archives while preserving the session', async () => {
  mocks.archive.mockRejectedValueOnce(Object.assign(new Error('Open session'), {
    code: 'CLIENT_HAS_OPEN_SESSION', sessionId: 'session-one'
  }))
  const page = mount(Clients)
  await flushPromises()
  await clickButton(page, 'Archive Fictional client')
  await page.findAll('button').find(button => button.text() === 'Open session').trigger('click')
  expect(mocks.push).toHaveBeenCalledWith({
    name: 'SessionWorkspace', params: { clientId: client.id, sessionId: 'session-one' }
  })
  await clickButton(page, 'Archive anyway')
  expect(mocks.archive).toHaveBeenLastCalledWith({ clientId: client.id, archived: true, allowOpenSession: true })
  expect(page.get('[role="status"]').text()).toContain('archived')
})

it('keeps the directory available when appointments fail and supports retry', async () => {
  mocks.appointments.mockRejectedValueOnce(new Error())
  const page = mount(Clients)
  await flushPromises()
  expect(page.text()).toContain(client.display_name)
  expect(page.text()).toContain('Unavailable')
  await page.get('[role="alert"] button').trigger('click')
  await flushPromises()
  expect(page.text()).toContain('Not scheduled')
})

it('opens the first client form once without submitting it', async () => {
  mocks.route.value.query = {start:'new'}
  mocks.list.mockResolvedValueOnce([])
  const page = mount(Clients, {global:{stubs:{AddClientModal:true}}})
  await flushPromises()
  expect(page.findComponent({name:'AddClientModal'}).exists()).toBe(true)
  expect(mocks.replace).toHaveBeenCalledWith({query:{}})
})
