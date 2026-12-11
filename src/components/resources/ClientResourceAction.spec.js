import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ClientResourceAction from './ClientResourceAction.vue'
import { authenticatedFetch } from '../../lib/api.js'

vi.mock('../../lib/api.js', () => ({ authenticatedFetch: vi.fn() }))
vi.mock('../../lib/clients.js', () => ({
  listClients: vi.fn(async () => [{ id: 'client', name: 'Sample client', email: 'client@example.test' }])
}))

const resource = { title: 'PHQ-9', version: { id: 'resource-version' } }
const client = { id: 'client', name: 'Sample client', email: 'client@example.test' }
const result = body => ({ ok: true, json: async () => body })
let wrapper

beforeEach(() => {
  vi.resetAllMocks()
  if (!HTMLDialogElement.prototype.showModal) HTMLDialogElement.prototype.showModal = function () { this.open = true }
})

afterEach(() => wrapper?.unmount())

describe('client resource actions', () => {
  it('creates an assignment without generating or emailing a completion link', async () => {
    authenticatedFetch.mockResolvedValueOnce(result({ assignments: [{ id: 'assignment' }] }))
    wrapper = mount(ClientResourceAction, { props: { resource, assignOnly: true }, global: { stubs: { teleport: true } } })
    await flushPromises()
    await wrapper.get('select').setValue('client')
    await wrapper.get('form').trigger('submit')
    await flushPromises()

    expect(authenticatedFetch).toHaveBeenCalledTimes(1)
    expect(JSON.parse(authenticatedFetch.mock.calls[0][1].body)).toMatchObject({
      clientId: 'client', assignOnly: true, resourceVersionIds: ['resource-version']
    })
    expect(wrapper.text()).toContain('Assigned to Sample client.')
  })

  it('retries email for an existing assignment with the same secure token', async () => {
    authenticatedFetch
      .mockResolvedValueOnce(result({ activated: true }))
      .mockResolvedValueOnce({ ok: false, json: async () => ({ error: 'Email unavailable' }) })
      .mockResolvedValueOnce(result({ email: client.email }))
    wrapper = mount(ClientResourceAction, {
      props: { client, resource: { title: 'PHQ-9', assignmentId: 'assignment' } },
      global: { stubs: { teleport: true } }
    })
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Email unavailable')

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(authenticatedFetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/resource-assignments', '/api/resource-delivery', '/api/resource-delivery'
    ])
    const activation = JSON.parse(authenticatedFetch.mock.calls[0][1].body)
    const delivery = JSON.parse(authenticatedFetch.mock.calls[2][1].body)
    expect(delivery).toEqual({ clientId: 'client', expectedEmail: client.email, items: [{ assignmentId: 'assignment', token: activation.token }] })
    expect(wrapper.text()).toContain('Sent securely to client@example.test.')
  })
})
