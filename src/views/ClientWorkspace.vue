<template>
  <div class="flex h-full flex-col bg-surface-canvas">
    <div v-if="loading" class="flex flex-1 items-center justify-center">
      <div class="flex flex-col items-center gap-2 text-ink-muted">
        <span class="h-8 w-8 animate-spin rounded-full border-4 border-state-selected border-t-transparent"></span>
        <p>Loading client workspace…</p>
      </div>
    </div>

    <div v-else-if="error" class="flex flex-1 items-center justify-center p-inline-lg">
      <div class="w-full max-w-md rounded-card border border-state-danger/20 bg-surface p-inline-lg py-stack-lg text-center shadow-sm">
        <h2 class="mb-2 text-h2 font-semibold text-state-danger">Workspace Error</h2>
        <p class="mb-6 text-ink-secondary">{{ error }}</p>
        <button class="rounded-control bg-accent px-inline-md py-stack-sm text-white" @click="loadClient">Try Again</button>
      </div>
    </div>

    <template v-else-if="client">
      <ClientWorkspaceHeader
        :client="client"
        :next-appointment="nextAppointment"
        :therapist-label="therapistLabel"
        :active-session="activeSession"
        :has-sessions="!!sessions.length"
        :requested-note-at="typeof route.query.noteAt==='string' ? route.query.noteAt : ''"
        :review-session="reviewSessions[0]"
        :session-busy="sessionsFailed"
        @review="openSessionWorkspace"
        @details="detailsOpen=true; scrollToRecordAnchor('details')"
        :unresolved-session="unresolvedSession"
        @create-document="newDocument"
        @client-updated="client = $event"
      >
        <template #actions>
          <button v-if="sessions.length && !isPanelOpen" class="workspace-link" @click="togglePanel()">Ask Helios</button>
        </template>
      </ClientWorkspaceHeader>

      <div class="flex-1 overflow-auto workspace-content">
        <div class="mx-auto max-w-6xl space-y-stack-md">
          <div v-if="client.archived" class="rounded-panel border border-border bg-surface-elevated px-inline-lg py-stack-md text-body-sm text-ink-secondary">
            <strong class="text-ink">Archived client.</strong> Historical records remain available. Restore the client before opening a session, joining a meeting, or scheduling a new appointment.
          </div>

          <div v-if="activeWorkspaceSection === 'now' && !client.archived"
            class="flex flex-wrap items-center gap-2" role="group" aria-label="Private practice tools">
            <button type="button" class="button-primary justify-center whitespace-normal"
              :disabled="!reflectionSessions.length" @click="openFeedback">
              Feedback on my practice
            </button>
            <button v-if="reflectionSessions.length" type="button"
              class="button-secondary justify-center whitespace-normal" @click="openReflection">
              Reflect on my practice
            </button>
            <span v-else class="text-caption text-ink-secondary">
              {{ sessionsFailed ? 'Reload sessions to check feedback availability.' : 'Feedback needs a completed or reviewed session with a transcript.' }}
            </span>
          </div>

          <section v-if="isSampleClient" class="rounded-control bg-state-selected px-4 py-2 text-body-sm" data-testid="sample-client-guide">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <strong>Sample practice · Fictional data</strong>
              <router-link v-if="isDaniel && guideOpen" :to="{path:'/supervision/my-practice',query:{client:client.id}}" class="text-action-link underline">Open Daniel’s reflective journal →</router-link>
              <router-link v-if="guideOpen" class="text-action-link underline" to="/clients?start=new">Start my own practice →</router-link>
              <button type="button" class="text-action-link" :aria-expanded="guideOpen" @click="guideOpen = !guideOpen">{{ guideOpen ? 'Dismiss guide' : 'Show guide' }}</button>
            </div>
            <template v-if="guideOpen">
            <div class="flex flex-col gap-stack-md lg:flex-row lg:items-start lg:justify-between">
              <div class="max-w-3xl">

                <h2 class="mt-1 text-h2 font-semibold text-ink">{{ sampleGuide.title }}</h2>
                <p class="mt-2 text-body-sm text-ink-secondary">{{ sampleGuide.description }}</p>
                <p v-if="!isDaniel && sampleSummaryExcerpt" class="mt-stack-md text-body-sm leading-relaxed text-ink-secondary">
                  <strong class="text-ink">Current summary:</strong> {{ sampleSummaryExcerpt }}
                </p>
              </div>
              <span class="shrink-0 rounded-pill border border-action-link/20 bg-surface px-inline-sm py-stack-xs text-caption font-semibold text-action-link">SAMPLE</span>
            </div>
            <div class="mt-stack-sm grid grid-cols-2 gap-inline-sm sm:grid-cols-4">
              <button type="button" class="button-secondary justify-center" @click="openWorkspaceSection('therapy')">Therapy Focus</button>
              <button type="button" class="button-secondary justify-center" :disabled="!recentSessions.length" @click="openSessionWorkspace(recentSessions[0])">Session Capture</button>
              <button type="button" class="button-secondary justify-center" @click="openSampleTranscript">Transcript</button>
              <button type="button" class="button-secondary justify-center" @click="openSampleSummary">Summary</button>
            </div>
            <div v-if="isDaniel" class="mt-4">

              <h3 class="font-semibold">Ask Helios · Sample answers</h3>
              <p class="text-caption">These examples use no AI credits.</p>
              <div class="mt-2 flex flex-wrap gap-2">
                <button v-for="item in prompts" :key="item.question" type="button" class="button-secondary text-left whitespace-normal" :aria-pressed="selected === item.question" @click="selected = item.question">{{ item.question }}</button>
              </div>
              <p role="status" class="mt-3 max-w-3xl leading-relaxed">{{ prompts.find(p => p.question === selected)?.answer }}</p>
            </div>
            </template>
          </section>

          <nav aria-label="Client workspace sections" class="ui-tabs flex flex-wrap border-b border-border-muted">
            <button v-for="section in workspaceSections" :key="section.id" type="button"
              class="border-b-2 min-h-touch px-inline-sm py-stack-xs text-body-sm font-medium"
              :class="activeWorkspaceSection === section.id ? 'border-action-link text-ink' : 'border-transparent text-ink-muted hover:text-ink'"
              :aria-current="activeWorkspaceSection === section.id ? 'page' : undefined"
              @click="selectWorkspaceSection(section.id)">{{ section.label }}</button>
          </nav>

          <section v-show="activeWorkspaceSection === 'now'" id="section-now" aria-label="Overview" class="space-y-stack-md">
            <p v-if="sessionsFailed || documentsError" role="alert" class="text-state-danger">
              Some records failed to load. Pending reviews may be missing.
              <button class="underline" @click="loadClient">Retry</button>
            </p>
            <div v-if="reviewSessions.length" class="border-l-4 border-action-link pl-4 space-y-2">
              <button v-for="item in reviewSessions" :key="item.id" class="block text-left text-action-link underline" @click="openSessionWorkspace(item)">
                {{ formatSessionDate(item.startedAt) }} · {{ humanReadableState(item) }}
              </button>
            </div>
            <div class="clinical-overview grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div class="min-w-0">
            <CurrentCareFocus
              :key="`${route.params.clientId}:${careRefreshKey}`"
              :client="client"
              :refresh-key="careRefreshKey"
              :lens-id="selectedLensId"
              @open-focus="openWorkspaceSection('therapy')"
              @client-updated="client = $event"
              @changed="careRefreshKey++"
            />

            </div>
            <aside class="min-w-0 space-y-4 lg:border-l lg:border-border-muted lg:pl-5">

              <section v-if="lastSession" class="pb-3">
                <h3 class="font-semibold text-ink">Last session · {{ formatSessionDate(lastSession.startedAt) }}</h3>
                <p class="my-2 text-body-sm text-ink-secondary">{{ humanReadableState(lastSession) }}</p>
                <p v-if="lastExcerpt" class="mb-3 break-words text-body-sm leading-relaxed text-ink">{{ lastExcerpt }}</p>
                <button class="text-action-link hover:underline" @click="openSessionWorkspace(lastSession)">Read session notes →</button>
              </section>
              <ClientFollowUps :client-id="String(route.params.clientId)" />
            </aside>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border-muted pt-4">

              <button class="text-body-sm text-action-link" @click="detailsOpen=true; scrollToRecordAnchor('details')">Details &amp; emergency contacts</button>
            </div>
            <details class="border-t border-border-muted py-3">
              <summary class="cursor-pointer text-body-sm font-medium text-action-link">Client messages</summary>
              <ClientWriting :key="client.id" :client-id="client.id" :sessions="sessions" />
            </details>
          </section>

          <section v-show="activeWorkspaceSection === 'now' && focusExpanded" id="section-therapy" aria-label="Therapy Focus">
            <button class="mb-3 text-action-link" @click="focusExpanded=false; openWorkspaceSection('now')">↑ Close full Therapy Focus</button>
            <ClientCarePanel v-if="therapyOpen" :key="String(route.params.clientId)" :client-id="String(route.params.clientId)" :initial-lens-id="client.preferred_summary_lens || DEFAULT_LENS_ID" @lens-change="selectedLensId=$event" @changed="careRefreshKey++" />
          </section>

          <section v-show="activeWorkspaceSection === 'reflection'" id="section-reflection" aria-label="Private reflective practice">
            <h2 class="text-h3 font-semibold text-ink">Reflect on my practice</h2>
            <PracticeReflection ref="practice" v-if="reflectionVisited && !client.archived && reflectionSessions.length" :key="client.id" embedded :client-id="client.id" :sessions="reflectionSessions" />
            <div v-else class="mt-3 space-y-3 text-body-sm">
              <p v-if="sessionsFailed" role="alert">Could not load the sessions to reflect on. <button class="text-action-link" @click="loadSessions">Retry</button></p>
              <p v-else>Write privately without creating a clinical session. AI feedback using session material requires an existing completed encounter or reviewed source.</p>
              <RouterLink class="button-secondary" :to="{path:'/supervision/my-practice',query:{client:client.id}}">Open private journal</RouterLink>
            </div>
          </section>
          <section v-if="activeWorkspaceSection === 'history'" id="section-history" aria-label="Session history">
            <div class="space-y-stack-lg">
              <section class="border-b border-border-muted px-inline-lg py-stack-lg" aria-labelledby="session-history-heading">
                <div class="flex items-start justify-between gap-inline-md">
                  <div>
                    <h3 id="session-history-heading" class="text-h3 font-semibold text-ink">Session history</h3>
                    <button v-if="!client.archived && reflectionSessions.length > 1" type="button" class="text-body-sm text-action-link" @click="openAcross">Review clinical patterns across sessions</button>

                  </div>
                </div>

                <p v-if="sessionsLoading" class="mt-stack-md text-body-sm text-ink-muted">Loading sessions…</p>
                <div v-else-if="sessions.length" class="mt-stack-md divide-y divide-border-muted border-y border-border-muted">
                  <article v-for="session in sessions" :key="session.id" class="flex flex-col justify-between gap-inline-md py-stack-sm md:flex-row md:items-center">
                    <div class="min-w-0">
                      <div class="flex flex-wrap items-center gap-inline-sm">
                        <span class="font-medium text-ink">{{ formatSessionDate(session.startedAt) }}</span>
                        <span class="text-caption text-ink-muted">{{ formatSessionTime(session.startedAt) }}</span>
                        <span v-if="session.status === 'in_progress'" class="text-caption font-medium text-action-link">Open</span>
                      </div>
                      <p class="mt-1 text-body-sm text-ink-secondary">{{ humanReadableState(session) }}</p>
                    </div>
                    <div class="flex shrink-0 items-center gap-inline-sm">
                      <button type="button" class="button-secondary action-compact" @click="openSessionWorkspace(session)">{{ pendingSessionReview(session, documents) ? 'Review session notes' : 'Open session notes' }}</button>
                      <button v-if="session.hasTranscript" type="button" class="text-body-sm font-medium text-action-link hover:underline" @click="viewTranscript(session)">Transcript</button>
                    </div>
                  </article>
                </div>
                <p v-else class="mt-stack-md text-body-sm text-ink-muted">No sessions recorded for this client yet.</p>
              </section>

              <section class="border-b border-border-muted">
                <button type="button" class="flex w-full items-center justify-between gap-inline-md px-inline-lg py-stack-md text-left" :aria-expanded="transcriptsOpen" @click="transcriptsOpen=!transcriptsOpen">
                  <div>
                    <h3 class="text-h3 font-semibold text-ink">Transcript sources</h3>
                  </div>
                  <span class="text-body-sm font-semibold text-action-link">{{ transcriptsOpen ? 'Hide' : 'Open' }}</span>
                </button>
                <div v-if="transcriptsOpen" class="border-t border-border-muted py-stack-md">
                  <ClientTranscriptsPanel :client-id="String(route.params.clientId)" />
                </div>
              </section>

              <section class="border-b border-border-muted">
                <button type="button" class="flex w-full items-center justify-between px-inline-lg py-stack-md text-left" :aria-expanded="measuresOpen" @click="measuresOpen=!measuresOpen">
                  <div>
                    <h3 class="text-h3 font-semibold text-ink">Measures</h3>
                  </div>
                  <span class="text-body-sm font-semibold text-action-link">{{ measuresOpen ? 'Hide' : 'Open' }}</span>
                </button>
                <div v-if="measuresOpen" class="border-t border-border-muted px-inline-lg py-stack-lg"><ClientMeasuresPanel :client="client" /></div>
              </section>
              <section v-if="meaningfulTimelineEvents.length" id="section-timeline" class="border-b border-border-muted px-inline-lg py-stack-lg">
                <h3 class="text-h3 font-semibold text-ink">Timeline</h3>
                <div class="mt-stack-md space-y-0">
                  <TimelineItem
                    v-for="(event, index) in meaningfulTimelineEvents"
                    :key="event.id"
                    :event-type="event.event_type"
                    :date="formatDate(event.occurred_at)"
                    :description="event.summary"
                    :subject-type="event.subject_type"
                    :subject-id="event.subject_id"
                    :session-id="event.session_id"
                    :is-last="index === meaningfulTimelineEvents.length - 1"
                  />
                </div>
              </section>
            </div>
          </section>

          <section v-if="activeWorkspaceSection === 'record'" id="section-record" aria-label="Documents and client record">
            <div class="space-y-stack-lg">
              <div id="section-documents">
              <button v-if="!client.archived && sessions.length" type="button" class="mb-3 text-body-sm text-action-link" @click="newDocument('across_session_review')">Create a clinical report</button>
                <ClientDocumentsPanel
                  :documents="documents"
                  :loading="documentsLoading"
                  :error="documentsError"
                  :archived="client.archived"
                  :focus-document-id="focusDocumentId"
                  @create="newDocument"
                  @edit="editDocument"
                  @download="downloadDocument"
                />
              </div>



              <section class="border-b border-border-muted">
                <button type="button" class="flex w-full items-center justify-between px-inline-lg py-stack-md text-left" :aria-expanded="resourcesOpen" @click="resourcesOpen=!resourcesOpen">
                  <div>
                    <h3 class="text-h3 font-semibold text-ink">Resources</h3>
                  </div>
                  <span class="text-body-sm font-semibold text-action-link">{{ resourcesOpen ? 'Hide' : 'Open' }}</span>
                </button>
                <div v-if="resourcesOpen" class="border-t border-border-muted px-inline-lg py-stack-lg"><ClientResourcesPanel :client="client" /></div>
              </section>

              <section v-show="detailsOpen" id="section-details" class="border-b border-border-muted">
                <button type="button" class="flex w-full items-center justify-between px-inline-lg py-stack-md text-left" :aria-expanded="detailsOpen" @click="detailsOpen=!detailsOpen">
                  <div>
                    <h3 class="text-h3 font-semibold text-ink">Client details</h3>
                  </div>
                  <span class="text-body-sm font-semibold text-action-link">{{ detailsOpen ? 'Hide' : 'Open' }}</span>
                </button>
                <div v-if="detailsOpen" class="border-t border-border-muted px-inline-lg py-stack-lg"><ClientDetails :client="client" @updated="client = $event" /></div>
              </section>
            </div>
          </section>
        </div>
      </div>

      <NewDocument v-if="choosingDocument && !client.archived" :key="client.id" :client="client" @close="choosingDocument=false" @show-documents="showDocuments" @saved="documentSaved" />
      <ClientDocumentComposer
        v-if="documentComposerOpen"
        :client="client"
        :client-email="client?.email || ''"
        :document="editingDocument"
        :initial-document-type="newDocumentType"
        :start-with-entire-history="startWithEntireHistory"
        @close="closeDocumentComposer"
        @saved="documentSaved"
        @show-documents="showDocuments"
      />
    </template>
  </div>
