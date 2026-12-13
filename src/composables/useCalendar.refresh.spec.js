import { expect, it, vi } from 'vitest'
import { useCalendar } from './useCalendar'
import { listClients } from '../lib/clients'
import { authenticatedFetch } from '../lib/api'

vi.mock('../lib/sessions', () => ({ listSessions: async () => [] }))
vi.mock('../lib/appointments', () => ({ listScheduledAppointments: async () => [] }))
vi.mock('../lib/clients', () => ({ listClients: vi.fn() }))
vi.mock('../lib/api', () => ({ authenticatedFetch: vi.fn() }))
const response = data => ({ok:true, json:async () => data})

it('keeps the most recent refresh when an earlier request finishes late', async () => {
  const calendar = useCalendar()
  const pending = Promise.withResolvers()
  listClients.mockReturnValueOnce(pending.promise).mockResolvedValueOnce([{id:'current'}])
  authenticatedFetch.mockResolvedValue(response({connected:false}))
  const earlier = calendar.loadData()
  await calendar.loadData()
  pending.resolve([{id:'old'}])
  await earlier
  expect(calendar.clients.value[0].id).toBe('current')
  expect(calendar.googleLoading.value).toBe(false)
})

it('loads one external range and avoids linking a duplicate display name', async () => {
  const calendar = useCalendar()
  listClients.mockResolvedValue([{id:'a', display_name:'Example'}, {id:'b',display_name:'Example'}])
  authenticatedFetch.mockClear().mockResolvedValueOnce(response({connected:true})).mockResolvedValueOnce(response({
    events:[{id:'one',summary:'Example',start:'2026-03-01T10:00Z',end:'2026-03-01T11:00Z'}]
  }))
  await calendar.loadData({start:'2026-03-01',end:'2026-03-07'})
  expect(authenticatedFetch).toHaveBeenCalledTimes(2)
  expect(calendar.normalizedEvents.value[0].clientId).toBeNull()
})

it('distinguishes a failure from an empty practice and clears the error on retry', async () => {
  const calendar = useCalendar()
  listClients.mockRejectedValueOnce(new Error()).mockResolvedValueOnce([])
  authenticatedFetch.mockResolvedValue(response({connected:false}))
  await calendar.loadData()
  expect(calendar.error.value).toBeTruthy()
  await calendar.loadData()
  expect(calendar.error.value).toBeNull()
})
