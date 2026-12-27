<template>
  <header class="bg-surface border-b border-border-muted workspace-bar">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
      <div class="flex min-w-0 items-center gap-inline-md">
        <div class="h-10 w-10 rounded-pill bg-avatar flex items-center justify-center text-h3 font-semibold text-ink shrink-0">{{ clientInitials }}</div>
        <div class="flex flex-col min-w-0">
          <div class="flex items-center gap-inline-sm flex-wrap">
            <h1 class="text-h2 font-semibold text-ink truncate"><button type="button" class="hover:underline" @click="$emit('details')">{{ client.display_name }}</button></h1>
            <StatusBadge v-if="client.archived" :status="client.archived ? 'archived' : 'active'" />
          </div>
          <p v-if="!client.archived" class="text-caption text-ink-muted">
            <template v-if="nextAppointmentLabel">
              Next appointment · <time :datetime="nextAppointment.starts_at">{{ nextAppointmentLabel }}</time>
            </template>
            <template v-else>No appointment scheduled</template>
          </p>
          <div class="flex flex-wrap items-center gap-x-inline-md gap-y-0 text-caption text-ink-muted">
            <span>Therapist: {{ therapistLabel }}</span>
            <span v-if="client.archived_at">Archived {{ archiveDate }}</span>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-inline-sm flex-wrap">
        <button v-if="!client.archived" type="button" :disabled="workspaceBusy || sessionBusy" @click="openClinicalWorkspace" :aria-busy="workspaceBusy || sessionBusy" class="button-primary" data-testid="open-clinical-workspace">{{ workspaceBusy ? 'Opening…' : reviewSession ? 'Review session notes' : activeSession || unresolvedSession ? 'Continue session notes' : 'Add session notes' }}</button>
        <slot name="actions" />
        <details class="relative" @keydown.esc="$event.currentTarget.open=false">
          <summary class="button-secondary cursor-pointer">More actions</summary>
          <div class="absolute right-0 z-30 max-w-[90vw] mt-stack-xs grid w-64 rounded-control border border-border bg-surface p-inline-xs shadow-sm" @click="$event.currentTarget.closest('details').open=false">
            <button class="button-secondary" @click="$emit('details')">Client details &amp; emergency contacts</button>
            <RouterLink v-if="!client.archived" class="button-secondary" :to="{path:'/schedule',query:{clientId:client.id}}">Schedule appointment</RouterLink>
            <RouterLink class="button-secondary" :to="{path:'/payments',query:{client:client.id}}">Payments</RouterLink>
        <button @click="openSupervisionPicker" class="button-secondary transition-colors">Add to Supervision</button>
        <button v-if="!client.archived" @click="$emit('create-document')" class="button-secondary" data-testid="create-client-document">Create document</button>
            <button v-if="client.archived || !activeSession" type="button" :disabled="archiveSaving" @click="requestArchiveChange" class="button-secondary disabled:opacity-50" data-testid="client-archive-action">{{ archiveSaving ? 'Saving…' : (client.archived ? 'Restore client' : 'Archive client') }}</button>
          </div>
        </details>
      </div>
    </div>

    <form v-if="addingNotes && !client.archived" class="mt-3 rounded-panel border border-border p-3 space-y-3" aria-label="Add session notes" @submit.prevent="confirmSessionNotes">
      <h2 class="type-h3">Record an encounter</h2>
      <div class="flex flex-wrap items-end gap-3">
        <label class="grid gap-1 text-body-sm font-medium">Encounter date and time
          <input v-model="encounterAt" type="datetime-local" required :max="localDateTime(new Date())" class="rounded-control border border-border bg-surface px-3 py-2" :disabled="workspaceBusy" />
        </label>
        <button type="submit" class="button-primary" :disabled="workspaceBusy || sessionBusy || !encounterAt" data-testid="confirm-session-notes">{{workspaceBusy ? 'Opening…' : 'Create draft notes'}}</button>
        <button type="button" class="button-secondary" :disabled="workspaceBusy" @click="addingNotes=false; workspaceError=''">Cancel</button>
      </div>
      <p class="text-caption text-ink-muted">For a session you have already had. Creates draft notes, not a meeting or recording.</p>
      <p class="text-body-sm">Already have a transcript? <RouterLink class="text-action-link underline" :to="{name:'Transcripts',query:{import:'paste',returnClientId:client.id}}">Import it instead</RouterLink> and confirm the client and date in the inbox.</p>
    </form>
    <div v-if="sessionError || workspaceError" role="alert" class="mt-stack-sm rounded-control border border-state-danger/20 bg-state-danger/5 px-inline-md py-stack-xs text-body-sm font-medium text-state-danger">{{ workspaceError || sessionError }}</div>
    <div v-if="archiveError" role="alert" class="mt-stack-sm rounded-control border border-state-danger/20 bg-state-danger/5 px-inline-md py-stack-xs text-body-sm text-state-danger">{{ archiveError }}</div>
    <div v-if="supervisionSuccess" role="status" aria-live="polite" class="mt-stack-sm inline-flex flex-wrap items-center gap-inline-sm rounded-control border border-state-success/20 bg-state-success-surface px-inline-md py-stack-xs text-body-sm font-medium text-state-success"><span>✓</span><span>{{ supervisionSuccess }}</span><button @click="router.push('/supervision/workspace')" class="ml-inline-xs font-semibold underline">View Supervision Workspace</button></div>
    <ClientSupervisionPicker v-if="supervisionPickerOpen" :client-name="client.display_name" :reflections="supervisionReflections" :sessions="supervisionSessions" :loading="supervisionLoading" :saving="supervisionSaving" :error="supervisionError" @close="closeSupervisionPicker" @confirm="addSelectedToSupervision" />
  </header>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import StatusBadge from './StatusBadge.vue'
