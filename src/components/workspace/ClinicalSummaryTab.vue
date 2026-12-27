<template>
  <div class="space-y-stack-md max-w-4xl mx-auto" data-testid="clinical-summary-workspace">

    <div ref="mainHeading" class="space-y-stack-lg">
      <div v-if="['draft', 'ready_for_review'].includes(status)" class="bg-surface-elevated rounded-panel p-4">
        <p v-if="captureLoadError" role="alert">{{ captureLoadError }}</p>
        <details v-if="reviewedCapture && status === 'draft'" class="mb-8 rounded-panel border border-state-info/20 bg-state-info/10 p-4">
          <summary class="cursor-pointer text-action-link">Add from reviewed session capture</summary>
          <p class="mt-1 text-body-sm text-ink-secondary">Use or replace individual draft fields. Session Capture remains separate and unchanged.</p>
          <div class="mt-4 grid gap-3">
            <div v-for="(label, key) in summaryFields" :key="key" class="flex flex-wrap items-start justify-between gap-3 border-t border-state-info/10 pt-3 first:border-0 first:pt-0">
              <div class="min-w-0 flex-1"><p class="text-body-sm font-medium text-ink">{{ label }}</p><p class="mt-0.5 line-clamp-2 text-caption text-ink-muted">{{ reviewedCapture.content[key] || 'No supported material' }}</p></div>
              <button v-if="reviewedCapture.content[key] && summaryData[key] !== reviewedCapture.content[key]" type="button" class="shrink-0 px-3 py-1.5 rounded-control border border-border bg-surface text-caption font-medium text-ink" @click="useCaptureField(key)">{{ summaryData[key] ? 'Replace draft field' : 'Use in draft' }}</button>
              <span v-else-if="reviewedCapture.content[key]" class="text-caption font-medium text-state-success">In draft</span>
            </div>
          </div>
        </details>

        <details ref="importPanel" v-if="status === 'draft'" class="my-3 rounded-control bg-surface-subtle" @toggle="focusImport">
          <summary class="cursor-pointer px-4 py-3 text-action-link font-semibold">Paste or import notes{{ fileText.trim() ? ' · Pending' : '' }}</summary>
          <div class="space-y-3 px-4 pb-4">
            <div class="flex flex-wrap items-center gap-4">
              <button type="button" class="button-secondary" :disabled="!!fileText || reading || !!audioFile" @click="pasteClipboard">Paste from clipboard</button>
              <button type="button" class="text-action-link text-body-sm" :disabled="!!fileText || reading || !!audioFile" @click="$refs.textUpload.click()">Choose a .txt file</button>
              <input ref="textUpload" hidden type="file" accept=".txt,text/plain" @change="readTextFile" />
            </div>
            <div class="space-y-2 border-t border-border pt-3">
              <label class="block text-body-sm font-semibold">Upload a short dictated audio note
                <input type="file" accept=".m4a,.webm,.ogg,.oga,audio/mp4,audio/webm,audio/ogg" class="block mt-2 max-w-full text-body-sm" :disabled="reading || !!fileText || submitting || dictation.busy.value" @change="chooseAudio" />
              </label>
              <p class="text-caption text-ink-secondary">Your own therapist dictation only (not a session recording). Up to 2 minutes and 3 MB. Uses your existing dictation allowance; audio is sent for transcription.</p>
              <template v-if="audioFile">
                <p class="text-body-sm break-words">{{ audioFile.name }}</p>
                <label class="flex items-start gap-2 text-body-sm"><input type="checkbox" v-model="audioConsent" :disabled="reading" class="mt-1" /> I confirm this is my own dictated note and I have permission to send it for transcription.</label>
                <div class="flex flex-wrap gap-3">
                  <button type="button" class="button-secondary" :disabled="!audioConsent || reading || !!fileText || submitting || dictation.busy.value" @click="transcribeAudioFile">{{ reading ? 'Transcribing…' : 'Transcribe audio note' }}</button>
                  <button type="button" class="text-action-link" :disabled="reading" @click="audioFile=null;audioConsent=false;fileError=''">Remove audio</button>
                </div>
              </template>
            </div>
            <textarea ref="importArea" v-model="fileText" @input="fileError=''" :readonly="reading || !!audioFile" rows="5"
              aria-label="Text to add to your draft" placeholder="Paste your notes here (Ctrl+V or ⌘V)…"
              class="block w-full resize-y rounded-control border border-border bg-surface p-3 text-body-sm text-ink focus:ring-2 focus:ring-action-link"></textarea>
            <p v-if="fileError || inputError" class="text-body-sm text-state-danger" role="alert">{{fileError || inputError}}</p>
            <p class="text-caption text-ink-secondary">{{ reading ? 'Processing note…' : 'Up to 100 KB. Check the client and wording before adding. Existing notes will be kept.' }}</p>
            <div class="flex flex-wrap items-end gap-3">
              <label class="flex flex-col gap-1 text-body-sm font-semibold">Add to
                <select v-model="fileField" class="rounded-control border border-border bg-surface p-2 text-ink">
                  <option v-for="(label,key) in summaryFields" :key="key" :value="key">{{ label }}</option>
                </select>
              </label>
              <button type="button" class="button-primary disabled:opacity-50" :disabled="!canAppend" @click="appendFile">Add to draft</button>
              <button type="button" class="text-action-link" @click="clearFile">Cancel</button>
            </div>
          </div>
        </details>
        <div v-if="incomingNote" class="mb-4 space-y-3 rounded-panel border border-border p-4">
          <p>Your record already has text. Keep it or append the reviewed note below.</p>
          <pre class="whitespace-pre-wrap max-h-48 overflow-auto text-body-sm">{{ incomingNote }}</pre>
          <button type="button" class="button-secondary" :disabled="submitting || dictation.busy.value" @click="appendNote">Append to clinical note</button>
          <button type="button" class="text-action-link" @click="incomingNote=''">Keep existing record</button>
        </div>
        <p v-if="noteMessage" role="status" class="mb-3 text-body-sm">{{ noteMessage }}</p>
        <!-- Editor Fields -->
        <div class="grid grid-cols-1 gap-6">
          <div v-for="(label, key) in visibleFields" :key="key" class="space-y-2">
            <label :for="key" class="text-body-sm font-semibold text-ink">
              {{ label }}
            </label>
            <div class="relative">
              <textarea
                ref="firstField"
                :id="key"
                v-model="summaryData[key]"
                @focus="!expanded.includes(key) && expanded.push(key)" @input="onClinicalFieldEdited(key)"
                :rows="key==='sessionThemes' ? 8 : 3"
                style="field-sizing: content; min-height: 5rem"
                :placeholder="key==='sessionThemes' ? 'Write, paste or dictate what matters from this session…' : ''"
                :disabled="dictation.busy.value || submitting || status!=='draft'"
                class="w-full p-3 pr-12 rounded-control border border-border bg-surface focus:ring-2 focus:ring-action-link focus:border-action-link outline-none transition-all text-body-sm text-ink disabled:opacity-60"
              ></textarea>
              <div v-if="status === 'draft'" class="absolute bottom-2 right-2">
                <WhisperMicButton
                  :recording="dictationTargetKey === key && dictation.recording.value"
                  :transcribing="dictationTargetKey === key && dictation.transcribing.value"
                  :disabled="submitting || reading || (dictation.busy.value && dictationTargetKey !== key)"
                  :label="`Dictate ${label.toLowerCase()}`"
                  @toggle="toggleDictation(key)"
                />
              </div>
            </div>
            <p v-if="dictationTargetKey === key && dictation.error.value" class="text-caption text-state-danger" role="alert">{{ dictation.error.value }}</p>
          </div>
        </div>
        <div v-if="status==='draft'" class="mt-4 flex flex-wrap gap-3 text-body-sm">
          <button v-for="key in ['riskSafeguarding','planNextSession'].filter(k => !visibleFields[k])"
            :key="key" type="button" class="text-action-link" @click="addSection(key)">+ {{ summaryFields[key] }}</button>
          <details v-if="moreSections.length">
            <summary class="cursor-pointer text-action-link">More sections</summary>
            <button v-for="key in moreSections" :key="key" type="button" class="block py-2 text-action-link"
              @click="addSection(key)">+ {{ summaryFields[key] }}</button>
          </details>
        </div>
        <!-- Legacy Plain Text Display in Editor -->
        <div v-if="legacyNotes" class="mt-8 pt-8 border-t border-border">
          <h4 class="text-caption font-bold text-ink-muted uppercase tracking-wider mb-4">Legacy Session Notes</h4>
          <div class="p-4 rounded-control border border-border bg-surface-muted text-body-sm text-ink whitespace-pre-wrap leading-relaxed">
            {{ legacyNotes }}
          </div>
        </div>

        <label v-if="hasAcceptedSuggestions && status === 'draft'" class="mt-6 flex items-start gap-3 rounded-panel border border-border p-4 text-body-sm">
          <input type="checkbox" v-model="evidenceReviewed" class="mt-1 h-4 w-4" />
          <span>I have checked the suggested wording against its supporting records, including any uncertainty. These are my reviewed clinical notes, not automatically approved AI conclusions.</span>
        </label>
        <p v-if="hasAcceptedSuggestions && !evidenceReviewed && status === 'draft'" class="text-caption text-ink-muted">Review the imported fields before marking the draft ready.</p>
        <div class="mt-5 pt-4 border-t border-border-muted flex flex-wrap items-center justify-end gap-3">
          <p v-if="saveMessage" class="text-caption text-state-success font-medium animate-pulse flex-1 self-center" aria-live="polite">
            {{ saveMessage }}
          </p>
          <button 
            @click="saveDraft"
            :disabled="submitting || dictation.busy.value"
            class="px-inline-lg py-stack-sm bg-surface-elevated border border-border text-body-sm font-medium text-ink rounded-control hover:bg-surface-subtle transition-colors disabled:opacity-50"
          >
            Save draft
          </button>
          <button 
            v-if="status === 'draft'"
            @click="markReady"
            :disabled="reading || !!audioFile || !!fileText.trim() || !hasNoteText || !!incomingNote || submitting || dictation.busy.value || (hasAcceptedSuggestions && !evidenceReviewed)"
            class="button-primary "
          >
            Review and approve
          </button>
        </div>
      </div>

      <!-- Approved Record View -->
      <div v-if="status === 'approved_record' || status === 'amendment_approved' || status.startsWith('amendment_')" class="space-y-stack-lg">
        <div class="bg-surface-elevated rounded-panel p-4">
          <NoticeBanner 
            type="success"
            message="This approved record is read-only. Corrections must be added through an amendment."
            icon="🔒"
          />

          <ClinicalRecordMetadata 
            :version="1" 
            :timestamp="approvedRecord.timestamp"
            :author="therapistName"
          />

          <ApprovedClinicalRecordView 
            :fields="summaryFields"
            :data="approvedRecord.content"
          />

          <!-- Legacy Plain Text Display -->
          <div v-if="legacyNotes" class="mt-8 pt-8 border-t border-border">
            <h4 class="text-caption font-bold text-ink-muted uppercase tracking-wider mb-4">Legacy Session Notes</h4>
            <div class="p-4 rounded-control border border-border bg-surface-muted text-body-sm text-ink whitespace-pre-wrap leading-relaxed">
              {{ legacyNotes }}
            </div>
          </div>

          <!-- Amendment display when approved -->
          <div v-if="status === 'amendment_approved'" class="mt-8 pt-8 border-t-2 border-dashed border-border-muted">
            <h4 class="text-h3 font-semibold text-ink mb-6 flex items-center gap-2">
              <span class="text-action-link">⟳</span> Record Amendment 1
            </h4>
            <div class="space-y-6">
              <div class="space-y-2">
                <h5 class="text-caption font-bold text-ink-muted uppercase tracking-wider">Amendment Reason</h5>
                <div class="p-4 rounded-control border border-border-muted bg-surface-reflection italic text-body-sm text-ink">
                  {{ approvedAmendment.reason }}
                </div>
              </div>
              <div class="space-y-2">
                <h5 class="text-caption font-bold text-ink-muted uppercase tracking-wider">Amendment Content</h5>
                <div class="p-4 rounded-control border border-border-muted bg-surface-subtle text-body-sm text-ink leading-relaxed">
                  {{ approvedAmendment.content }}
                </div>
              </div>
            </div>
            <div class="mt-6 text-caption text-ink-muted">
              Approved by: {{ therapistName || 'Therapist' }} • {{ approvedAmendment.timestamp }}
            </div>
          </div>

          <div class="mt-8 pt-6 border-t border-border flex flex-wrap gap-3">
            <button 
              v-if="status === 'approved_record'"
              @click="startAmendment"
              class="button-primary "
            >
              Create Record Amendment
            </button>
            <div class="flex-1"></div>
            <button class="px-inline-lg py-stack-sm bg-surface border border-border text-body-sm font-medium text-ink rounded-control hover:bg-state-hover transition-colors">
              Print
            </button>
            <button class="px-inline-lg py-stack-sm bg-surface border border-border text-body-sm font-medium text-ink rounded-control hover:bg-state-hover transition-colors">
              Export PDF
            </button>
          </div>
        </div>

        <!-- Amendment Editor -->
        <div v-if="['amendment_draft', 'amendment_ready_for_review'].includes(status)" class="bg-surface-elevated rounded-panel p-4 animate-in slide-in-from-bottom-4 duration-300">
          <h3 class="text-h3 font-semibold text-ink mb-6">New Record Amendment</h3>
          
          <div v-if="status === 'amendment_ready_for_review'" class="mb-8 p-6 bg-state-selected border border-action-link/30 rounded-panel">
            <h4 class="text-body-sm font-bold text-action-link uppercase tracking-wider mb-2">Review Amendment</h4>
            <div class="space-y-4">
              <label class="flex items-start gap-3 cursor-pointer group">
                <input 
                  type="checkbox" 
                  v-model="reviewConfirmed"
                  class="mt-1 h-4 w-4 rounded border-border text-action-link focus:ring-state-focus-ring"
                >
                <span class="text-body-sm text-ink group-hover:text-action-link transition-colors font-medium">
                  I have reviewed this amendment and confirm it should be appended to the clinical record.
                </span>
              </label>
              <div class="flex gap-3">
                <button 
                  @click="approveAmendment"
                  :disabled="!reviewConfirmed || amendmentDictation.busy.value"
                  class="button-primary "
                >
                  Approve Amendment
                </button>
                <button 
                  @click="status = 'amendment_draft'"
                  class="px-inline-lg py-3 bg-surface border border-border text-body-sm font-medium text-ink rounded-control hover:bg-state-hover transition-colors"
                >
                  Return to Amendment Draft
                </button>
              </div>
            </div>
          </div>

          <div class="space-y-6">
            <div class="space-y-2">
              <label for="amendment-reason" class="text-body-sm font-semibold text-ink">Amendment Reason</label>
              <div class="relative">
                <textarea
                  id="amendment-reason"
                  v-model="amendmentData.reason"
                  :disabled="status === 'amendment_ready_for_review' || amendmentDictation.busy.value"
                  rows="2"
                  class="w-full p-3 pr-12 rounded-control border border-border bg-surface-reflection focus:ring-2 focus:ring-state-reflection-focus outline-none transition-all text-body-sm text-ink"
                  placeholder="Reason for this amendment (e.g., factual correction, additional context)..."
                ></textarea>
                <div v-if="status === 'amendment_draft'" class="absolute bottom-2 right-2"><WhisperMicButton :recording="amendmentDictationTarget === 'reason' && amendmentDictation.recording.value" :transcribing="amendmentDictationTarget === 'reason' && amendmentDictation.transcribing.value" :disabled="amendmentDictation.busy.value && amendmentDictationTarget !== 'reason'" label="Dictate amendment reason" @toggle="toggleAmendmentDictation('reason')" /></div>
              </div>
            </div>
            <div class="space-y-2">
              <label for="amendment-content" class="text-body-sm font-semibold text-ink">Amendment Content</label>
              <div class="relative">
                <textarea
                  id="amendment-content"
                  v-model="amendmentData.content"
                  :disabled="status === 'amendment_ready_for_review' || amendmentDictation.busy.value"
                  rows="6"
                  class="w-full p-3 pr-12 rounded-control border border-border bg-surface focus:ring-2 focus:ring-action-link outline-none transition-all text-body-sm text-ink"
                  placeholder="Enter the amendment content here..."
                ></textarea>
                <div v-if="status === 'amendment_draft'" class="absolute bottom-2 right-2"><WhisperMicButton :recording="amendmentDictationTarget === 'content' && amendmentDictation.recording.value" :transcribing="amendmentDictationTarget === 'content' && amendmentDictation.transcribing.value" :disabled="amendmentDictation.busy.value && amendmentDictationTarget !== 'content'" label="Dictate amendment content" @toggle="toggleAmendmentDictation('content')" /></div>
              </div>
            </div>
          </div>

          <div class="mt-5 pt-4 border-t border-border-muted flex flex-wrap items-center justify-end gap-3">
            <button 
              @click="saveDraft"
              :disabled="amendmentDictation.busy.value"
              class="px-inline-lg py-stack-sm bg-surface-elevated border border-border text-body-sm font-medium text-ink rounded-control hover:bg-surface-subtle transition-colors"
            >
              Save Amendment Draft
            </button>
            <button 
              v-if="status === 'amendment_draft'"
              @click="status = 'amendment_ready_for_review'"
              :disabled="amendmentDictation.busy.value"
              class="button-primary "
            >
              Mark Amendment Ready for Review
            </button>
          </div>
        </div>

        <!-- Record History -->
        <RecordHistoryPanel :history="recordHistory" />
      </div>
    </div>

    <!-- Approval Confirmation Dialog -->
    <ApprovalConfirmationDialog session-record :key="session.id" 
      :isOpen="isApprovalDialogOpen"
      title="Approve clinical record"
      confirmation-label="I have reviewed this clinical record and confirm it accurately represents the session."
      confirm-button-label="Approve record and complete session"
      message="Approve this clinical record and complete the session?"
      @confirm="confirmApproval"
      @close="isApprovalDialogOpen = false; if (!submitting) status = 'draft'" 
    >
      <div class="space-y-4 break-words">
        <section v-for="(label,key) in filledFields" :key="key">
          <h4 class="font-semibold">{{ label }}</h4>
          <p class="whitespace-pre-wrap">{{ summaryData[key] }}</p>
        </section>
        <section v-if="legacyNotes"><h4>Earlier notes</h4><p class="whitespace-pre-wrap">{{ legacyNotes }}</p></section>
      </div>
    </ApprovalConfirmationDialog>
  </div>