</template>

<script setup>
import PracticeReflection from '../components/workspace/PracticeReflection.vue'
import NewDocument from '../components/documents/NewDocument.vue'
const choosingDocument=ref(false)


import { computed, ref, onMounted, onBeforeUnmount, nextTick, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getClient, getCurrentTherapistLabel, getTimelineEvents } from '../lib/clients.js'
import { listSessions } from '../lib/sessions.js'
import { listClientAppointments, nextClientAppointment } from '../lib/appointments.js'
import { isUnusableSummary } from '../lib/summarySafety.js'
import { checkSummarySourceSafety, summaryAnchorId, summaryDocumentKind, downloadClientDocument, listClientDocuments, pendingSessionReview } from '../lib/clientDocuments.js'
import { DEFAULT_LENS_ID, getLens } from '../lib/clinicalLenses.js'
import ClientWorkspaceHeader from '../components/workspace/ClientWorkspaceHeader.vue'
import ClientDocumentsPanel from '../components/workspace/ClientDocumentsPanel.vue'
import ClientTranscriptsPanel from '../components/workspace/ClientTranscriptsPanel.vue'
import ClientDocumentComposer from '../components/workspace/ClientDocumentComposer.vue'
import ClientWriting from '../components/workspace/ClientWriting.vue'
import ClientCarePanel from '../components/workspace/ClientCarePanel.vue'
import ClientMeasuresPanel from '../components/workspace/ClientMeasuresPanel.vue'
import ClientResourcesPanel from '../components/workspace/ClientResourcesPanel.vue'
import CurrentCareFocus from '../components/workspace/CurrentCareFocus.vue'
import ClientFollowUps from '../components/workspace/ClientFollowUps.vue'
import TimelineItem from '../components/workspace/TimelineItem.vue'
import ClientDetails from './ClientDetails.vue'
import { useAskHelios } from '../composables/useAskHelios.js'

