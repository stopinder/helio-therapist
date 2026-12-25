import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { nextTimedAppointment } from '../src/lib/nextAppointment.js'

const shell = await readFile(new URL('../src/layouts/AppShell.vue', import.meta.url), 'utf8')
const header = await readFile(new URL('../src/components/shell/AppHeader.vue', import.meta.url), 'utf8')

test('global header shows compact appointment context', () => {
  assert.match(header, /data-testid="global-appointment-clock"/)
  assert.match(header, /data-testid="global-current-clock"/)
  assert.match(header, /Current local time:.*currentTimeLabel/)
  assert.match(header, /nextAppointmentTimeLabel/)
  assert.match(header, /nextAppointmentCountdownLabel/)
  assert.match(header, /No appointment scheduled/)
  assert.match(shell, /weekday: 'short'/)
})

test('global appointment clock loads Helios and Google timed events', () => {
  assert.match(shell, /nextTimedAppointment/)
  assert.match(shell, /\/api\/google\/status/)
  assert.match(shell, /\/api\/google\/events/)
  assert.match(shell, /appointments\.value/)
  assert.match(shell, /googleEvents\.value/)
})

test('sample appointments do not create a false global appointment', () => {
  const now = new Date('2026-08-23T10:00:00Z')
  const result = nextTimedAppointment({
    now,
    appointments: [{
      id: 'sample-appointment',
      status: 'scheduled',
      starts_at: '2026-08-23T11:00:00Z',
      clients: { reference: 'SAMPLE-001' }
    }]
  })
  assert.equal(result, null)
})

test('a real Helios appointment remains eligible even without integration ids', () => {
  const now = new Date('2026-08-23T10:00:00Z')
  const result = nextTimedAppointment({
    now,
    appointments: [{
      id: 'real',
      status: 'scheduled',
      starts_at: '2026-08-23T11:00:00Z',
      clients: { reference: null }
    }]
  })
  assert.equal(result?.appointment?.id, 'real')
})

test('Join remains visible but is enabled only for a joinable Helios appointment', () => {
  assert.match(shell, /canJoinNextAppointment/)
  assert.match(header, /:disabled="!canJoinNextAppointment\s*\|\|\s*joiningNextAppointment"/)
  assert.match(header, /Join/)
  assert.match(shell, /createOrResumeSession/)
  assert.match(shell, /\/api\/zoom\/join-appointment/)
})

test('global clock highlights an appointment only within the final 15 minutes', () => {
  assert.match(shell, /minutesUntilNextAppointment/)
  assert.match(shell, /<=\s*15/)
  assert.match(header, /:data-appointment-status="appointmentStatus"/)
})

test('clock and appointment data refresh while the shell is mounted', () => {
  assert.match(shell, /setInterval/)
  assert.match(shell, /refreshAppointments/)
  assert.match(shell, /visibilitychange/)
  assert.match(shell, /clearInterval/)
})

test('the toolbar uses compact controls and an icon-only Quick Capture button', () => {
  const compactControls = header.match(/h-9/g) || []
  assert.ok(compactControls.length >= 3, 'Ask Helios, Schedule and Join should all use h-9')
  assert.match(header, /h-8 w-8[^>]+title="Quick capture"[^>]+>[\s\S]*?<FilePenLine/)
})


test('Reflect routes do not repeat page context in the global header', () => {
  assert.match(header, /v-if="showPageName"/)
  assert.match(header, /!props\.routePath\.startsWith\('\/supervision'\)/)
})