</template>

<script setup>
import { ref, reactive, computed, nextTick, watch, onMounted, onBeforeUnmount } from 'vue';
import { RouterLink } from 'vue-router';
import StatusBadge from './StatusBadge.vue';
import ClinicalWorkflowIndicator from './ClinicalWorkflowIndicator.vue';
import ClinicalRecordMetadata from './ClinicalRecordMetadata.vue';
import RecordHistoryPanel from './RecordHistoryPanel.vue';
import ApprovalConfirmationDialog from './ApprovalConfirmationDialog.vue';
import ApprovedClinicalRecordView from './ApprovedClinicalRecordView.vue';
import NoticeBanner from './NoticeBanner.vue';
import WhisperMicButton from '../ui/WhisperMicButton.vue';
import { appendDictation, useWhisperDictation } from '../../composables/useWhisperDictation.js';
import { saveSessionDraft, completeSessionRecord } from '../../lib/sessions.js';
import { authenticatedFetch } from '../../lib/api.js';
import { transcribeAudioNote } from '../../lib/audioNoteImport.js';
import { getSessionCapture } from '../../lib/sessionCaptures.js';

const props = defineProps({
  validateSource: Function,
  session: {
    type: Object,
    required: true
  },
  therapistName: {
    type: String,
    default: ''
  }
});

