import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi } from 'vitest'
import C from '../ReflectiveConversation.vue'
import { authenticatedFetch } from '../../../lib/api.js'
import { createQuickReflection } from '../../../lib/reflections.js'
vi.mock('../../../lib/api.js', () => ({ authenticatedFetch: vi.fn() }))
vi.mock('../../../lib/reflections.js', () => ({
  createQuickReflection: vi.fn(),
}))
vi.mock('../../ui/WhisperMicButton.vue', () => ({
  default: { template: '<span />' },
}))
it('keeps quiet writing local, reviews each turn and saves only therapist writing', async () => {
  const w = mount(C, {
    props: {
      rows: [{ body: 'Earlier private text', created_at: '2026-10-10' }],
      client: 'daniel',
    },
  })
  const click = async (name) => {
    await w
      .findAll('button')
      .find((b) => b.text() === name)
      .trigger('click')
    await flushPromises()
  }
  await w.get('textarea').setValue('private original')
  await click('Stay with this')
  expect(w.text()).not.toContain('Explore with AI')
  await click('Return to reflection')
  await click('Explore with AI')
  expect(authenticatedFetch).not.toHaveBeenCalled()
  await w.findAll('textarea').at(-1).setValue('edited')
  await w.get('input').setValue(true)
  authenticatedFetch.mockResolvedValue({
    ok: true,
    json: async () => ({ data: { reply: 'What stayed with you?' } }),
  })
  await click('Send for one reply')
  const sent = JSON.parse(authenticatedFetch.mock.calls[0][1].body)
  expect(sent.writing).toBe('edited')
  expect(sent.context).toBe('')
  await w.get('textarea').setValue('second')
  await click('Explore with AI')
  expect(w.findAll('input').at(-1).element.checked).toBe(false)
  await click('Back to writing')
  createQuickReflection.mockResolvedValue({ id: 'new' })
  await click('Save my words privately')
  expect(createQuickReflection).toHaveBeenCalledWith({
    clientId: 'daniel',
    body: 'private original\n\nsecond',
  })
})
