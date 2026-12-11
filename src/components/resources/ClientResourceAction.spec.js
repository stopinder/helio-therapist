import { flushPromises, mount } from '@vue/test-utils'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import ClientResourceAction from './ClientResourceAction.vue'
import { authenticatedFetch } from '../../lib/api.js'

vi.mock('../../lib/api.js', () => ({ authenticatedFetch: vi.fn() }))
vi.mock('../../lib/documentProfile.js', () => ({ getDocumentProfile: vi.fn(async () => ({ fullName: 'Robert' })) }))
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

  it('copies the complete invitation for a sample address without emailing', async () => {
    const writeText = vi.fn(async () => {})
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } })
    try {
      authenticatedFetch.mockResolvedValueOnce(result({ activated: true }))
      wrapper = mount(ClientResourceAction, {
        props: { client: { ...client, email: 'sample@example.invalid' }, resource: { title: 'PHQ-9', assignmentId: 'assignment' } },
        global: { stubs: { teleport: true } }
      })
      await wrapper.get('form').trigger('submit')
      await flushPromises()
      expect(wrapper.find('button[type="submit"]').exists()).toBe(false)
      await wrapper.findAll('button').find(button => button.text() === 'Copy message').trigger('click')
      expect(writeText.mock.calls[0][0]).toMatch(/Subject: Before our next session[\s\S]*short questionnaire[\s\S]*Robert[\s\S]*complete\?token=/)
      expect(authenticatedFetch).toHaveBeenCalledTimes(1)
    } finally {
      if (original) Object.defineProperty(navigator, 'clipboard', original)
      else delete navigator.clipboard
    }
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
    expect(authenticatedFetch).toHaveBeenCalledTimes(1)
    expect(wrapper.text()).toContain('Prepare message')
    await wrapper.get('textarea').setValue('Hi, here is the exercise we discussed. Best, Robert')
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(wrapper.text()).toContain('Email unavailable')
    expect(wrapper.get('textarea').element.value).toContain('the exercise we discussed')

    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(authenticatedFetch.mock.calls.map(([url]) => url)).toEqual([
      '/api/resource-assignments', '/api/resource-delivery', '/api/resource-delivery'
    ])
    const activation = JSON.parse(authenticatedFetch.mock.calls[0][1].body)
    const delivery = JSON.parse(authenticatedFetch.mock.calls[2][1].body)
    expect(delivery).toMatchObject({ subject: 'Before our next session', message: 'Hi, here is the exercise we discussed. Best, Robert', clientId: 'client', expectedEmail: client.email, items: [{ assignmentId: 'assignment', token: activation.token }] })
    expect(wrapper.text()).toContain('Sent securely to client@example.test.')
  })
})