const emit = defineEmits(['update:session']);

const status = ref('draft');
const saveMessage = ref('');
const firstField = ref(null);
const mainHeading = ref(null);
const reviewConfirmed = ref(false);
const isApprovalDialogOpen = ref(false);
const submitting = ref(false);
const legacyNotes = ref('');
const dictationTargetKey = ref('');
const reviewedCapture = ref(null);
const captureLoadError = ref('');
const acceptedEvidence = reactive({});
const evidenceReviewed = ref(false);
let captureRequestVersion = 0;
const hasAcceptedSuggestions = computed(() => Object.keys(acceptedEvidence).length > 0);
function clearAcceptedEvidence(){for(const key of Object.keys(acceptedEvidence))delete acceptedEvidence[key];evidenceReviewed.value=false;}
function onClinicalFieldEdited(key){
  // Evidence is linked to imported wording. After a clinician edits it, the earlier quote cannot be presented as proof of the edited wording.
  delete acceptedEvidence[key];evidenceReviewed.value=false;reviewConfirmed.value=false;
  if(status.value==='ready_for_review')status.value='draft';
}


const audioFile = ref(null)
const audioConsent = ref(false)
const fileText = ref('')
const fileField = ref('sessionThemes')
const fileError = ref('')
const reading = ref(false)
const importPanel = ref(null)
const importArea = ref(null)
const inputError = computed(()=>fileText.value.includes('\0') ? 'Use plain text only.' :
  new TextEncoder().encode(fileText.value).length > 100000 ? 'Reduce the text to 100 KB or less.' : '')