const route=useRoute(),router=useRouter()
const { registerWorkspaceContext, togglePanel, isPanelOpen } = useAskHelios()
const client=ref(null),loading=ref(true),error=ref('')
const timelineEvents=ref([]),timelineLoading=ref(false)
const documents=ref([]),documentsLoading=ref(false),documentsError=ref(''),documentComposerOpen=ref(false),editingDocument=ref(null),newDocumentType=ref('other'),startWithEntireHistory=ref(false)
const sessions=ref([]),sessionsLoading=ref(false),appointments=ref([]),appointmentsLoading=ref(false),therapistLabel=ref('Current therapist')
const careRefreshKey=ref(0),selectedLensId=ref(DEFAULT_LENS_ID)
const workspaceSections = [
  { id:'now', label:'Overview' },
  { id:'history', label:'Session history' },
  { id:'reflection', label:'Reflect' },
  { id:'record', label:'Documents' }
]
const activeWorkspaceSection=ref('now')
const reflectionVisited=ref(false)
const therapyOpen=ref(false),transcriptsOpen=ref(false),measuresOpen=ref(false),resourcesOpen=ref(false),detailsOpen=ref(false)

const focusExpanded = ref(false)
const sessionsFailed = ref(false)
const reflectionSessions = computed(() => sessions.value.filter(s => ['completed','source_ready'].includes(s.status) && (!isDaniel.value || s.legacyRef?.startsWith('SAMPLE-DANIEL-PRACTICE-'))))
const reviewSessions = computed(() => sessions.value.filter(item => pendingSessionReview(item, documents.value)))
const lastSession = computed(() => sessions.value.find(item => item.status !== 'in_progress'))
const lastExcerpt = ref('')
watch([lastSession, documents], async ([item, docs], previous, onCleanup) => {
  lastExcerpt.value = ''
  if (!item || pendingSessionReview(item, docs)) return
  const doc = docs.find(d => summaryDocumentKind(d) === 'session' && summaryAnchorId(d) === String(item.id))
  if (!doc?.id || isUnusableSummary(doc.content) || typeof doc.content?.body !== 'string') return
  if (doc.status !== 'completed' && !doc.content.summaryGeneration?.reviewedAt) return
  let current = true
  onCleanup(() => { current = false })
  try {
    const result = await checkSummarySourceSafety(doc.id)
    if (current && result.safe === true) {
      const excerpt = doc.content.body.trim()
      lastExcerpt.value = excerpt.length > 260 ? excerpt.slice(0, 260) + '…' : excerpt
    }
  } catch { /* Leave unverified text out of the overview. */ }
})
const recentSessions=computed(()=>sessions.value.slice(0,4))
const meaningfulTimelineEvents=computed(()=>timelineEvents.value.filter(event=>{
  const summary=String(event?.summary||'').trim().toLowerCase()
  if(!summary)return false
  return !['session completed','session recorded','session created'].includes(summary)
}))
import { onboarding } from '../lib/onboarding.js'
const verifiedSamples = ref([])
const guideOpen = ref(false), selected = ref('')
const isDaniel = computed(() => client.value?.reference === 'SAMPLE-003' && verifiedSamples.value.includes(client.value.id))
const prompts = [
  { question: 'What changed for Daniel?', answer: 'Daniel began to notice that expecting rejection was a prediction. Previously, he often left social situations before he could find out how others would respond.' },
  { question: 'What could we revisit next time?', answer: 'Ask whether he noticed the urge to leave during a recent conversation. What did he expect would happen, and what actually happened?' },
  { question: 'What could I take to supervision?', answer: 'When Daniel anticipates rejection, do I feel pulled to reassure him? How might that affect our exploration of what rejection means to him?' }
]
const isSampleClient=computed(()=>/^SAMPLE-\d{3}$/.test(String(client.value?.reference||'')))
const sampleSummaryDocument=computed(()=>documents.value.find(document=>document.documentType==='session_summary'||document.document_type==='session_summary')||null)
const sampleSummaryExcerpt=computed(()=>String(sampleSummaryDocument.value?.content?.body||'').trim().slice(0,420))
const sampleTranscriptSession=computed(()=>sessions.value.find(session=>session.hasTranscript)||null)
const sampleGuide=computed(()=>{
  const reference=String(client.value?.reference||'')
  if(reference==='SAMPLE-001')return{title:'Alex: follow the work across several sessions',description:'This example is designed to show longitudinal Clinical Intelligence: repeated patterns, change over time, transcript-backed Session Captures and a multi-session summary.'}
  if(reference==='SAMPLE-002')return{title:'Priya: see a concise adjustment and bereavement example',description:'This example shows how Therapy Focus and session material can stay tentative, supportive and grounded without turning a normal grief response into a diagnosis.'}
  if(reference==='SAMPLE-003')return{title:'Explore Daniel’s session',description:'Open the latest session to reflect on one conversation, or choose Reflect to compare Daniel’s five fictional appointments.'}
  return{title:'Maya: see how completed work remains available',description:'This archived example shows how historical clinical material remains readable without presenting an active workload.'}
})
const nextAppointment=computed(()=>nextClientAppointment(appointments.value))
const activeSession=computed(()=>sessions.value.find(s=>s.status==='in_progress')||null)
const unresolvedSession=computed(()=>{
  const unresolvedStates=['awaiting_transcript','transcript_received','review_choices_saved']
  return sessions.value.find(s=>pendingSessionReview(s, documents.value)||s.status === 'source_ready'||(s.status==='completed'&&unresolvedStates.includes(s.workflowStatus)))||null
})
const focusDocumentId=computed(()=>typeof route.query.document==='string'?route.query.document:'')

