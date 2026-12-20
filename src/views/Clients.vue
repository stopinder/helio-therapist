<template>
  <div class="workspace-page">
    <div class="flex flex-wrap items-center justify-between gap-4 mb-6">
      <div class="flex items-start gap-inline-md min-w-0"><span class="icon-surface icon-surface-accent !h-11 !w-11 mt-1" aria-hidden="true"><UsersRound class="workspace-icon-lg" /></span><PageHeader title="Clients" supporting="Manage your clinical directory." /></div>
      <AppButton variant="primary" @click="showAddClient=true"><UserPlus class="workspace-icon" aria-hidden="true" /><span>Add Client</span></AppButton>
    </div>
    <div v-if="loading" class="flex items-center justify-center py-stack-xl"><div class="text-ink-muted flex flex-col items-center gap-2"><span class="w-8 h-8 border-4 border-state-selected border-t-transparent rounded-full animate-spin"></span><p class="type-body">Loading clients…</p></div></div>
    <div v-else-if="error" class="bg-surface-elevated border border-state-danger/20 p-inline-lg py-stack-lg rounded-panel text-center"><h2 class="type-section-title text-state-danger mb-stack-sm">Error loading clients</h2><p class="type-body text-ink-secondary mb-stack-lg">{{ error }}</p><AppButton variant="secondary" @click="loadClients">Try again</AppButton></div>
    <template v-else>
      <div v-if="clients.length===0" class="mb-stack-lg rounded-panel border border-border-muted bg-surface-elevated p-inline-lg py-stack-lg" data-testid="sample-workspace-prompt"><div class="flex items-start gap-inline-md"><span class="icon-surface icon-surface-reflection" aria-hidden="true"><Sparkles class="workspace-icon" /></span><div><h2 class="type-section-title text-ink">Explore a complete sample practice</h2><p class="mt-stack-sm max-w-2xl type-body text-ink-secondary">Add a fictional practice with sample clients, session history, imported transcripts, reviewed Session Captures and a longitudinal summary. No real clinical information is used.</p></div></div><div class="mt-stack-md flex flex-wrap items-center gap-inline-md"><AppButton variant="secondary" :disabled="seedingSample" @click="seedSampleWorkspace"><Sparkles v-if="!seedingSample" class="workspace-icon" aria-hidden="true" /><span>{{ seedingSample?'Preparing sample practice…':'Add sample practice' }}</span></AppButton><span class="type-metadata text-ink-muted">Synthetic AI demonstrations do not use your Free AI allowance.</span></div><p v-if="sampleError" class="mt-stack-sm type-body text-state-danger">{{ sampleError }}</p></div>
      <div v-if="sampleIds.length" class="mb-4 flex flex-wrap gap-2" role="group" aria-label="Client directory">
        <button class="button-secondary" :aria-pressed="!samplesOnly" @click="switchDirectory(false)">My clients</button>
        <button class="button-secondary" :aria-pressed="samplesOnly" @click="switchDirectory(true)">Sample practice · fictional</button>
      </div>
      <div v-if="samplesOnly && samplePracticeReady && sampleGuideState!=='hidden'" class="mb-stack-md rounded-panel border border-action-link/20 bg-brand-sage-soft" data-testid="sample-practice-ready">
        <div v-if="sampleGuideState==='expanded'" class="p-inline-md py-stack-md">
          <div class="flex items-start gap-inline-md">
            <span class="icon-surface icon-surface-accent !h-9 !w-9 shrink-0" aria-hidden="true"><Sparkles class="workspace-icon" /></span>
            <div class="min-w-0 flex-1">
              <div class="flex flex-wrap items-start justify-between gap-inline-md">
                <div>
                  <p class="type-eyebrow text-accent">Sample practice · fictional data</p>
                  <h2 class="type-section-title text-ink">Explore a worked client or practise transcript triage</h2>
                </div>
                <button type="button" class="inline-flex items-center gap-1 type-ui text-ink-muted hover:text-ink" @click="setSampleGuideState('hidden')"><X class="workspace-icon-sm" aria-hidden="true" /><span>Hide sample guide</span></button>
              </div>
              <p class="mt-stack-sm max-w-4xl type-body text-ink-secondary">Open Daniel Reed — Sample for a complete worked client with aims, Therapy Focus, transcript, reviewed Session Capture and summary. Or use Transcript Inbox to assign an unassigned Alex Morgan — Sample import, then explore Alex’s longitudinal history.</p>
              <p class="mt-stack-xs type-metadata text-ink-muted">Sample AI demonstrations are deterministic and do not use your monthly AI allowance. Sample clients can be archived separately when you no longer need them.</p>
              <div class="mt-stack-md flex flex-wrap items-center gap-inline-sm">
                <AppButton variant="primary" @click="openSampleDaniel"><UserRound class="workspace-icon" aria-hidden="true" /><span>Open Daniel worked example</span></AppButton>
                <AppButton variant="secondary" @click="openSampleInbox"><Inbox class="workspace-icon" aria-hidden="true" /><span>Practise transcript triage</span></AppButton>
                <button type="button" class="inline-flex min-h-touch items-center gap-1 px-inline-sm type-ui text-ink-muted hover:text-ink" @click="setSampleGuideState('collapsed')"><ChevronUp class="workspace-icon-sm" aria-hidden="true" /><span>Collapse</span></button>
              </div>
            </div>
          </div>
        </div>
        <div v-else class="flex flex-wrap items-center justify-between gap-inline-md px-inline-md py-stack-sm">
          <div class="flex min-w-0 items-center gap-inline-sm">
            <Sparkles class="workspace-icon text-accent" aria-hidden="true" />
            <div class="min-w-0"><span class="type-ui font-semibold text-ink">Sample practice</span><span class="ml-2 type-metadata text-ink-muted">Daniel worked example · Alex transcript triage</span></div>
          </div>
          <div class="flex items-center gap-inline-sm">
            <button type="button" class="inline-flex min-h-touch items-center gap-1 px-inline-sm type-ui text-accent hover:text-ink" @click="setSampleGuideState('expanded')"><ChevronDown class="workspace-icon-sm" aria-hidden="true" /><span>Open guide</span></button>
            <button type="button" class="inline-flex min-h-touch items-center gap-1 px-inline-sm type-ui text-ink-muted hover:text-ink" @click="setSampleGuideState('hidden')"><X class="workspace-icon-sm" aria-hidden="true" /><span>Hide</span></button>
          </div>
        </div>
      </div>
      <div v-if="archiveError && !filteredClients.some(client => client.id === archiveError.clientId)" role="alert" class="mb-stack-md rounded-control border border-state-danger/20 bg-state-danger/5 px-inline-md py-stack-sm type-body text-state-danger">{{ archiveError.message }}</div>
      <div v-if="archiveNotice" class="mb-stack-md flex flex-wrap items-center gap-inline-md rounded-control border border-border-muted bg-state-success-surface px-inline-md py-stack-sm">
        <p role="status" class="type-ui text-ink">{{ archiveNotice.client.display_name }}<span v-if="archiveNotice.client.reference"> ({{ archiveNotice.client.reference }})</span> {{ archiveNotice.archived ? 'archived' : 'restored' }}.</p>
        <button v-if="archiveNotice.archived" ref="undoArchiveButton" type="button" class="type-ui font-semibold text-action-link hover:underline" :disabled="Boolean(archiveBusyId)" @click="changeArchiveStatus(archiveNotice.client, false)">Undo</button>
      </div>
      <template v-if="clients.length">
      <p v-if="appointmentsFailed" class="mb-4 type-ui" role="alert">Upcoming appointments are unavailable. <button class="underline" @click="loadAppointments">Retry</button></p>
      <div class="grid grid-cols-1 md:grid-cols-5 gap-inline-md md:items-center mb-stack-md"><FormControl class="md:col-span-3"><template #default="{controlClass}"><span class="sr-only">Search clients</span><div class="relative"><Search class="pointer-events-none absolute left-3 top-1/2 workspace-icon -translate-y-1/2 text-accent" aria-hidden="true" /><input v-model="searchQuery" type="search" placeholder="Search clients by name or reference…" :class="[controlClass,'pl-10 placeholder:text-ink-muted']" data-testid="client-search" /></div></template></FormControl><div class="md:col-span-2 inline-flex min-h-touch self-start rounded-control border border-border bg-surface p-1" role="group" aria-label="Client status filter"><button v-for="option in statusOptions" :key="option.value" type="button" class="flex-1 min-h-touch px-inline-md rounded-control type-ui transition-colors" :aria-pressed="statusFilter===option.value" :class="statusFilter===option.value?'bg-state-selected text-ink font-semibold':'text-ink-secondary hover:bg-surface-subtle'" @click="statusFilter=option.value; archiveNotice=null">{{ option.label }} <span class="text-ink-muted">{{ option.count }}</span></button></div></div>
      <div class="flex items-center justify-between gap-inline-md mb-stack-sm"><p class="type-metadata text-ink-muted">{{ resultLabel }}</p><button v-if="samplesOnly && samplePracticeReady && sampleGuideState==='hidden'" type="button" class="type-metadata text-accent hover:text-ink" @click="setSampleGuideState('collapsed')">Show sample guide</button></div>
      <p v-if="sampleIds.length" class="mb-3 type-body-medium text-ink">{{ samplesOnly ? 'Fictional clients' : 'My clients' }}</p>
      <div v-if="filteredClients.length===0" class="bg-surface-elevated border border-border-muted p-inline-lg py-stack-xl rounded-panel text-center"><p class="type-body text-ink-secondary">{{ searchQuery?'No clients match your search.':emptyStatusMessage }}</p></div>
      <div v-else class="bg-surface-elevated border border-border-muted rounded-panel overflow-x-auto"><table class="w-full text-left border-collapse"><thead class="bg-surface-subtle border-b border-border-muted"><tr><th class="px-inline-lg py-stack-md type-eyebrow text-ink-secondary">Client</th><th class="px-inline-lg py-stack-md type-eyebrow text-ink-secondary">Next appointment</th><th v-if="statusFilter==='all'" class="px-inline-lg py-stack-md type-eyebrow text-ink-secondary">Status</th><th class="px-inline-lg py-stack-md type-eyebrow text-ink-secondary text-right"><span class="sr-only">Client actions</span></th></tr></thead><tbody class="divide-y divide-border-muted"><tr v-for="client in filteredClients" :key="client.id" tabindex="0" role="link" :aria-label="`Open ${client.display_name}`" class="group cursor-pointer hover:bg-surface-subtle/50 transition-colors" @click="openClient(client)" @keydown.enter.self.prevent="openClient(client)" @keydown.space.self.prevent="openClient(client)"><td class="px-inline-lg py-stack-md"><div class="flex items-center gap-3"><span class="icon-surface icon-surface-accent !h-8 !w-8 !rounded-pill opacity-80" aria-hidden="true"><UserRound class="workspace-icon-sm" /></span><div><div class="type-body-medium text-ink">{{ client.display_name }}</div><div v-if="client.reference" class="type-metadata text-ink-muted">{{ client.reference }}</div><span v-if="client.archived && statusFilter==='active'" class="mt-1 inline-block rounded-pill bg-state-success-surface px-inline-xs type-metadata font-semibold text-ink">Archived</span><p v-if="archiveError?.clientId===client.id" role="alert" class="mt-1 type-metadata text-state-danger">{{ archiveError.message }}</p><button v-if="archiveError?.clientId===client.id && archiveError.sessionId" type="button" class="mt-1 type-ui text-action-link hover:underline" @click.stop="openArchiveSession(client)">Open session</button></div></div></td><td class="px-inline-lg py-stack-md type-ui text-ink-secondary">{{ appointmentLabel(client.id) }}</td><td v-if="statusFilter==='all'" class="px-inline-lg py-stack-md"><StatusIndicator :tone="client.archived?'neutral':'success'">{{ client.archived?'Archived':'Active' }}</StatusIndicator></td><td class="px-inline-lg py-stack-md text-right"><button type="button" class="inline-flex min-h-touch items-center gap-1.5 rounded-control px-inline-xs type-ui text-ink-secondary hover:text-ink disabled:opacity-50" :disabled="Boolean(archiveBusyId)" :aria-label="canArchiveAnyway(client) ? 'Archive anyway' : (client.archived ? 'Restore ' : 'Archive ') + client.display_name" @click.stop="changeArchiveStatus(client, !client.archived, $event, canArchiveAnyway(client))">
              <Archive class="workspace-icon-sm hidden sm:block" aria-hidden="true" />
              <span>{{ archiveBusyId === client.id ? 'Saving…' : client.archived ? 'Restore' : canArchiveAnyway(client) ? 'Archive anyway' : 'Archive' }}</span>
            </button><span class="icon-surface !h-8 !w-8 !rounded-pill border-transparent bg-transparent text-accent group-hover:bg-brand-sage-soft" aria-hidden="true"><ChevronRight class="workspace-icon" /></span></td></tr></tbody></table></div>
      </template>
    </template>
    <AddClientModal v-if="showAddClient" :submitting="addingClient" :error="addError" @close="showAddClient=false" @submit="handleAddClient" />
  </div>
