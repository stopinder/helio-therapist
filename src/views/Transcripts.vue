<template>
  <div class="flex flex-col h-full bg-surface-canvas overflow-hidden">
    <div v-if="loading" class="flex-1 flex items-center justify-center">
      <div class="flex flex-col items-center gap-4">
        <div class="w-8 h-8 border-4 border-action-primary border-t-transparent rounded-full animate-spin"></div>
        <p class="text-ink-muted animate-pulse">Loading transcripts...</p>
      </div>
    </div>

    <div v-else-if="error" class="flex-1 flex flex-col items-center justify-center p-page text-center">
      <div class="w-16 h-16 bg-state-danger-surface text-state-danger rounded-pill flex items-center justify-center text-h2 mb-stack-md">⚠️</div>
      <h2 class="text-h2 font-semibold text-ink mb-stack-xs">Unable to load Transcripts</h2>
      <p class="text-body text-ink-muted mb-stack-lg max-w-md">{{ error }}</p>
      <button @click="load" class="button-primary ">Retry</button>
    </div>

    <main v-else class="flex-1 overflow-y-auto p-page">
      <div class="inbox-toolbar-shell">
        <div class="inbox-topbar">
          <div v-if="returnClientId">
            <router-link
              :to="{ name: 'ClientWorkspace', params: { clientId: returnClientId }, query: { tab: 'Transcripts' } }"
              class="inbox-control"
            >← Back to client transcripts</router-link>
          </div>
          <div v-else>
            <button type="button" class="inbox-control" @click="goBack">← Back</button>
          </div>
          <div class="inbox-import-actions">
            <button type="button" class="button-primary" :disabled="checkingZoom || importing" :aria-busy="checkingZoom" @click="checkZoomNotes">{{ checkingZoom ? 'Importing Zoom notes…' : 'Import Zoom notes' }}</button>
            <button v-if="!showSessionAudio" type="button" class="button-secondary" :disabled="importing || !!pastedTranscript.trim()" @click="showPasteImport=false;showSessionAudio=true">Session audio</button>
            <button type="button" class="button-secondary" :disabled="importing || showSessionAudio" :aria-expanded="showPasteImport" @click="togglePasteImport">{{ showPasteImport ? 'Close paste' : 'Paste transcript' }}</button>
            <input ref="fileInput" class="sr-only" type="file" accept=".vtt,.txt,text/vtt,text/plain" @change="importTranscriptFile" />
            <button type="button" class="button-secondary" :disabled="importing || showSessionAudio || showPasteImport && !!pastedTranscript.trim()" @click="fileInput?.click()">{{ importing ? 'Importing…' : 'Choose file' }}</button>
          </div>
        </div>

        <SessionAudioCapture v-if="showSessionAudio" @close="showSessionAudio=false" @use-transcript="stageAudioTranscript"/>
        <section v-if="showPasteImport" class="mt-stack-md rounded-panel border border-border-muted bg-surface p-stack-lg" aria-label="Paste transcript">
          <div class="mb-stack-md"><h2 class="text-body font-semibold text-ink">Paste transcript</h2><p class="mt-stack-xs text-body-sm text-ink-muted">Paste a text transcript from Zoom or another source. Only import material you have permission to use. Helios preserves the original and does not analyse it automatically. After import, confirm the client and encounter date in the inbox.</p></div>
          <label for="pasted-transcript" class="sr-only">Transcript text</label>
          <textarea id="pasted-transcript" v-model="pastedTranscript" class="control-field min-h-48 resize-y ph-no-capture" placeholder="Paste the transcript here…" :disabled="importing"></textarea>
          <div class="mt-stack-md flex items-center justify-between gap-inline-md"><p class="text-caption text-ink-muted">Up to 2 MB. Re-importing the same transcript will not create a duplicate.</p><button type="button" class="button-primary shrink-0" :disabled="importing || !pastedTranscript.trim()" @click="importPastedTranscript">{{ importing ? 'Importing…' : 'Import pasted transcript' }}</button></div>
        </section>
      </div>

      <p v-if="importError" class="max-w-[68rem] mx-auto mb-stack-md text-body-sm text-state-danger" role="alert">{{ importError }}</p>
      <p v-else-if="importSuccess" class="max-w-[68rem] mx-auto mb-stack-md text-body-sm text-state-success" role="status">{{ importSuccess }}</p>
      <p v-if="needsInboxRefresh" class="max-w-[68rem] mx-auto mb-stack-md text-body-sm text-ink-secondary" role="status">New Zoom material is available. Finish your current assignment, then <button type="button" class="text-action-link underline" @click="refreshInbox">refresh the inbox</button>.</p>
      <TranscriptInbox ref="inboxRef" :clients="clients" :open-transcript-id="openTranscriptId" @client-added="handleClientAdded" />
    </main>
  </div>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter, onBeforeRouteLeave } from 'vue-router'
import SessionAudioCapture from '../components/SessionAudioCapture.vue'
import TranscriptInbox from '../components/TranscriptInbox.vue'
import { listClients } from '../lib/clients.js'
import { authenticatedFetch } from '../lib/api.js'