const canAppend = computed(()=>status.value==='draft' && !submitting.value && !dictation.busy.value &&
  !reading.value && !inputError.value && !!fileText.value.trim() && Object.hasOwn(summaryFields,fileField.value))
let fileRequest = 0
function focusImport(){
  if(importPanel.value?.open)importArea.value?.focus({preventScroll:true})
}
function clearFile() {
  fileRequest++
  reading.value=false
  fileText.value=fileError.value=''
  audioFile.value=null
  audioConsent.value=false
  fileField.value='sessionThemes'
  if(importPanel.value)importPanel.value.open=false
}
watch(status, clearFile)
onBeforeUnmount(clearFile)
async function readImport(read, fallback) {
  if(fileText.value || reading.value || audioFile.value)return
  const request=++fileRequest
  reading.value=true
  fileError.value=''
  try {
    const value=await read()
    if(!value?.trim() || value.includes('\0'))throw Error()
    if(request===fileRequest && !fileText.value)fileText.value=value
  } catch {
    if(request===fileRequest)fileError.value=fallback
  } finally {
    if(request===fileRequest){reading.value=false; focusImport()}
  }
}
function chooseAudio(event){
  const file=event.target.files?.[0]
  event.target.value=''
  if(file && !reading.value && !fileText.value){
    audioFile.value=file
    audioConsent.value=false
    fileError.value=''
  }
}
async function transcribeAudioFile(){
  if(!audioFile.value || !audioConsent.value || reading.value || fileText.value || submitting.value || dictation.busy.value || status.value!=='draft')return
  const request=++fileRequest
  reading.value=true
  fileError.value=''
  try{
    const value=await transcribeAudioNote(audioFile.value,{consent:audioConsent.value,send:authenticatedFetch})
    if(request===fileRequest){fileText.value=value;audioFile.value=null;audioConsent.value=false}
  }catch(e){if(request===fileRequest)fileError.value=e.message || 'Unable to transcribe this note.'}
  finally{if(request===fileRequest){reading.value=false;focusImport()}}
}
function pasteClipboard(){
  return readImport(()=>navigator.clipboard.readText(),'Paste directly into the box using Ctrl+V, ⌘V or your device’s Paste command.')
}
function readTextFile(event) {
  const file=event.target.files?.[0]
  event.target.value=''
  if(!file)return
  return readImport(()=>{
    if(!/\.txt$/i.test(file.name) || file.size>100000)throw Error()
    return file.text()
  },'Choose a non-empty .txt file up to 100 KB.')
}
function appendFile() {
  if(!canAppend.value)return
  const key=fileField.value
  summaryData[key]=[summaryData[key],fileText.value.trim()].filter(Boolean).join('\n\n')
  noteMessage.value='Text added to '+summaryFields[key]+'.'
  onClinicalFieldEdited(key)
  clearFile()
}