async function loadClient(){
  loading.value=true
  error.value=''
  try{
    client.value=await getClient({clientId:route.params.clientId})
    if (isSampleClient.value) {
      const state = await onboarding('explore')
      verifiedSamples.value = state?.samples || []
    }
    selectedLensId.value=getLens(client.value.preferred_summary_lens || DEFAULT_LENS_ID).id
    const results=await Promise.allSettled([loadTimeline(),refreshDocuments(),loadSessions(),loadAppointments(),loadTherapist()])
    for(const result of results)if(result.status==='rejected')console.error('Client workspace context failed to load:',{code:result.reason?.code||'CONTEXT_LOAD_FAILED'})
    await applyRequestedSection(route.query.tab)
    await openRequestedDocument()
    if(route.hash==='#section-documents') await openWorkspaceSection('record',false)
    if(['1','history'].includes(route.query.prepareClinicalRecord)&&!client.value?.archived){
      newDocument('across_session_review')
      startWithEntireHistory.value=route.query.prepareClinicalRecord==='history'
      const query={...route.query};delete query.prepareClinicalRecord
      await router.replace({name:'ClientWorkspace',params:{clientId:route.params.clientId},query})
    }
  }catch{
    error.value='The client workspace could not be loaded.'
  }finally{
    loading.value=false
  }
}
async function loadTimeline(){if(!route.params.clientId)return;timelineLoading.value=true;try{timelineEvents.value=await getTimelineEvents({clientId:route.params.clientId})}finally{timelineLoading.value=false}}
async function refreshDocuments(){if(!route.params.clientId)return;documentsLoading.value=true;documentsError.value='';try{documents.value=await listClientDocuments(route.params.clientId)}catch(e){documentsError.value='Could not load client documents.';throw e}finally{documentsLoading.value=false}}
async function loadSessions(){sessionsLoading.value=true;sessionsFailed.value=false;try{sessions.value=await listSessions({clientId:route.params.clientId})}catch(err){sessionsFailed.value=true;throw err}finally{sessionsLoading.value=false}}
async function loadAppointments(){appointmentsLoading.value=true;try{appointments.value=await listClientAppointments({clientId:route.params.clientId})}finally{appointmentsLoading.value=false}}
async function loadTherapist(){therapistLabel.value=await getCurrentTherapistLabel()}

