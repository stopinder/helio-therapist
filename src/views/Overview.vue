<template>
  <div class="workspace-page space-y-6">
    <GreetingHeader :eyebrow="eyebrow" :phrase="phrase" :display-name="therapistDisplayName" :supporting="scheduleStatus || supportingInformation" />

    <SurfaceCard v-if="!loading && !scheduleError && isNewWorkspace" class="border-accent/15 bg-accent/5">
      <p class="type-eyebrow text-ink-muted">Getting started</p>
      <h2 class="mt-2 type-body-medium text-ink">Explore a sample session or add your first client</h2>
      <p class="mt-1.5 type-ui text-ink-secondary max-w-2xl">See how a fictional session becomes a reviewed note. No connections or real client details needed.</p>
      <div class="mt-4 flex flex-wrap gap-2"><AppButton variant="primary" :disabled="preparing" @click="explore">{{ preparing ? 'Preparing…' : 'Explore sample practice' }}</AppButton><AppButton to="/clients?start=new">Add first client</AppButton><AppButton to="/tour">Watch the two-minute tour</AppButton><AppButton to="/settings#subscription">Plan options</AppButton></div>
      <p v-if="sampleError" role="alert">Couldn’t open the example. <router-link to="/clients" class="underline">Open Clients</router-link></p>
    </SurfaceCard>

    <router-link v-if="sampleIds.length" class="inline-flex text-action-link underline" to="/clients?practice=sample">Return to sample practice</router-link>

    <!-- Importing Zoom notes is a frequent entry point: keep it above the schedule, not below the fold. -->
    <section aria-label="Zoom imports" class="space-y-2">
      <SurfaceCard tone="base" compact class="border-accent/20 bg-accent/5">
              <div class="flex items-center justify-between gap-4">
                <div>
                  <div class="flex items-center gap-2 type-ui font-semibold text-ink">
                    <svg aria-hidden="true" class="h-4 w-4 shrink-0 text-accent" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M20 7v5h-5" />
                      <path d="M4 17v-5h5" />
                      <path d="M6.1 9a7 7 0 0 1 11.5-2.6L20 9" />
                      <path d="M17.9 15a7 7 0 0 1-11.5 2.6L4 15" />
                    </svg>
                    <span>Zoom notes</span>
                  </div>
                  <div class="type-metadata text-ink-muted mt-1">
                    <div v-if="isCheckingZoom" class="mt-2 flex items-start gap-2" role="status" aria-live="polite">
                      <span class="mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 border-action-primary border-t-transparent animate-spin" aria-hidden="true"></span>
                      <span class="italic">Checking Zoom for new notes… This can take up to a minute.</span>
                    </div>
                    <div v-else-if="zoomImportResult?.success" class="flex flex-col gap-1">
                      <span>{{ zoomImportResult.count }} note{{ zoomImportResult.count === 1 ? '' : 's' }} imported.</span>
                      <div v-if="zoomImportResult.count === 1" class="flex">
                        <router-link v-if="zoomImportResult.imports[0].matched" :to="{ name: 'SessionWorkspace', params: { clientId: zoomImportResult.imports[0].clientId, sessionId: zoomImportResult.imports[0].sessionId } }" class="text-action-link hover:underline">Open session →</router-link>
                        <router-link v-else :to="`/transcripts?transcript=${zoomImportResult.imports[0].transcriptId}`" class="text-action-link hover:underline">View transcript →</router-link>
                      </div>
                      <router-link v-else-if="zoomImportResult.count > 1" to="/transcripts" class="text-action-link hover:underline">Review imported notes →</router-link>
                    </div>
                    <span v-else-if="zoomImportResult?.error" class="text-state-danger">{{ zoomImportResult.error }}. </span>
                    <span v-else>Import notes from recent Zoom meetings.</span>
                  </div>
                </div>
                <div class="flex flex-wrap items-center gap-3">
                  <router-link to="/transcripts" class="type-ui font-medium text-action-link hover:underline">Transcript Inbox</router-link>
                  <AppButton variant="primary" :disabled="isCheckingZoom" :aria-busy="isCheckingZoom" @click="checkZoomNotes">
                    {{ isCheckingZoom ? 'Checking…' : 'Check for new notes' }}
                  </AppButton>
                </div>
              </div>
            </SurfaceCard>
    </section>
    <TodayPayments />

    <div class="grid grid-cols-1 lg:grid-cols-3 gap-8 lg:gap-9 items-start">
      <section class="lg:col-span-2 space-y-4">
        <SectionHeader title="Today’s schedule"><template #action><router-link to="/calendar" class="type-ui text-action-link hover:text-action-link-hover underline-offset-4 hover:underline">View calendar →</router-link></template></SectionHeader>
        <p v-if="googleError && !scheduleError" role="alert" class="type-ui text-ink-secondary">
          Google Calendar may be incomplete.
          <router-link v-if="googleError === 'RECONNECT_REQUIRED'" to="/settings" class="underline">Reconnect in Settings</router-link>
          <button v-else class="underline" @click="loadData()">Retry sync</button>
        </p>
        <SurfaceCard v-if="scheduleError" role="alert">{{ scheduleError }} <AppButton @click="loadData()">Retry schedule</AppButton></SurfaceCard>
        <SurfaceCard v-else-if="loading || (googleLoading && !todayEvents.length)" compact class="text-center"><p class="type-body text-ink-muted animate-pulse">Loading schedule...</p></SurfaceCard>
        <SurfaceCard v-else-if="todayEvents.length === 0 && !googleError" class="text-center"><p class="type-body text-ink-muted">{{ isNewWorkspace ? 'Your schedule will appear here once you add clients and appointments.' : 'No appointments scheduled for today.' }}</p></SurfaceCard>
        <div v-else class="space-y-2.5">
          <SurfaceCard v-for="event in todayEvents" :key="event.id" compact class="flex flex-wrap md:flex-nowrap items-center justify-between gap-4 group">
            <div class="flex items-center gap-4 min-w-0"><div class="w-[4.25rem] shrink-0 pr-4 border-r border-border-muted"><div class="type-body-medium text-ink">{{ formatTime(event.start) }}</div><div v-if="event.allDay || event.end > event.start" class="type-metadata text-ink-muted mt-1">{{ event.allDay ? "All day" : Math.round((event.end - event.start) / 60000) + " min" }}</div></div><div class="min-w-0"><div class="type-body-medium text-ink truncate">{{ event.clientName }}</div><div class="type-ui text-ink-secondary mt-0.5">{{ event.type }}</div><StatusIndicator class="mt-0.5">{{ formatStatus(event.status) }}</StatusIndicator></div></div>
            <div class="flex items-center gap-2 ml-auto"><AppButton v-if="event.clientId" :to="`/clients/${event.clientId}`">Open client</AppButton><AppButton v-if="event.isEligibleForStart" variant="primary" :disabled="startingEventId === event.id" :aria-busy="startingEventId === event.id" @click="startSession(event)">{{ startingEventId === event.id ? 'Opening…' : 'Clinical Workspace' }}</AppButton></div>
            <p v-if="sessionOpenErrorId === event.id" role="alert" class="w-full type-metadata text-state-danger">Couldn’t open the session workspace. Please try again.</p>
          </SurfaceCard>
        </div>
      </section>

      <aside class="space-y-6">
        <section v-if="pendingWork.length || unmatchedCount !== null" class="space-y-3">
          <p class="type-eyebrow text-ink-muted">Continue working</p>
          <div class="space-y-2.5">
            

            <router-link v-if="unmatchedCount > 0" to="/transcripts?filter=unassigned" class="block focus-visible:rounded-panel">
              <SurfaceCard tone="warning" compact class="border-state-warning-subtle/30 bg-state-warning-subtle/10">
                <div class="flex items-center justify-between gap-4">
                  <div>
                    <div class="type-ui font-semibold text-ink">{{ unmatchedCount }} Zoom note{{ unmatchedCount === 1 ? '' : 's' }} need{{ unmatchedCount === 1 ? 's' : '' }} matching</div>
                    <div class="type-metadata text-ink-muted mt-1">Link these to the correct session.</div>
                  </div>
                  <div class="type-ui text-action-link font-medium">Match note</div>
                </div>
              </SurfaceCard>
            </router-link>

            <SurfaceCard v-if="!loading && !scheduleError && pendingWork.length === 0 && unmatchedCount === 0" tone="base" compact class="text-center">
              <p class="type-metadata text-ink-subtle">No pending drafts or reviews.</p>
            </SurfaceCard>
            
            <router-link v-for="item in pendingWork" :key="item.id" :to="item.route" class="block focus-visible:rounded-panel">
              <SurfaceCard compact>
                <div class="type-ui font-semibold text-ink break-words">{{ item.title }}</div>
                <div class="type-metadata text-ink-muted mt-1">{{ item.subtitle }}</div>
              </SurfaceCard>
            </router-link>
          </div>
        </section>
        <section v-if="practiceFocusObservation && !isNewWorkspace" class="space-y-3"><p class="type-eyebrow text-ink-muted">Practice focus</p><SurfaceCard tone="base" compact class="bg-accent/5 border-accent/10"><p class="type-ui leading-6 text-ink-secondary">{{ practiceFocusObservation }}</p></SurfaceCard></section>
        <section class="space-y-3"><p class="type-eyebrow text-ink-muted">Development</p><SurfaceCard tone="base" compact class="bg-reflection border-border-reflection"><div class="type-ui font-semibold text-ink">Supervision prep</div><p class="type-metadata text-ink-muted mt-1">{{ reflectionsCount ? 'Marked for supervision in recent reflections · ' + reflectionsCount : 'Review your reflections before supervision.' }}</p><router-link to="/supervision" class="inline-flex mt-2.5 type-ui text-action-link hover:text-action-link-hover underline-offset-4 hover:underline">Go to supervision →</router-link></SurfaceCard></section>
        <section class="space-y-3"><p class="type-eyebrow text-ink-muted">Recent activity</p><SurfaceCard v-if="recentActivity.length === 0" tone="muted" compact class="text-center"><p class="type-metadata text-ink-subtle">No recent activity to show.</p></SurfaceCard><div v-else class="border-y border-border-muted divide-y divide-border-muted"><component v-for="item in recentActivity" :key="item.id" :is="item.route ? 'router-link' : 'div'" :to="item.route || undefined" class="block py-3 first:pt-2 last:pb-2 group focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-state-focus-ring focus-visible:rounded-control"><div class="type-ui font-medium text-ink group-hover:text-action-link">{{ item.title }}</div><div class="flex flex-wrap items-center gap-x-2 mt-1 type-metadata text-ink-muted"><span v-if="item.detail">{{ item.detail }}</span><span v-if="item.detail" aria-hidden="true">·</span><time :datetime="item.occurredAt.toISOString()">{{ formatActivityTime(item.occurredAt) }}</time></div></component></div></section>
      </aside>
    </div>
    <footer class="pt-5 border-t border-border-muted max-w-3xl"><p class="type-metadata text-ink-subtle leading-relaxed">Showing Helios appointments and completed session history. Google Calendar events appear when connected.</p></footer>
  </div>
