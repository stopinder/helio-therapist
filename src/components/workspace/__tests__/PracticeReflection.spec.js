import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi, beforeEach } from 'vitest'
import Practice from '../PracticeReflection.vue'
import { authenticatedFetch } from '../../../lib/api.js'
import {
  createQuickReflection,
  setReflectionSupervisionSelection,
} from '../../../lib/reflections.js'
vi.mock('../../../lib/api.js', () => ({ authenticatedFetch: vi.fn() }))
vi.mock('../../../lib/reflections.js', () => ({
  createQuickReflection: vi.fn(),
  setReflectionSupervisionSelection: vi.fn(),
}))
vi.mock('../../ui/WhisperMicButton.vue', () => ({
  default: { template: '<span />' },
}))
beforeEach(() => vi.clearAllMocks())
const sessions = [1, 2, 3].map((id) => ({ id, startedAt: '2026-04-0' + id }))
async function open(single = false, blocked = false) {
  const w = mount(Practice, {
    props: {
      clientId: 'client',
      sessions: single
        ? [{ ...sessions[0], reviewTranscriptId: blocked }]
        : sessions,
      single,
    },
  })
  w.element.open = true
  await w.trigger('toggle')
  return w
}
const btn = (w, t) => w.findAll('button').find((b) => b.text() === t)
it('keeps unsent writing private and adds to supervision only by request', async () => {
  const w = await open(true)
  authenticatedFetch.mockResolvedValue({
    ok: true,
    json: async () => ({
      success: true,
      data: {
        evidence: [{ source: 1, date: '2026-04-01', fragment: 'excerpt' }],
        noticed: 'Was I rushing?', supervision: 'What did I hear?',
      },
    }),
  })
  await w.get('textarea').setValue('private diary')
  await btn(w, 'Explore this session').trigger('click')
  await flushPromises()
  expect(JSON.parse(authenticatedFetch.mock.calls[0][1].body)).toEqual({
    mode: 'practice_reflection',
    clientId: 'client',
    sessionIds: [1],
  })
  expect(createQuickReflection).not.toHaveBeenCalled()
  expect(w.findAll('[aria-label^="Add question:"]')).toHaveLength(2)
  await w.get('[aria-label="Add question: Was I rushing?"]').trigger('click')
  createQuickReflection.mockResolvedValue({ id: 'mine' })
  await btn(w, 'Save privately').trigger('click')
  await flushPromises()
  const note = createQuickReflection.mock.calls[0][0]
  expect(note.body).toContain('private diary\n\nWas I rushing?')
  expect(note.body).not.toContain('excerpt')
  expect(note.sessionId).toBeUndefined()
  expect(setReflectionSupervisionSelection).not.toHaveBeenCalled()
  await btn(w, 'Add to supervision').trigger('click')
  await flushPromises()
  expect(setReflectionSupervisionSelection).toHaveBeenCalledWith({
    reflectionId: 'mine',
    included: true,
  })
})
it('only compares explicitly selected sessions', async () => {
  const w = await open()
  const checks = w.findAll('[type=checkbox]')
  await checks[2].setValue(true)
  expect(btn(w, 'Compare sessions').element.disabled).toBe(true)
  await checks[0].setValue(true)
  authenticatedFetch.mockResolvedValue({
    ok: false,
    json: async () => ({ error: { message: 'Review source' } }),
  })
  await btn(w, 'Compare sessions').trigger('click')
  await flushPromises()
  expect(
    JSON.parse(authenticatedFetch.mock.calls[0][1].body).sessionIds,
  ).toEqual([1, 3])
  expect(w.text()).toContain('Review source')
})
it('keeps manual reflection available while review is pending', async () => {
  const w = await open(true, true)
  expect(btn(w, 'Explore this session')).toBeUndefined()
  expect(w.get('textarea').exists()).toBe(true)
})