</template>
<script setup>
import { onboarding } from '../lib/onboarding.js'
const sampleIds = ref([])
const samplesOnly = ref(false)
const directory = computed(() => clients.value.filter(c => sampleIds.value.includes(c.id) === samplesOnly.value))
function switchDirectory(sample) {
  samplesOnly.value = sample
  statusFilter.value = 'active'
  searchQuery.value = ''
  archiveNotice.value = null
}

import { computed,ref,onMounted,nextTick } from 'vue';import { useRouter } from 'vue-router';import { Archive,ChevronDown,ChevronRight,ChevronUp,Inbox,Search,Sparkles,UserPlus,UserRound,UsersRound,X } from '@lucide/vue';import { listClients,createClient,listUpcomingClientAppointments,setClientArchived } from '../lib/clients.js';import { createSampleWorkspace,isSampleClient } from '../lib/sampleWorkspace.js';import AddClientModal from '../components/sidebar/AddClientModal.vue';import PageHeader from '../components/ui/PageHeader.vue';import AppButton from '../components/ui/AppButton.vue';import FormControl from '../components/ui/FormControl.vue';import StatusIndicator from '../components/ui/StatusIndicator.vue';
function openArchiveSession(client) {
  const sessionId = archiveError.value?.sessionId
  if (sessionId) router.push({ name: 'SessionWorkspace', params: { clientId: client.id, sessionId } })
}
const SAMPLE_GUIDE_STORAGE_KEY='helios.samplePracticeGuide.v1';function initialSampleGuideState(){try{const value=localStorage.getItem(SAMPLE_GUIDE_STORAGE_KEY);return['expanded','collapsed','hidden'].includes(value)?value:'expanded'}catch{return'expanded'}}const router=useRouter(),clients=ref([]),appointments=ref([]),loading=ref(true),error=ref(''),showAddClient=ref(false),addingClient=ref(false),addError=ref(''),seedingSample=ref(false),sampleError=ref(''),archiveError=ref(null),archiveBusyId=ref(''),archiveNotice=ref(null),undoArchiveButton=ref(null),searchQuery=ref(''),statusFilter=ref('active'),sampleGuideState=ref(initialSampleGuideState());
const samplePracticeReady=computed(()=>clients.value.filter(isSampleClient).length>=4),sampleDaniel=computed(()=>clients.value.find(client=>client.reference==='SAMPLE-003')||null),activeCount=computed(()=>directory.value.filter(c=>!c.archived).length),archivedCount=computed(()=>directory.value.filter(c=>c.archived).length),statusOptions=computed(()=>[{value:'active',label:'Active',count:activeCount.value},{value:'archived',label:'Archived',count:archivedCount.value},{value:'all',label:'All',count:directory.value.length}]);const filteredClients=computed(()=>{const q=searchQuery.value.trim().toLowerCase();return directory.value.filter(c=>statusFilter.value==='all'||(statusFilter.value==='archived'?c.archived:!c.archived || (archiveNotice.value?.archived && archiveNotice.value.client.id===c.id))).filter(c=>!q||c.display_name?.toLowerCase().includes(q)||c.reference?.toLowerCase().includes(q))});const resultLabel=computed(()=>{
  const count = statusFilter.value === 'active' ? filteredClients.value.filter(client => !client.archived).length : filteredClients.value.length
  const status = statusFilter.value === 'all' ? '' : statusFilter.value + ' '
  return `${count} ${status}client${count === 1 ? '' : 's'}`
}),emptyStatusMessage=computed(()=>statusFilter.value==='archived'?'No archived clients.':statusFilter.value==='all'?'No clients yet.':'You don’t have any active clients yet.');const nextAppointments=computed(()=>{const map=new Map();for(const a of appointments.value){if(a.client_id&&!map.has(a.client_id))map.set(a.client_id,a)}return map});function appointmentLabel(id){if(appointmentsLoading.value)return 'Loading…';if(appointmentsFailed.value)return 'Unavailable';const a=nextAppointments.value.get(id);if(!a?.starts_at)return'Not scheduled';return new Date(a.starts_at).toLocaleString('en-GB',{weekday:'short',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})}function setSampleGuideState(state){sampleGuideState.value=state;try{localStorage.setItem(SAMPLE_GUIDE_STORAGE_KEY,state)}catch{}}function collapseSampleGuide(){if(sampleGuideState.value==='expanded')setSampleGuideState('collapsed')}function openClient(client){if(isSampleClient(client))collapseSampleGuide();router.push(`/clients/${client.id}`)}

