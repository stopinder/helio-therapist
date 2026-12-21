// @vitest-environment happy-dom
import { mount } from '@vue/test-utils'
import { it, expect, vi, afterEach } from 'vitest'
import LiveDraft from './LiveDraft.vue'

afterEach(() => vi.unstubAllGlobals())
it.each([true, false])('allows instant reading with reduced motion %s', async matches => {
  vi.stubGlobal('matchMedia', () => ({ matches }))
  const draft = mount(LiveDraft, { props: { text: 'Daniel suggested coffee.' } })
  expect(draft.find('button').exists()).toBe(!matches)
  if (!matches) await draft.get('button').trigger('click')
  await draft.setProps({ text: 'Daniel suggested coffee.\n\nTwenty minutes, maybe.' })
  expect(draft.get('[tabindex]').text()).toBe('Daniel suggested coffee.\n\nTwenty minutes, maybe.')
  draft.unmount()
})