// Keep the stored key for compatibility with existing records.
const expanded = ref([])
const filledFields = computed(() => Object.fromEntries(Object.entries(summaryFields).filter(([key]) => summaryData[key]?.trim?.())))
const visibleFields = computed(() => Object.fromEntries(Object.entries(summaryFields).filter(([key]) =>
  key==='sessionThemes' || expanded.value.includes(key) || filledFields.value[key])))
const moreSections = computed(() => Object.keys(summaryFields).filter(key =>
  !visibleFields.value[key] && !['riskSafeguarding','planNextSession'].includes(key)))
function addSection(key) {
  if (!expanded.value.includes(key)) expanded.value.push(key)
  nextTick(() => document.getElementById(key)?.focus())
}
const summaryFields = {
  sessionThemes: 'Clinical note',
  presentingConcerns: 'Presenting concerns',
  interventionsUsed: 'Interventions used',
  clientResponse: 'Client response',
  riskSafeguarding: 'Risk and safeguarding',
  progressGoals: 'Changes or developments',
  planNextSession: 'Anything to carry forward?'
};

const summaryData = reactive({
  presentingConcerns: '',
  sessionThemes: '',
  interventionsUsed: '',
  clientResponse: '',
  riskSafeguarding: '',
  progressGoals: '',
  planNextSession: ''
});
const dictation = useWhisperDictation({
  onText: (text, key) => {
    if (!key || !(key in summaryData)) return;
    summaryData[key] = appendDictation(summaryData[key], text, '\n');
    onClinicalFieldEdited(key);
  }
});