import ClientSupervisionPicker from './ClientSupervisionPicker.vue'
import { createOrResumeSession, listSessions } from '../../lib/sessions.js'
import { setClientArchived } from '../../lib/clients.js'
import { getPrivateReflectionsForClient } from '../../lib/clientSupervision.js'
import { setReflectionSupervisionSelection } from '../../lib/reflections.js'

const props = defineProps({
  client: { type: Object, required: true },
  nextAppointment: { type: Object, default: null },
  therapistLabel: { type: String, default: 'Current therapist' },
  hasSessions: Boolean,
  requestedNoteAt: {type:String,default:''},
  reviewSession: Object,
  activeSession: { type: Object, default: null },
  unresolvedSession: { type: Object, default: null },
  sessionBusy: { type: Boolean, default: false },
  sessionError: { type: String, default: '' }
})
const emit = defineEmits(['details', 'review', 'create-document', 'client-updated'])
const router = useRouter()
const supervisionPickerOpen = ref(false)
const supervisionReflections = ref([])
const supervisionSessions = ref([])
const supervisionLoading = ref(false)
const supervisionSaving = ref(false)
const supervisionError = ref('')
const supervisionSuccess = ref('')
const archiveSaving = ref(false)
const archiveError = ref('')
const workspaceBusy = ref(false)
const workspaceError = ref('')
let supervisionSuccessTimer
const addingNotes=ref(false), encounterAt=ref('')
function localDateTime(date){
  if(!Number.isFinite(date.getTime()))return ''
  return new Date(date.getTime()-date.getTimezoneOffset()*60000).toISOString().slice(0,16)
}
function showNoteForm(value){
  workspaceError.value=''
  encounterAt.value=localDateTime(value ? new Date(value) : new Date()) || localDateTime(new Date())
  addingNotes.value=true
}
watch(()=>[props.requestedNoteAt,props.client.id],([value])=>{
  addingNotes.value=false
  if(value && !props.client.archived && !props.activeSession && !props.unresolvedSession && !props.reviewSession && !props.sessionBusy) showNoteForm(value)
},{immediate:true})