</template>

<script setup>
import TodayPayments from '../components/TodayPayments.vue'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { useCalendar } from '../composables/useCalendar'
import { useGreeting } from '../composables/useGreeting'
import { useTherapistIdentity } from '../composables/useTherapistIdentity'
import { getAllPrivateReflections } from '../lib/reflections'
import { createOrResumeSession } from '../lib/sessions.js'
import { buildRecentActivity } from '../lib/activityFeed.js'
import { authenticatedFetch } from '../lib/api.js'
import GreetingHeader from '../components/ui/GreetingHeader.vue'
import SectionHeader from '../components/ui/SectionHeader.vue'
import AppButton from '../components/ui/AppButton.vue'
import SurfaceCard from '../components/ui/SurfaceCard.vue'
import StatusIndicator from '../components/ui/StatusIndicator.vue'

import { exploreDaniel, onboarding } from '../lib/onboarding.js'
const router = useRouter()
const preparing = ref(false), sampleError = ref(false)
async function explore() {
  if (preparing.value) return
  preparing.value = true
  sampleError.value = false
  try { await exploreDaniel(router) }
  catch { sampleError.value = true }
  finally { preparing.value = false }
}
let countRequest = 0
const { error: scheduleError = ref(null), googleLoading = ref(false), googleError = ref(null), loading, todayEvents, loadData, sessions, clients } = useCalendar()
const scheduleStatus = computed(() => {
  if (scheduleError.value) return 'Schedule unavailable'
  if (loading.value || googleLoading.value) return 'Checking your schedule…'
  if (googleError.value) return 'Google Calendar may be incomplete'
  return ''
})
const { displayName, loadTherapistIdentity } = useTherapistIdentity()
const { eyebrow, phrase, therapistDisplayName, supportingInformation } = useGreeting({ displayName, appointmentCount: computed(() => todayEvents.value.length) })
const reflections = ref([]), startingEventId = ref(null), sessionOpenErrorId = ref(null)
const isCheckingZoom = ref(false), zoomImportResult = ref(null), unmatchedCount = ref(null)
const sampleIds = ref([])
const practiceClients = computed(() => clients.value.filter(c => !sampleIds.value.includes(c.id)))
const practiceSessions = computed(() => sessions.value.filter(s => !sampleIds.value.includes(s.clientId)))
const isNewWorkspace = computed(() => clients.value.length === 0 && sessions.value.length === 0)