onMounted(async () => {
  loadFromSession();
  await loadReviewedCapture();
});

async function loadReviewedCapture() {
  const version=++captureRequestVersion;
  const sessionId=props.session.id,clientId=props.session.clientId;
  captureLoadError.value = '';
  try {
    const capture = await getSessionCapture({ sessionId, clientId });
    if(version!==captureRequestVersion||props.session.id!==sessionId||props.session.clientId!==clientId)return;
    reviewedCapture.value = capture?.status === 'reviewed' ? capture : null;
  } catch (error) {
    if(version!==captureRequestVersion)return;
    console.error('Failed to load reviewed Session Capture:', error);
    captureLoadError.value = 'Reviewed Session Capture could not be loaded.';
  }
}

const loadFromSession = () => {
  if (!props.session) return;

  // Sync internal status with session status
  if (props.session.status === 'completed') {
    status.value = 'approved_record';
    
    // Load approved record content
    if (props.session.notes) {
      try {
        const parsed = JSON.parse(props.session.notes);
        if (parsed && typeof parsed === 'object') {
          approvedRecord.content = { ...parsed };
          delete approvedRecord.content.legacyNotes;
          legacyNotes.value = parsed.legacyNotes || '';
        } else {
          legacyNotes.value = props.session.notes;
        }
      } catch (e) {
        legacyNotes.value = props.session.notes;
      }
    }
    approvedRecord.timestamp = props.session.completedAt ? new Date(props.session.completedAt).toLocaleString() : '';
    return;
  }

  if (!props.session.notes) {
    status.value = 'draft';
    return;
  }

  try {
    const parsed = JSON.parse(props.session.notes);
    if (parsed && typeof parsed === 'object') {
      generatedFrom.value=parsed.generatedFrom || null
      Object.keys(summaryData).forEach(key => {
        if (parsed[key] !== undefined) {
          summaryData[key] = parsed[key];
        }
      });
      legacyNotes.value = parsed.legacyNotes || '';
      clearAcceptedEvidence();
      const provenance = parsed.aiSuggestionProvenance;
      if (provenance && typeof provenance === 'object' && !Array.isArray(provenance)) {
        for (const key of Object.keys(summaryFields)) {
          if (Array.isArray(provenance[key]) && provenance[key].length <= 4) acceptedEvidence[key] = provenance[key];
        }
      }
      evidenceReviewed.value = parsed.aiEvidenceReviewed === true;
    } else {
      legacyNotes.value = props.session.notes;
    }
  } catch (e) {
    // Plain text or invalid JSON
    legacyNotes.value = props.session.notes;
  }
};

// Re-load if session changes externally (e.g. from another tab/component)
watch([() => props.session?.id, () => props.session?.clientId], () => {
  clearFile()
  generatedFrom.value=null;expanded.value=[];incomingNote.value='';noteMessage.value='';isApprovalDialogOpen.value=false;status.value='draft';Object.keys(summaryData).forEach(key=>summaryData[key]='');legacyNotes.value='';reviewedCapture.value=null;captureLoadError.value='';
  clearAcceptedEvidence();
  loadFromSession();void loadReviewedCapture();
});
watch(() => props.session?.notes, (newNotes, oldNotes) => {
  if (newNotes !== oldNotes) {
    loadFromSession();
  }
});

const amendmentData = reactive({
  reason: '',
  content: ''
});
const amendmentDictationTarget = ref('');
const amendmentDictation = useWhisperDictation({
  onText: (text, key) => {
    if (!key || !(key in amendmentData)) return;
    amendmentData[key] = appendDictation(amendmentData[key], text, '\n');
  }
});
function toggleAmendmentDictation(key) {
  if (!amendmentDictation.recording.value) {
    amendmentDictationTarget.value = key;
    amendmentDictation.resetError();
  }
  amendmentDictation.toggle(key);
}