const route = useRoute()
const router = useRouter()
const clients = ref([])
const loading = ref(true)
const error = ref('')
const importError = ref('')
const importSuccess = ref('')
const importing = ref(false)
const checkingZoom = ref(false)
const fileInput = ref(null)
const inboxRef = ref(null)
const needsInboxRefresh = ref(false)
const showPasteImport = ref(route.query.import === 'paste')
const pastedTranscript = ref('')
const showSessionAudio = ref(false)
function stageAudioTranscript(text){pastedTranscript.value=text;showPasteImport.value=true;showSessionAudio.value=false}
onBeforeRouteLeave(()=>!pastedTranscript.value.trim()||window.confirm('Leave without importing the transcript draft?'))
function beforeUnloadDraft(e){if(pastedTranscript.value.trim()){e.preventDefault();e.returnValue=''}}
onMounted(()=>window.addEventListener('beforeunload',beforeUnloadDraft))
onBeforeUnmount(()=>window.removeEventListener('beforeunload',beforeUnloadDraft))
const MAX_IMPORT_BYTES = 2 * 1024 * 1024
const returnClientId = computed(() => typeof route.query.returnClientId === 'string' ? route.query.returnClientId : '')
const openTranscriptId = computed(() => typeof route.query.transcript === 'string' ? route.query.transcript : null)

function handleClientAdded(client) {
  if(client?.id)clients.value=[...clients.value.filter(item=>item.id!==client.id),client]
}
async function load() {
  loading.value = true
  error.value = ''
  try { clients.value = await listClients() }
  catch (err) { error.value = err.message || 'Failed to initialize transcripts workspace.' }
  finally { loading.value = false }
}

function goBack() {
  if (window.history.length > 1) {
    router.back()
  } else {
    router.push('/')
  }
}

function togglePasteImport() { if (importing.value) return; showPasteImport.value = !showPasteImport.value; importError.value = ''; importSuccess.value = '' }
/** Reload data only if the Inbox is idle; never remount it during an assignment. */
async function refreshInbox(){
  const refreshed=await inboxRef.value?.refreshAfterImport()
  needsInboxRefresh.value=!refreshed
  return !!refreshed
}

async function checkZoomNotes({ silent = false } = {}) {
  checkingZoom.value = true
  if (!silent) { importError.value = ''; importSuccess.value = '' }
  try {
    const response = await authenticatedFetch('/api/zoom/reconcile-my-notes', { method: 'POST' })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || 'Unable to check Zoom Notes.')
    if ((data.imported || 0) > 0 || (data.refreshed || 0) > 0) await refreshInbox()
    if (!silent) {
      if (data.imported > 0) importSuccess.value = `${data.imported} ${data.imported === 1 ? 'transcript' : 'transcripts'} imported from Zoom.`
      else if (data.refreshed > 0) importSuccess.value = `${data.refreshed} existing Zoom ${data.refreshed === 1 ? 'note was' : 'notes were'} refreshed.`
      else importSuccess.value = 'Zoom Notes checked. No missing transcripts found.'
    }
  } catch (err) { if (!silent) importError.value = err.message || 'Unable to check Zoom Notes.' }
  finally { checkingZoom.value = false }
}

async function submitTranscriptImport(filename, text) {
  if (importing.value) return false
  importError.value = ''; importSuccess.value = ''
  if (!text.trim()) { importError.value = 'Paste some transcript text before importing.'; return false }
  if (new Blob([text]).size > MAX_IMPORT_BYTES) { importError.value = 'That transcript is too large to import.'; return false }
  importing.value = true
  try {
    const response = await authenticatedFetch('/api/zoom/transcripts', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ filename, text }) })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || 'Unable to import the transcript.')
    await refreshInbox()
    importSuccess.value = data.duplicate ? 'That transcript is already in your inbox.' : 'Transcript imported. Assign the client when you are ready.'
    return true
  } catch (err) { console.error('[Transcript Import] Failed', err); importError.value = 'Couldn’t import the transcript. Please try again.'; return false }
  finally { importing.value = false }
}

async function importPastedTranscript() { const imported = await submitTranscriptImport('pasted-transcript.txt', pastedTranscript.value); if (imported) { pastedTranscript.value = ''; showPasteImport.value = false } }

async function importTranscriptFile(event) {
  const file = event.target.files?.[0]; event.target.value = ''; if (!file || importing.value) return
  importError.value = ''; importSuccess.value = ''
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (!['vtt', 'txt'].includes(extension)) { importError.value = 'Choose a transcript in .vtt or .txt format.'; return }
  if (file.size > MAX_IMPORT_BYTES) { importError.value = 'That transcript file is too large to import.'; return }
  let text
  try { text = await file.text() }
  catch { importError.value = 'Couldn’t read that file. Choose it again or paste the transcript.'; return }
  await submitTranscriptImport(file.name, text)
}

onMounted(async () => {
  // Zoom reconciliation is explicit on Today / Check Zoom Notes, not an unseen
  // second request that can reset the Inbox while the therapist is working.
  await load()
})
</script>

<style scoped>
.inbox-toolbar-shell { max-width:1040px; margin:0 auto; padding:0 var(--space-page); }
.inbox-topbar { display:flex; flex-wrap:wrap; align-items:center; justify-content:space-between; gap:.5rem 1rem; }
.inbox-import-actions { display:flex; flex-wrap:wrap; align-items:center; gap:.25rem; }
@media (max-width:640px) { .inbox-toolbar-shell { padding:0 1rem; } }
</style>