const releaseClientAskContext = registerWorkspaceContext(() => {
  const anchor=recentSessions.value[0]
  if(!client.value?.id)return null
  return {
    clientId:String(client.value.id),
    clientName:client.value.display_name||client.value.name||'',
    anchorSessionId:anchor?.id ? String(anchor.id) : null,
    window:'last_three',
    lens:client.value.preferred_summary_lens||'integrative',
    source:'client_workspace'
  }
})
onBeforeUnmount(releaseClientAskContext)
function openSessionWorkspace(session) {
  if (!session?.id || !client.value?.id) return
  const review = pendingSessionReview(session, documents.value)
  router.push({
    name: 'SessionWorkspace',
    params: { clientId: client.value.id, sessionId: session.id },
    ...(review ? { query: review.query } : {})
  })
}
function viewTranscript(session){if(!session?.id||!client.value?.id)return;router.push({name:'SessionWorkspace',params:{clientId:client.value.id,sessionId:session.id},query:{view:'transcript'}})}
function openSampleTranscript(){if(sampleTranscriptSession.value){viewTranscript(sampleTranscriptSession.value);return}openWorkspaceSection('history').then(()=>{transcriptsOpen.value=true})}
function openSampleSummary(){if(sampleSummaryDocument.value&&!client.value?.archived){editDocument(sampleSummaryDocument.value);return}openWorkspaceSection('record')}
function humanReadableState(session) {
  const review = pendingSessionReview(session, documents.value)
  if (review) return review.label
  if (session.status === 'source_ready') return 'Transcript ready for summary.'
  if (session.status === 'in_progress') return 'Draft session notes.'
  return session.completedAt || session.status === 'completed' ? 'Completed.' : 'Recorded.'
}