onMounted(async () => { 
  void onboarding().then(state => { sampleIds.value = state?.samples || [] })
  void loadData()
  void loadTherapistIdentity()
  void updateUnmatchedCount()
  try { reflections.value = await getAllPrivateReflections({ limit: 50 }) } catch (e) { console.error('Failed to load reflections', e) } 
})

async function updateUnmatchedCount() {
  const request = ++countRequest
  unmatchedCount.value = null
  try {
    const response = await authenticatedFetch('/api/zoom/transcripts?count=unassigned')
    if (!response.ok) return
    const { count } = await response.json()
    if (request === countRequest && Number.isSafeInteger(count) && count >= 0) {
      unmatchedCount.value = count
    }
  } catch {
    // Unknown counts stay hidden. A failed check must never imply an empty inbox.
  }
}

async function checkZoomNotes() {
  if (isCheckingZoom.value) return
  isCheckingZoom.value = true
  zoomImportResult.value = null
  try {
    const response = await authenticatedFetch('/api/zoom/reconcile-my-notes', { method: 'POST' })
    const data = await response.json()
    if (response.ok) {
      zoomImportResult.value = { 
        success: true, 
        count: data.imported || 0,
        imports: data.imports || []
      }
      void loadData()
      await updateUnmatchedCount()
    } else {
      zoomImportResult.value = { success: false, error: data.error || 'Failed to check Zoom notes' }
    }
  } catch (e) {
    zoomImportResult.value = { success: false, error: 'Network error' }
  } finally {
    isCheckingZoom.value = false
  }
}
async function startSession(event) { if (!event?.clientId || startingEventId.value) return; startingEventId.value = event.id; sessionOpenErrorId.value = null; try { const { session } = await createOrResumeSession(event.clientId); await router.push({ name: 'SessionWorkspace', params: { clientId: event.clientId, sessionId: session.id } }) } catch (error) { console.error('Failed to open session workspace from overview:', error); sessionOpenErrorId.value = event.id } finally { startingEventId.value = null } }
function formatTime(date) { return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit' }).format(date) }
function formatStatus(status) { if (!status) return 'Scheduled'; return status.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) }
function formatActivityTime(value) { const date=value instanceof Date?value:new Date(value);const today=new Date();const yesterday=new Date(today);yesterday.setDate(today.getDate()-1);const sameDay=(a,b)=>a.getFullYear()===b.getFullYear()&&a.getMonth()===b.getMonth()&&a.getDate()===b.getDate();const time=new Intl.DateTimeFormat('en-GB',{hour:'2-digit',minute:'2-digit'}).format(date);if(sameDay(date,today))return `Today, ${time}`;if(sameDay(date,yesterday))return `Yesterday, ${time}`;return new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(date) }
const pendingWork = computed(() => {
  const names = new Map(clients.value.map(client => [String(client.id), client.display_name || client.name]))
  return practiceSessions.value.filter(session => session.notesStatus === 'draft').slice(0, 3).map(session => ({
    id: `session-${session.id}`,
    title: names.get(String(session.clientId))?.trim() || 'Client name unavailable',
    subtitle: `Finish session notes · ${new Date(session.startedAt).toLocaleDateString()}`,
    route: `/clients/${session.clientId}/sessions/${session.id}`
  }))
})
const recentActivity = computed(() => buildRecentActivity({ sessions:practiceSessions.value,clients:practiceClients.value,reflections:reflections.value },{limit:5}))
const reflectionsCount = computed(() => reflections.value.filter(r=>r.included_in_supervision).length)
const practiceFocusObservation = computed(() => { if(loading.value || scheduleError.value)return '';if(isNewWorkspace.value)return 'Start by adding a client when you are ready.';const draftNotes=practiceSessions.value.filter(s=>s.notesStatus==='draft').length;if(draftNotes>0)return `${draftNotes} session note${draftNotes===1?'':'s'} remain${draftNotes===1?'s':''} in draft.`;const pendingReflections=reflections.value.filter(r=>r.included_in_supervision).length;if(pendingReflections>0)return `${pendingReflections} reflection${pendingReflections===1?'':'s'} are waiting for review.`;return 'No draft session notes found.' })
</script>