const appointmentsFailed = ref(false)
const appointmentsLoading = ref(false)
let appointmentRequest = 0
async function loadAppointments() {
  const request = ++appointmentRequest
  appointmentsFailed.value = false
  appointmentsLoading.value = true
  try {
    const rows = await listUpcomingClientAppointments()
    if (request === appointmentRequest) appointments.value = rows
  } catch {
    if (request === appointmentRequest) appointmentsFailed.value = true
  } finally {
    if (request === appointmentRequest) appointmentsLoading.value = false
  }
}
async function loadClients(){
  loading.value=true
  error.value=''
  void loadAppointments()
  try{
    const rows = await listClients({includeArchived:true})
    const state = rows.some(isSampleClient) ? await onboarding() : null
    sampleIds.value = state?.samples || []
    clients.value = rows
    samplesOnly.value = !showAddClient.value && rows.length > 0 && rows.every(c=>sampleIds.value.includes(c.id))
  }
catch(e){error.value='The clinical directory could not be loaded.'}finally{loading.value=false}}async function ensureExistingSamplePractice(){if(seedingSample.value||clients.value.length<4||!clients.value.every(isSampleClient))return;seedingSample.value=true;sampleError.value='';try{await createSampleWorkspace()}catch(e){sampleError.value=e.message||'The sample practice could not be completed.'}finally{seedingSample.value=false}}async function seedSampleWorkspace(){if(seedingSample.value)return;seedingSample.value=true;sampleError.value='';try{await createSampleWorkspace();setSampleGuideState('expanded');statusFilter.value='active';await loadClients();openSampleDaniel()}catch(e){sampleError.value=e.message||'The sample practice could not be added.'}finally{seedingSample.value=false}}function openSampleDaniel(){if(!sampleDaniel.value)return;collapseSampleGuide();router.push(`/clients/${sampleDaniel.value.id}`)}function openSampleInbox(){collapseSampleGuide();router.push('/transcripts')}
function canArchiveAnyway(client) {
  return !client.archived && archiveError.value?.clientId === client.id && archiveError.value?.openSession === true
}