// Snapshot storage
const approvedRecord = reactive({
  timestamp: '',
  content: {}
});

const approvedAmendment = reactive({
  timestamp: '',
  reason: '',
  content: ''
});

const recordHistory = computed(() => {
  const history = [];
  const authorName = props.therapistName || 'Therapist';
  
  if (status.value === 'approved_record' || status.value === 'amendment_draft' || status.value === 'amendment_ready_for_review' || status.value === 'amendment_approved') {
    history.push({
      title: 'Version 1',
      status: 'approved_record',
      statusLabel: 'Approved',
      author: authorName,
      approvedDate: approvedRecord.timestamp
    });
  }

  if (status.value === 'amendment_draft') {
    history.push({
      title: 'Amendment 1',
      status: 'amendment_draft',
      statusLabel: 'Draft',
      author: authorName,
      createdDate: new Date().toLocaleString()
    });
  } else if (status.value === 'amendment_ready_for_review') {
    history.push({
      title: 'Amendment 1',
      status: 'amendment_ready_for_review',
      statusLabel: 'Ready for Review',
      author: authorName,
      createdDate: new Date().toLocaleString()
    });
  } else if (status.value === 'amendment_approved') {
    history.push({
      title: 'Amendment 1',
      status: 'amendment_approved',
      statusLabel: 'Approved',
      author: authorName,
      approvedDate: approvedAmendment.timestamp,
      reason: approvedAmendment.reason
    });
  }

  return history;
});

const statusLabel = computed(() => {
  switch (status.value) {
    case 'not_started': return 'Not Started';
    case 'draft': return 'Draft';
    case 'ready_for_review': return 'Ready for Review';
    case 'approved_record': return 'Approved';
    case 'amendment_draft': return 'Amendment Draft';
    case 'amendment_ready_for_review': return 'Amendment Review';
    case 'amendment_approved': return 'Amendment Approved';
    default: return status.value;
  }
});

const pageTitle = computed(() => {
  switch (status.value) {
    case 'draft': return 'Draft Clinical Record';
    case 'ready_for_review': return 'Review Clinical Record';
    case 'approved_record': return 'Clinical Record';
    case 'amendment_draft':
    case 'amendment_ready_for_review':
    case 'amendment_approved': return 'Clinical Record & Amendment';
    default: return 'Clinical Record';
  }
});

const incomingNote=ref(''),noteMessage=ref('')
function useNote(id,body){
  if(id!==props.session.id || !body?.trim() || !['not_started','draft'].includes(status.value) ||
     props.session.status==='completed' || submitting.value || dictation.busy.value || isApprovalDialogOpen.value)return false
  status.value='draft'
  reviewConfirmed.value=false

  incomingNote.value=''
  noteMessage.value=''
  if(summaryData.sessionThemes.includes(body)){
    noteMessage.value='This note is already in your record.'
  }else if(Object.values(summaryData).some(Boolean) || legacyNotes.value){
    incomingNote.value=body
  }else{
    incomingNote.value=body
    appendNote()
  }
  return true
}
function appendNote(){
  if(!incomingNote.value || status.value!=='draft')return
  if(!summaryData.sessionThemes.includes(incomingNote.value)){
    summaryData.sessionThemes=[summaryData.sessionThemes,incomingNote.value].filter(Boolean).join('\n\n')
    onClinicalFieldEdited('sessionThemes')
  }
  incomingNote.value=''
  noteMessage.value='Reviewed note added. Edit it here before approval.'
}
const generatedFrom=ref(null)
function startGeneratedDraft(id,body,sourceId,generationId){
  if(!sourceId || !body?.trim() || id!==props.session.id || props.session.status==='completed' ||
    status.value!=='draft' || submitting.value || dictation.busy.value || isApprovalDialogOpen.value ||
    reading.value || audioFile.value || fileText.value || incomingNote.value || legacyNotes.value || Object.values(summaryData).some(Boolean))return false
  summaryData.sessionThemes=body
  generatedFrom.value={sourceId,generationId}
  noteMessage.value='AI draft · Review before approval.'
  return true
}
defineExpose({useNote,startGeneratedDraft})
function useCaptureField(key) {
  const suggestion = reviewedCapture.value?.content?.[key];
  if (suggestion && (!summaryData[key] || window.confirm('Replace the existing text in this section?'))) { summaryData[key] = suggestion;delete acceptedEvidence[key];evidenceReviewed.value=false; }
}

function toggleDictation(key) {
  if (status.value !== 'draft') return;
  if (!dictation.recording.value) {
    dictationTargetKey.value = key;
    dictation.resetError();
  }
  dictation.toggle(key);
}