const practice=ref(null)
async function openFeedback(){
  if(!reflectionSessions.value.length || client.value?.archived) return
  await selectWorkspaceSection('reflection')
  await nextTick()
  await practice.value?.openFeedback()
}
async function openReflection(){
  await selectWorkspaceSection('reflection')
  await nextTick()
  practice.value?.open()
}
function openAcross(){
  const item=reflectionSessions.value.find(s=>s.hasTranscript) || reflectionSessions.value[0]
  if(item) router.push({name:'SessionWorkspace',params:{clientId:client.value.id,sessionId:item.id},query:{summaryKind:'across'}})
}
async function applyRequestedSection(tab){
  if(tab==='Sessions'||tab==='Session history')return openWorkspaceSection('history',false)
  if(tab==='Transcripts'){transcriptsOpen.value=true;return openWorkspaceSection('history',false)}
  if(tab==='Therapy Focus')return openWorkspaceSection('therapy',false)
  if(tab==='Reflect'||tab==='Reflection')return openWorkspaceSection('reflection',false)
  if(tab==='Documents')return openWorkspaceSection('record',false)
  if(!tab||tab==='Overview')return openWorkspaceSection('now',false)
}
watch(()=>route.query.tab,applyRequestedSection)
async function selectWorkspaceSection(section){
  const tab=workspaceSections.find(item=>item.id===section)?.label
  if(!tab)return
  await openWorkspaceSection(section,false)
  if(route.query.tab!==tab)await router.push({name:'ClientWorkspace',params:{clientId:client.value.id},query:{tab}})
}
async function openWorkspaceSection(section, scroll=true){
  activeWorkspaceSection.value = section === 'therapy' ? 'now' : section
  if(section==='reflection')reflectionVisited.value=true
  if (section === 'therapy') {
    therapyOpen.value = true
    focusExpanded.value = true
  }
  if(!scroll)return
  await nextTick()
  document.getElementById(`section-${section}`)?.scrollIntoView({behavior:'smooth',block:'start'})
}
async function scrollToRecordAnchor(id){
  await openWorkspaceSection('record', false)
  await nextTick()
  document.getElementById(`section-${id}`)?.scrollIntoView({behavior:'smooth',block:'start'})
}
async function openRequestedDocument(){
  const documentId=focusDocumentId.value
  if(!documentId)return
  const requested=documents.value.find(document=>document.id===documentId)
  if(!requested)return
  if(client.value?.archived&&requested.status!=='completed'){await scrollToRecordAnchor('documents');return}
  editingDocument.value=requested
  newDocumentType.value=requested.documentType||'other'
  documentComposerOpen.value=true
}
function newDocument(documentType){
  if(client.value?.archived)return
  if(!documentType){choosingDocument.value=true;return}
  editingDocument.value=null;startWithEntireHistory.value=false;newDocumentType.value=documentType||'other';documentComposerOpen.value=true}
function editDocument(document){if(client.value?.archived)return;editingDocument.value=document;newDocumentType.value=document.documentType||'other';documentComposerOpen.value=true}
async function downloadDocument(document){try{await downloadClientDocument(document)}catch{documentsError.value='Could not download this document.'}}
function closeDocumentComposer(){documentComposerOpen.value=false;editingDocument.value=null;newDocumentType.value='other'}
async function documentSaved(){await refreshDocuments()}
async function showDocuments(){closeDocumentComposer();await scrollToRecordAnchor('documents')}

function formatDate(dateString){if(!dateString)return'';return new Date(dateString).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',hour:'2-digit',minute:'2-digit'})}
function formatSessionDate(dateString){if(!dateString)return'';return new Date(dateString).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}
function formatSessionTime(dateString){if(!dateString)return'';return new Date(dateString).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'})}
onMounted(loadClient)
</script>
