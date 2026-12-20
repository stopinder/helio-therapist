import { mount, flushPromises } from '@vue/test-utils'
import { it, expect, vi } from 'vitest'
import Journal from '../JournalPatterns.vue'
import { authenticatedFetch } from '../../../lib/api.js'
import { writing } from '../../../../scripts/qa/daniel-journal.js'
vi.mock('../../../lib/api.js', () => ({ authenticatedFetch: vi.fn() }))
it('requires fresh consent for the exact selection, redacts the preview and discards results', async () => {
  const rows = writing
    .map((body, id) => ({
      body:
        'Reflect on my practice · date\nWhat happened in me?\nEmotion\nDaniel Reed ' +
        body,
      clients: { display_name: 'Daniel Reed' },
      id: String(id + 1),
    }))
    .reverse()
  const w = mount(Journal, { props: { rows, label: (r) => 'Entry ' + r.id } })
  await w.get('button').trigger('click')
  const select = (i) => w.findAll('input')[i]
  const consent = () => select(5)
  await select(0).setValue(true)
  await select(1).setValue(true)
  expect(w.get('textarea').element.value).toBe('[client] ' + writing[3])
  expect(consent().element.checked).toBe(false)
  await consent().setValue(true)
  await select(2).setValue(true)
  expect(consent().element.checked).toBe(false)
  await consent().setValue(true)
  await w.get('textarea').setValue('Only my reviewed paragraph')
  expect(consent().element.checked).toBe(false)
  expect(authenticatedFetch).not.toHaveBeenCalled()
  authenticatedFetch.mockResolvedValue({
    ok: true,
    json: async () => ({
      data: {
        patterns: [
          { pattern: 'Test pattern', evidence: [{ entry: 2, quote: 'test' }] },
        ],
      },
    }),
  })
  await consent().setValue(true)
  await w.get('button.button-primary').trigger('click')
  await flushPromises()
  expect(authenticatedFetch).toHaveBeenCalledTimes(1)
  const payload = JSON.parse(authenticatedFetch.mock.calls[0][1].body)
  expect(payload.consent).toBe(true)
  expect(payload.entries.map((e) => e.text)).toEqual([
    'Only my reviewed paragraph',
    '[client] ' + writing[3],
    '[client] ' + writing[4],
  ])
  expect(w.text()).toContain('Test pattern')
  expect(consent().element.checked).toBe(false)
  expect(w.get('button.button-primary').element.disabled).toBe(true)
  await w.findAll('button').at(-1).trigger('click')
  expect(w.text()).not.toContain('Test pattern')
  expect(rows[2].body).toContain(writing[2])
})
