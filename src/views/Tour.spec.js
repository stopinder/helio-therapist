import { mount } from '@vue/test-utils'
import { expect, it, vi } from 'vitest'
import Tour from './Tour.vue'

vi.mock('../components/PublicPageShell.vue', () => ({ default: { template: '<slot />' } }))

it.each([0, 4])('retains the first selection through startup at readyState %i', async readyState => {
  const wrapper = mount(Tour, { global: { stubs: { RouterLink: true } } })
  const player = wrapper.get('video')
  const video = player.element
  const play = vi.fn().mockResolvedValue()
  Object.defineProperties(video, {
    play: { value: play },
    readyState: { value: readyState, writable: true },
    currentTime: { value: 0, writable: true },
    paused: { value: false },
    seeking: { value: false },
    seekable: { value: { length: 1, end: () => 120 } }
  })
  await wrapper.findAll('button').find(b => b.text() === 'Supervision').trigger('click')
  expect(play).toHaveBeenCalledTimes(1)
  if (!readyState) expect(video.src).toContain('#t=106.92')
  else expect(video.currentTime).toBe(106.92)
  video.readyState = 4
  video.currentTime = 0
  await player.trigger('playing')
  expect(video.currentTime).toBe(106.92)
  video.currentTime = 107.3
  await player.trigger('timeupdate')
  video.currentTime = 12
  await player.trigger('timeupdate')
  expect(video.currentTime).toBe(12)
  wrapper.unmount()
})