async function openClinicalWorkspace() {
  if (props.client.archived || workspaceBusy.value) return
  if (props.reviewSession) return emit('review', props.reviewSession)
  workspaceBusy.value = true
  workspaceError.value = ''
  try {
    const candidates = [props.activeSession, props.unresolvedSession].filter(Boolean)
    const session = candidates.sort((a, b) =>
      new Date(b.startedAt || b.createdAt || 0) - new Date(a.startedAt || a.createdAt || 0)
    )[0]
    if (!session) { showNoteForm(props.requestedNoteAt); return }
    addingNotes.value=false
    await router.push({ name: 'SessionWorkspace', params: { clientId: props.client.id, sessionId: session.id } })
  } catch (error) {
    workspaceError.value = error?.code === 'CLIENT_ARCHIVED'
      ? 'Restore this client before opening this session.'
      : 'Couldn’t open this session. Please try again.'
  } finally {
    workspaceBusy.value = false
  }
}

async function confirmSessionNotes(){
  if(!addingNotes.value || workspaceBusy.value || props.sessionBusy || props.client.archived)return
  const date=new Date(encounterAt.value)
  if(!Number.isFinite(date.getTime()) || date.getTime()>Date.now()){ workspaceError.value='Choose a valid encounter date and time that is not in the future.'; return }
  workspaceBusy.value=true; workspaceError.value=''
  try{
    const {session}=await createOrResumeSession(props.client.id,{occurredAt:date.toISOString()})
    addingNotes.value=false
    await router.push({name:'SessionWorkspace',params:{clientId:props.client.id,sessionId:session.id}})
  }catch(error){workspaceError.value=error?.code==='CLIENT_ARCHIVED'?'Restore this client before adding session notes.':'Couldn’t create draft notes. Please try again.'}
  finally{workspaceBusy.value=false}
}

async function openSupervisionPicker() {
  supervisionPickerOpen.value = true
  supervisionLoading.value = true
  supervisionError.value = ''
  supervisionSuccess.value = ''
  clearTimeout(supervisionSuccessTimer)
  try {
    ;[supervisionReflections.value, supervisionSessions.value] = await Promise.all([
      getPrivateReflectionsForClient({ clientId: props.client.id }),
      listSessions({ clientId: props.client.id })
    ])
  } catch (error) {
    console.error('Failed to load supervision choices:', error)
    supervisionError.value = 'Could not load private reflections for supervision.'
  } finally {
    supervisionLoading.value = false
  }
}
function closeSupervisionPicker() { if (!supervisionSaving.value) supervisionPickerOpen.value = false }
async function addSelectedToSupervision(ids) {
  supervisionSaving.value = true
  supervisionError.value = ''
  try {
    const selected = supervisionReflections.value.filter(r => ids.includes(r.id) && !r.included_in_supervision)
    const updated = await Promise.all(selected.map(r => setReflectionSupervisionSelection({ reflectionId: r.id, included: true })))
    const byId = new Map(updated.map(r => [r.id, r]))
    supervisionReflections.value = supervisionReflections.value.map(r => byId.get(r.id) || r)
    supervisionPickerOpen.value = false
    if (updated.length) {
      supervisionSuccess.value = updated.length === 1 ? 'Saved to supervision.' : `${updated.length} reflections saved to supervision.`
      supervisionSuccessTimer = setTimeout(() => { supervisionSuccess.value = '' }, 8000)
    }
  } catch (error) {
    supervisionError.value = 'Could not add the selected reflection to supervision.'
  } finally {
    supervisionSaving.value = false
  }
}

async function requestArchiveChange() {
  const archiving = !props.client.archived
  const message = archiving
    ? `Archive ${props.client.display_name}? Their records will be retained and the client can be restored later.`
    : `Restore ${props.client.display_name} to the active caseload?`
  if (!window.confirm(message)) return
  archiveSaving.value = true
  archiveError.value = ''
  try { emit('client-updated', await setClientArchived({ clientId: props.client.id, archived: archiving })) }
  catch (error) { archiveError.value = error.code === 'CLIENT_HAS_OPEN_SESSION' ? error.message : archiving ? 'Could not archive this client.' : 'Could not restore this client.' }
  finally { archiveSaving.value = false }
}
const archiveDate = computed(() => props.client.archived_at ? new Date(props.client.archived_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '')
const clientInitials = computed(() => props.client.display_name ? props.client.display_name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase() : '??')
const nextAppointmentLabel = computed(() => props.nextAppointment?.starts_at ? new Date(props.nextAppointment.starts_at).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
</script>