async function changeArchiveStatus(client, archived, event, allowOpenSession = false) {
  if (archiveBusyId.value) return
  const keyboardActivation = event?.detail === 0
  archiveBusyId.value = client.id
  const previousError = archiveError.value
  archiveError.value = null
  try {
    const updated = await setClientArchived({ clientId: client.id, archived, ...(allowOpenSession ? { allowOpenSession: true } : {}) })
    const index = clients.value.findIndex(item => item.id === client.id)
    if (index !== -1) clients.value[index] = { ...clients.value[index], ...updated }
    archiveNotice.value = { client, archived }
  } catch (error) {
    const openSession = error.code === 'CLIENT_HAS_OPEN_SESSION' || allowOpenSession
    archiveError.value = {
      clientId: client.id,
      openSession,
      sessionId: error.sessionId || (allowOpenSession ? previousError?.sessionId : null),
      message: error.code === 'CLIENT_HAS_OPEN_SESSION'
        ? 'This client has an open session. Archiving preserves the session and its notes.'
        : archived ? 'Could not archive this client. Try again.' : 'Could not restore this client. Try again.'
    }
  } finally {
    archiveBusyId.value = ''
  }
  if (keyboardActivation && archived && archiveNotice.value?.client.id === client.id && archiveNotice.value.archived) {
    await nextTick()
    undoArchiveButton.value?.focus()
  }
}

async function handleAddClient(data){if(addingClient.value)return;addingClient.value=true;addError.value='';try{const c=await createClient(data);switchDirectory(false);clients.value.push(c);clients.value.sort((a,b)=>a.display_name.localeCompare(b.display_name));statusFilter.value='active';showAddClient.value=false}catch(e){addError.value=e.message||'Failed to create client.'}finally{addingClient.value=false}}onMounted(async () => {
  const route = router.currentRoute?.value
  if (route?.query?.start === 'new') {
    showAddClient.value = true
    const { start, ...query } = route.query
    await router.replace({ query })
  }
  await loadClients()
  if (route?.query?.practice === 'sample' && sampleIds.value.length) switchDirectory(true)
  await ensureExistingSamplePractice()
})
</script>