const saveDraft = async () => {
  if (submitting.value || dictation.busy.value) return false;
  submitting.value = true;
  saveMessage.value = 'Saving…';
  
  try {
    const payload = {
      ...summaryData,
      ...(generatedFrom.value ? {generatedFrom:generatedFrom.value} : {}),
      legacyNotes: legacyNotes.value,
      aiSuggestionProvenance: {...acceptedEvidence},
      aiEvidenceReviewed:hasAcceptedSuggestions.value ? evidenceReviewed.value : false
    };
    
    const updatedSession = await saveSessionDraft(
      props.session,
      JSON.stringify(payload)
    );
    
    emit('update:session', updatedSession);
    saveMessage.value = 'Draft saved.';
    return true;
  } catch (error) {
    console.error('Failed to save clinical summary draft:', error);
    if (error.code === 'DEMO_CLINICAL_CONTENT') {
      saveMessage.value = 'Demonstration content [DEMO] cannot be saved.';
    } else {
      saveMessage.value = 'Failed to save.';
    }
    return false;
  } finally {
    submitting.value = false;
    setTimeout(() => {
      if (saveMessage.value !== 'Saving…') {
        saveMessage.value = '';
      }
    }, 3000);
  }
};

const hasNoteText=computed(()=>Object.values(summaryData).some(v=>typeof v==='string' && v.trim()) || !!legacyNotes.value?.trim?.())
const markReady = async () => {
  if (reading.value || audioFile.value || fileText.value.trim() || !hasNoteText.value || incomingNote.value || dictation.busy.value || (hasAcceptedSuggestions.value && !evidenceReviewed.value)) return;
  reviewConfirmed.value=false;
  status.value = 'ready_for_review';
  if(status.value!=='ready_for_review' || incomingNote.value || props.session.status==='completed')return;
  if(hasAcceptedSuggestions.value && !evidenceReviewed.value)return;
  // Always save latest draft before opening approval dialog to ensure data is persistent
  if(!await saveDraft()) { status.value='draft'; return; }
  await nextTick();
  if(status.value!=='ready_for_review')return;
  isApprovalDialogOpen.value = true;
};

const confirmApproval = async () => {
  if(!isApprovalDialogOpen.value)return;
  if(status.value!=='ready_for_review' || incomingNote.value || props.session.status==='completed')return;
  if (submitting.value || (hasAcceptedSuggestions.value && !evidenceReviewed.value)) return;
  submitting.value = true;
  saveMessage.value = 'Approving…';

  try {
    const payload = {
      ...summaryData,
      ...(generatedFrom.value ? {generatedFrom:generatedFrom.value} : {}),
      legacyNotes: legacyNotes.value,
      aiSuggestionProvenance: {...acceptedEvidence},
      aiEvidenceReviewed:hasAcceptedSuggestions.value ? evidenceReviewed.value : false
    };

    const sessionId=props.session.id
    if(generatedFrom.value && (!generatedFrom.value.sourceId || !await props.validateSource?.(generatedFrom.value.sourceId))){
      status.value='draft'
      saveMessage.value='Check the session source before approval. Your draft is saved.'
      return
    }
    if(props.session.id!==sessionId || status.value!=='ready_for_review')return
    const updatedSession = await completeSessionRecord(
      props.session,
      JSON.stringify(payload)
    );

    emit('update:session', updatedSession);
    saveMessage.value = 'Approved successfully.';
    
    // loadFromSession will be called via the watch on props.session.notes
    // but since we want immediate UI update and scroll:
    status.value = 'approved_record';
    scrollAndFocus();
  } catch (error) {
    status.value='draft';
    console.error('Failed to approve clinical record:', error);
    if (error.code === 'SESSION_CONFLICT') {
      saveMessage.value = 'Conflict: Session was updated in another tab.';
    } else if (error.code === 'DEMO_CLINICAL_CONTENT') {
      saveMessage.value = 'Demonstration content [DEMO] cannot be saved.';
    } else {
      saveMessage.value = 'Approval failed.';
    }
  } finally {
    submitting.value = false;
    setTimeout(() => {
      saveMessage.value = '';
    }, 5000);
  }
};

const startAmendment = () => {
  amendmentDictation.resetError();
  status.value = 'amendment_draft';
  reviewConfirmed.value = false;
  scrollAndFocus();
};

const approveAmendment = () => {
  if (amendmentDictation.busy.value) return;
  approvedAmendment.timestamp = new Date().toLocaleString();
  approvedAmendment.reason = amendmentData.reason;
  approvedAmendment.content = amendmentData.content;
  
  status.value = 'amendment_approved';
  scrollAndFocus();
};

const scrollAndFocus = () => {
  nextTick(() => {
    if (mainHeading.value) {
      mainHeading.value.scrollIntoView({ behavior: 'smooth' });
      mainHeading.value.focus();
    }
    if (status.value === 'draft' && firstField.value && firstField.value[0]) {
      firstField.value[0].focus();
    }
  });
};


</script>

<style scoped>
.animate-pulse {
  animation: pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite;
}

@keyframes pulse {
  0%, 100% { opacity: 1; }
  50% { opacity: .5; }
}
</style>
