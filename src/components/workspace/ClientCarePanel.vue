<template>
<section aria-labelledby="therapy-focus-heading" class="space-y-stack-lg">
  <header class="border-b border-border pb-stack-md flex justify-between items-start flex-wrap gap-inline-md">
    <div>
      <h2 id="therapy-focus-heading" class="text-h2 font-semibold text-ink">Therapy Focus</h2>
    </div>
    <div class="flex items-center gap-inline-sm flex-wrap justify-end">
      <HelpLink topic="care-suggestions" label="How Therapy Focus works" />
      <label for="lens-selector" class="text-caption font-medium text-ink-muted">Perspective:</label>
      <select id="lens-selector" v-model="selectedLensId" :disabled="editingId !== null || generating || saving || (showReview && suggestions.length > 0)" class="border border-border rounded-control bg-surface px-inline-sm py-stack-xs text-caption text-ink-secondary">
        <option v-for="option in availableLenses" :key="option.id" :value="option.id">{{ option.label }}</option>
      </select>
      <button v-if="perspectiveChanged && hasReinterpretableFocus && !showReview" type="button" class="text-body-sm font-medium text-action-link hover:underline" :disabled="saving || generating || loading" @click="reinterpret">Reinterpret using {{ lens.label }}</button>
      <button type="button" class="button-secondary" :disabled="editingId !== null || generating || saving || loading" :aria-expanded="showReview && reviewMode==='history'" aria-controls="therapy-focus-review" @click="openHistoryReview">{{ hasCurrentFocus ? 'Review with Helios' : 'Build from session history' }}</button>
      <button type="button" class="button-secondary" :disabled="editingId !== null || generating || saving || loading" :aria-expanded="showReview && reviewMode==='reflection'" aria-controls="therapy-focus-review" @click="openReflection">+ Add reflection</button>
    </div>
  </header>

  <section v-if="showReview" id="therapy-focus-review" class="space-y-stack-md border-t border-border pt-stack-lg" data-testid="therapy-focus-review-panel">
    <div v-if="reviewMode==='session_transcript'" class="rounded-panel border border-state-info/20 bg-state-info/10 p-inline-lg py-stack-md">
      <p class="text-caption font-medium uppercase tracking-wider text-state-info">Session transcript · AI-assisted · not saved</p>
      <p class="mt-1 text-body-sm text-ink-secondary">These CBT-informed possibilities came from the linked session transcript. Review each one. Nothing changes in Therapy Focus unless you accept a suggestion and save the accepted changes.</p>
    </div>

    <div v-else-if="reviewMode==='history'" class="border border-border rounded-panel bg-surface-elevated p-inline-lg py-stack-lg space-y-stack-md">
      <div class="flex flex-wrap items-start justify-between gap-inline-md">
        <div>
          <h3 class="text-h3 font-semibold text-ink mt-1">{{ hasCurrentFocus ? 'Review Therapy Focus with Helios' : 'Build an initial Therapy Focus' }}</h3>
        </div>
        <button type="button" class="text-body-sm font-medium text-ink-muted hover:text-ink" :disabled="editingId !== null || generating || saving" @click="closeReview">Close</button>
      </div>

      <details>
        <summary class="cursor-pointer text-body-sm text-action-link">Review settings</summary>
        <div class="mt-stack-sm grid grid-cols-1 gap-inline-md md:grid-cols-3">
        <label>
          <span class="text-caption font-semibold text-ink">Evidence</span>
          <select v-model="historyWindow" :disabled="editingId !== null || generating" class="mt-1 w-full border border-border rounded-control bg-surface px-inline-sm py-stack-sm text-body-sm text-ink-secondary">
            <option value="current">Latest eligible session</option>
            <option value="last_three">Last 3 eligible sessions</option>
            <option value="last_five">Last 5 eligible sessions</option>
            <option value="history">All eligible sessions</option>
          </select>
        </label>
        <label>
          <span class="text-caption font-semibold text-ink">What would you like to review?</span>
          <select v-model="reviewGoal" :disabled="editingId !== null || generating" class="mt-1 w-full border border-border rounded-control bg-surface px-inline-sm py-stack-sm text-body-sm text-ink-secondary">
            <option value="fill_empty">Fill empty sections</option>
            <option value="review_updates" :disabled="!hasCurrentFocus">Review current Therapy Focus for updates</option>
          </select>
        </label>
        <label>
          <span class="text-caption font-semibold text-ink">Emphasis</span>
          <select v-model="steering" class="mt-1 w-full border border-border rounded-control bg-surface px-inline-sm py-stack-sm text-body-sm text-ink-secondary">
            <option value="">Balanced review</option>
            <option value="stay close to observable evidence">Stay close to evidence</option>
            <option value="offer alternative hypotheses and avoid premature certainty">Alternative possibilities</option>
            <option value="emphasise gentle behavioural experiments and practical next steps">More behavioural</option>
            <option value="make the language less interpretive and more tentative">Less interpretive</option>
          </select>
        </label>
        </div>
      </details>

      <CompletedResourceEvidencePicker v-model="resourceAssignmentIds" :client-id="clientId" :disabled="editingId !== null || generating" />

      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-inline-md pt-stack-sm border-t border-border-muted">
        <p class="text-caption text-ink-muted">{{ reviewScope }} · {{ lens.label }}</p>
        <button type="button" :disabled="editingId !== null || generating || saving" class="button-primary shrink-0 justify-center" @click="generateHistory">{{ generating ? 'Reviewing…' : suggestions.length && suggestionSource==='clinical_history' ? 'Review again' : hasCurrentFocus ? 'Review Therapy Focus' : 'Build Therapy Focus' }}</button>
      </div>
      <p v-if="captureError" class="text-body-sm text-state-danger">{{ captureError }}</p>
    </div>

    <div v-else-if="reviewMode==='reinterpret'" class="space-y-stack-sm">
      <div class="flex items-center justify-between gap-inline-md">
        <h3 class="text-h3 font-semibold text-ink">{{ lens.label }} perspective</h3>
        <button type="button" class="text-body-sm text-action-link" :disabled="saving || generating || editingId !== null" @click="closeReview">Close</button>
      </div>
      <p role="status" class="text-body-sm text-ink-secondary">{{ generating ? 'Reinterpreting saved wording…' : 'Based on up to 30 recent entries marked Current. Your wording stays unchanged until you save.' }}</p>
      <p v-if="captureError" role="alert" class="text-body-sm text-state-danger">{{ captureError }} <button type="button" class="underline" @click="reinterpret">Retry</button></p>
      <p v-else-if="!generating && !suggestions.length" class="text-body-sm text-ink-secondary">No alternative wording was proposed.</p>
    </div>

    <div v-else class="border border-border rounded-panel bg-surface-elevated p-inline-lg py-stack-lg space-y-stack-md">
      <div class="flex flex-wrap items-start justify-between gap-inline-md">
        <div>
          <h3 class="text-h3 font-semibold text-ink">Add a therapist reflection</h3>
          <p class="text-body-sm text-ink-muted mt-1">Capture an observation, uncertainty, pattern or possible next step, then ask Helios for suggestions. This draft is not part of the clinical record.</p>
        </div>
        <button type="button" class="text-body-sm font-medium text-ink-muted hover:text-ink" :disabled="editingId !== null || generating || saving" @click="closeReview">Close</button>
      </div>
      <div class="relative">
        <textarea v-model="capture" rows="5" class="w-full border border-border rounded-control bg-surface px-inline-md py-stack-sm pr-20 text-body text-ink" placeholder="Type here, or use the microphone to dictate" :disabled="editingId !== null || generating"></textarea>
        <div class="absolute bottom-2 right-2 flex items-center gap-1">
          <WhisperMicButton :recording="dictation.recording.value" :transcribing="dictation.transcribing.value" :disabled="editingId !== null || generating" label="Dictate therapist reflection" @toggle="dictation.toggle()" />
          <button type="button" class="inline-flex h-8 w-8 items-center justify-center rounded-full bg-action-primary text-on-action shadow-sm hover:bg-action-primary-hover disabled:opacity-40" :disabled="editingId !== null || generating || !capture.trim() || dictation.busy.value" aria-label="Generate suggestions" title="Generate suggestions" @click="generateReflection">
            <LoaderCircle v-if="generating" class="h-4 w-4 animate-spin" aria-hidden="true" />
            <Send v-else class="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
      <div class="flex flex-wrap items-center gap-inline-sm">
        <select v-model="steering" class="border border-border rounded-control bg-surface px-inline-sm py-stack-xs text-body-sm text-ink-secondary">
          <option value="">Balanced suggestions</option>
          <option value="stay close to observable evidence">Stay close to evidence</option>
          <option value="offer alternative hypotheses and avoid premature certainty">Alternative possibilities</option>
          <option value="emphasise gentle behavioural experiments and practical next steps">More behavioural</option>
          <option value="make the language less interpretive and more tentative">Less interpretive</option>
        </select>
      </div>
      <p v-if="dictation.error.value || captureError" class="text-body-sm text-state-danger">{{ dictation.error.value || captureError }}</p>
    </div>

    <div v-if="historyCoverage" class="rounded-control border border-border-muted bg-surface-subtle px-inline-md py-stack-sm">
      <p class="text-body-sm font-semibold text-ink">Evidence reviewed · {{ historyCoverage.selectedSessions }} of {{ historyCoverage.totalSessions }} recorded sessions</p>
      <p v-if="uncoveredSessions.length" class="mt-1 text-caption text-ink-secondary" data-testid="uncovered-therapy-focus-session">
        {{ formatDate(uncoveredSessions[0].occurredAt) || 'Undated session' }} outside review · {{ uncoveredReason(uncoveredSessions[0]) }}
        <RouterLink :to="{name:'SessionWorkspace',params:{clientId,sessionId:uncoveredSessions[0].sessionId}}" class="ml-1 text-action-link hover:underline">Open session</RouterLink>
      </p>
      <details v-if="historySources.length || uncoveredSessions.length > 1" class="mt-2">
        <summary class="cursor-pointer text-caption text-action-link">View session evidence</summary>
        <p v-for="source in historySources" :key="source.id" class="mt-1 text-caption text-ink-muted">{{ formatDate(source.occurredAt) || 'Date unavailable' }} · {{ source.title || (source.sourceType==='reviewed_session_capture' ? 'Reviewed Session Capture' : 'Transcript-backed summary') }}<span v-if="source.reviewStatus==='draft'"> · Draft</span></p>
        <p v-for="session in uncoveredSessions.slice(1)" :key="session.sessionId" class="mt-1 text-caption text-ink-muted">{{ formatDate(session.occurredAt) || 'Date unavailable' }} · {{ uncoveredReason(session) }}</p>
        <p v-if="historyCoverage.eligibleSessions > historyCoverage.selectedSessions" class="mt-1 text-caption text-ink-muted">{{ historyCoverage.eligibleSessions - historyCoverage.selectedSessions }} eligible sessions outside the selected window.</p>
      </details>
      <p v-if="suggestionSource==='clinical_history' && !suggestions.length" class="mt-1 text-body-sm text-ink-secondary">{{ hasCurrentFocus ? 'No supported changes were proposed.' : 'No supported starting point was found in the selected sessions.' }}</p>
    </div>

    <section v-if="suggestions.length" class="space-y-stack-md">
      <div>
        <h3 class="text-h3 font-semibold text-ink">Suggestions to review</h3>
        <p class="text-body-sm text-ink-muted mt-1">Edit a suggestion directly or add guidance and regenerate it. Accept the wording, then save selected changes.</p>
      </div>
      <article v-for="suggestion in suggestions" :key="suggestion.id" :data-suggestion-id="suggestion.id" class="border rounded-panel p-inline-lg py-stack-md" :class="suggestion.decision==='accepted'?'border-action-link bg-surface-subtle':'border-border bg-surface-elevated'">
        <p class="mb-stack-sm text-caption font-medium text-ink-secondary">
          {{ suggestion.priority ? 'What to return to' : sectionTitle(suggestion.kind) }} · {{ suggestion.action==='update' ? 'Update' : 'Addition' }}
        </p>
        <div v-if="reviewMode==='reinterpret'" class="mb-stack-sm text-body-sm text-ink-secondary">
          <p class="text-caption font-medium">Saved wording</p>
          <p class="whitespace-pre-wrap">{{ targetItem(suggestion)?.body }}</p>
          <p class="mt-stack-sm text-caption font-medium text-action-link">{{ lens.label }} alternative</p>
        </div>
        <FocusSuggestionEditor :lens-id="selectedLensId" v-if="editingId === suggestion.id" :client-id="clientId"
          :body="suggestion.body" :original="suggestion.originalBody ?? suggestion.body"
          @cancel="editingId = null" @accept="(body, version) => acceptWording(suggestion, body, version)" />
        <p v-else class="text-body text-ink leading-relaxed whitespace-pre-wrap">{{ suggestion.body }}</p>
        <p class="mt-stack-xs text-caption text-ink-muted">{{ epistemicLabel(suggestion.epistemic) }} · {{ suggestion.sourceIds?.length ? suggestionSourceLabel(suggestion) : basisLabel(suggestion.basis) }}</p>
        <p v-if="suggestion.reason && !suggestion.originalBody" class="mt-stack-xs text-caption text-ink-secondary">{{ suggestion.reason }}</p>
        <details v-if="reviewMode!=='reinterpret' && suggestion.action==='update' && targetItem(suggestion)" class="mt-stack-sm">
          <summary class="cursor-pointer text-caption text-action-link">Compare saved wording</summary>
          <p class="mt-1 text-body-sm text-ink-secondary">{{ targetItem(suggestion).body }}</p>
        </details>
        <div v-if="editingId !== suggestion.id" class="flex flex-wrap gap-inline-sm mt-stack-md">
          <button type="button" class="px-inline-sm py-stack-xs rounded-control text-body-sm font-medium" :class="suggestion.decision==='accepted'?'bg-action-link text-on-action':'border border-border text-ink'" :disabled="saving || generating || editingId !== null" @click="reviewSuggestion(suggestion,'accepted')">Accept</button>
          <button type="button" class="px-inline-sm py-stack-xs border border-border rounded-control text-body-sm text-action-link"
            :disabled="saving || generating || editingId !== null" @click="editingId = suggestion.id">Edit</button>
          <button type="button" class="px-inline-sm py-stack-xs border border-border rounded-control text-body-sm text-ink-secondary" :disabled="saving || generating || editingId !== null" @click="reviewSuggestion(suggestion,'declined')">Decline</button>
        </div>
      </article>
      <div v-if="acceptedCount" ref="saveAcceptedArea" class="sticky bottom-0 flex flex-wrap items-center justify-between gap-inline-sm border-t border-border bg-surface px-inline-sm py-stack-sm">
        <span class="text-caption text-ink-muted">{{ acceptedCount }} selected</span>
        <button type="button" :disabled="saving || generating || editingId !== null" class="button-primary" @click="saveAccepted">{{ saving ? 'Saving…' : 'Save selected changes' }}</button>
      </div>
      <p v-if="saveError" class="text-body-sm text-state-danger">{{ saveError }}</p>
    </section>
  </section>

  <p v-if="loading && !showReview" class="text-body-sm text-ink-muted py-stack-lg">Loading Therapy Focus…</p>
  <div v-else-if="!showReview" class="space-y-stack-lg" data-testid="current-care-view">
    <p v-if="!populatedSections.length" class="text-body-sm text-ink-muted">No current Therapy Focus entries.</p>
    <section v-for="section in populatedSections" :key="section.kind">
      <div class="mb-stack-sm">
        <h3 class="text-h3 font-semibold text-ink">{{ ['current_focus','shared_understanding','change_noticed','outcomes'].includes(section.kind) ? sectionTitle(section.kind) : section.title }}</h3>
      </div>
      <div v-if="itemsFor(section.kind).length" class="border-y border-border divide-y divide-border">
        <article v-for="item in itemsFor(section.kind)" :key="item.id" class="py-stack-md flex gap-inline-md justify-between items-start">
          <div>
            <p v-if="item.evidence?.priority" class="text-caption font-semibold text-action-link">What to return to</p>
            <p class="text-body text-ink leading-relaxed">{{ item.body }}</p>
            <p v-if="item.evidence?.sources?.length" class="text-caption text-ink-muted mt-stack-xs">{{ epistemicLabel(item.evidence.epistemic) }} · {{ evidenceStrengthLabel(item.evidence.evidenceStrength) }} · Evidence: {{ (item.evidence.sources || []).map(source => [source.title, formatDate(source.occurredAt)].filter(Boolean).join(' · ') || 'Date unavailable').join(' · ') }}</p>
            <p class="text-caption text-ink-muted mt-stack-xs">Updated {{ formatDate(item.updatedAt) }}<span v-if="item.origin==='ai_assisted'"> · AI-assisted, therapist accepted</span></p>
          </div>
          <select :value="item.status" class="shrink-0 border border-border rounded-control bg-surface px-inline-sm py-stack-xs text-caption text-ink-secondary" @change="changeStatus(item,$event.target.value)">
            <option value="current">Current</option>
            <option value="less_relevant">Less relevant</option>
            <option value="paused">Paused</option>
            <option value="historical">Earlier</option>
          </select>
        </article>
      </div>
    </section>
  </div>
  <details v-if="!showReview && items.some(item=>item.status==='historical')" class="border-t border-border-muted pt-stack-md">
    <summary class="cursor-pointer text-body-sm font-medium text-action-link">Earlier Therapy Focus</summary>
    <article v-for="item in items.filter(item=>item.status==='historical')" :key="item.id" class="mt-stack-md border-l-2 border-border-muted pl-inline-md">
      <p class="text-caption font-semibold text-ink-muted">{{ sectionTitle(item.kind) }} · Earlier working view</p>
      <p class="mt-1 text-body-sm text-ink-secondary">{{ item.body }}</p>
      <p class="mt-1 text-caption text-ink-muted">{{ formatDate(item.updatedAt) }}</p>
    </article>
  </details>
  <p v-if="saveError && !showReview" class="text-body-sm text-state-danger">{{ saveError }}</p>
</section>
</template>

<script setup>
import FocusSuggestionEditor from './FocusSuggestionEditor.vue'
import { RouterLink } from 'vue-router'
import CompletedResourceEvidencePicker from '../resources/CompletedResourceEvidencePicker.vue'
import HelpLink from '../help/HelpLink.vue'
import { computed,nextTick,onMounted,ref,watch } from 'vue'
import { LoaderCircle, Send } from '@lucide/vue'
import { saveReviewedCareItem,generateCareSuggestions,listClientCareItems,updateClientCareItem } from '../../lib/clientCare.js'
import { appendDictation, useWhisperDictation } from '../../composables/useWhisperDictation.js'
import WhisperMicButton from '../ui/WhisperMicButton.vue'
import { CLINICAL_LENSES,DEFAULT_LENS_ID,getLens,canonicalFocusKind } from '../../lib/clinicalLenses.js'

const props=defineProps({clientId:{type:String,required:true},initialLensId:{type:String,default:DEFAULT_LENS_ID}})
const emit=defineEmits(['changed','lens-change'])
const items=ref([]),loading=ref(true),capture=ref(''),steering=ref(''),suggestions=ref([]),generating=ref(false),saving=ref(false),captureError=ref(''),saveError=ref(''),selectedLensId=ref(getLens(props.initialLensId).id),showReview=ref(false),reviewMode=ref('history'),historyWindow=ref('history'),reviewGoal=ref('review_updates'),suggestionSource=ref(''),historySources=ref([]),historyCoverage=ref(null),uncoveredSessions=ref([]),provenanceSessionId=ref(null),saveAcceptedArea=ref(null)
const resourceAssignmentIds = ref([])
const editingId = ref(null)
function acceptWording(suggestion, body, version) {
  suggestion.originalBody ??= suggestion.body
  suggestion.body = body
  if (version) suggestion.promptVersion = version
  editingId.value = null
  reviewSuggestion(suggestion, 'accepted')
}
const dictation=useWhisperDictation({onText:text=>{capture.value=appendDictation(capture.value,text,'\n')}})

const hasCurrentFocus=computed(()=>items.value.some(item=>item.status!=='historical' && item.body?.trim()))
const hasReinterpretableFocus=computed(()=>items.value.some(item=>item.status==='current' && item.body?.trim()))
const perspectiveChanged=ref(false)
watch(selectedLensId,()=>{ perspectiveChanged.value=true;resetSuggestionContext();emit('lens-change',selectedLensId.value) },{flush:'sync'})
const lens=computed(()=>getLens(selectedLensId.value))
const availableLenses=computed(()=>Object.values(CLINICAL_LENSES))
const sections=computed(()=>Object.entries(lens.value.sections).map(([kind,cfg])=>({kind,title:cfg.label,empty:cfg.emptyState})))
const populatedSections=computed(()=>sections.value.filter(section=>itemsFor(section.kind).length))
const acceptedCount=computed(()=>suggestions.value.filter(s=>s.decision==='accepted' && s.body.trim()).length)
const reviewScope=computed(()=>({history:'All eligible sessions',current:'Latest eligible session',last_three:'Last 3 eligible sessions',last_five:'Last 5 eligible sessions'})[historyWindow.value])
function uncoveredReason(session){
  return session.reason==='transcript_only' ? 'Transcript available, awaiting a summary or reviewed capture.' : 'No eligible session material.'
}

function itemsFor(kind){return items.value.filter(item=>canonicalFocusKind(item.kind)===kind&&item.status!=='historical')}
function targetItem(suggestion){return items.value.find(item=>item.id===suggestion.targetItemId)}
function sectionTitle(kind){return ({current_focus:'What matters to the client',shared_understanding:'Our current understanding',change_noticed:'What appears to be changing',outcomes:'What appears to be changing'}[kind]) ||  lens.value.sections[canonicalFocusKind(kind)]?.label||'Therapy Focus'}
function epistemicLabel(value){return{observation:'Observation',clinical_inference:'Clinical inference',possible_next_step:'Possible next step'}[value]||'Possibility'}
function basisLabel(value){return{reinterpret:'From saved Therapy Focus',therapist_input:'From your reflection',approved_record:'From approved record',both:'Your reflection + approved record',session_transcript:'From session transcript',clinical_history:'From clinical history'}[value]||'Source material'}
function evidenceStrengthLabel(value){return{current_observation:'Current observation',recurring:'Recurring across sessions',explicit_change:'Explicit change',tentative_connection:'Tentative connection'}[value]||''}
function suggestionSourceLabel(suggestion){
  const dates=(suggestion.sourceIds||[]).map(id=>historySources.value.find(source=>source.id===id)?.occurredAt).filter(Boolean).map(formatDate)
  return dates.length?[...new Set(dates)].join(' · '):'selected clinical evidence'
}
function resetSuggestionContext(){editingId.value=null;suggestions.value=[];suggestionSource.value='';historySources.value=[];historyCoverage.value=null;uncoveredSessions.value=[];captureError.value='';provenanceSessionId.value=null}
async function reinterpret(){
  if(generating.value || saving.value)return
  resetSuggestionContext()
  saveError.value=''
  reviewMode.value='reinterpret'
  showReview.value=true
  generating.value=true
  try{
    const result=await generateCareSuggestions({clientId:props.clientId,lensId:selectedLensId.value,sourceMode:'reinterpret'})
    if(result.suggestions.some(s=>!targetItem(s) || targetItem(s).status!=='current' || targetItem(s).body!==s.savedBody)){
      throw new Error('Therapy Focus has changed. Refresh the page before reviewing.')
    }
    suggestionSource.value='reinterpret'
    suggestions.value=result.suggestions.map(s=>({...s,decision:'pending'}))
  }catch(error){
    captureError.value=error.message||'Could not reinterpret Therapy Focus.'
  }finally{
    generating.value=false
  }
}
function openHistoryReview(){resourceAssignmentIds.value=[];reviewGoal.value=hasCurrentFocus.value?'review_updates':'fill_empty';reviewMode.value='history';showReview.value=true;resetSuggestionContext()}
function openReflection(){reviewMode.value='reflection';showReview.value=true;resetSuggestionContext()}
function closeReview(){showReview.value=false}
async function reviewSuggestion(suggestion,decision){
  if(suggestion.decision===decision)return
  suggestion.decision=decision
  await nextTick()
  const next=suggestions.value.find(item=>item.decision==='pending')
  if(next){
    const el=document.querySelector(`[data-suggestion-id="${CSS.escape(String(next.id))}"]`)
    el?.scrollIntoView({behavior:'smooth',block:'center'})
    el?.querySelector('button')?.focus({preventScroll:true})
    return
  }
  if(acceptedCount.value){
    saveAcceptedArea.value?.scrollIntoView({behavior:'smooth',block:'center'})
    saveAcceptedArea.value?.querySelector('button')?.focus({preventScroll:true})
  }
}
function loadStagedSuggestions(){
  const key=`helios-care-suggestions:${props.clientId}`
  const raw=sessionStorage.getItem(key)
  if(!raw)return
  try{
    const staged=JSON.parse(raw)
    if(staged?.lensId!=='gentle_cbt'||!Array.isArray(staged?.suggestions))return
    selectedLensId.value='gentle_cbt'
    suggestions.value=staged.suggestions.map(suggestion=>({...suggestion,decision:'pending'}))
    suggestionSource.value='session_transcript'
    provenanceSessionId.value=staged.sessionId||null
    reviewMode.value='session_transcript'
    showReview.value=true
    sessionStorage.removeItem(key)
  }catch{
    sessionStorage.removeItem(key)
  }
}
async function load(){
  loading.value=true
  try{
    items.value=await listClientCareItems(props.clientId)
    loadStagedSuggestions()
  }catch(error){
    saveError.value=error.code==='CARE_SCHEMA_UNAVAILABLE'?'Therapy Focus storage is not configured in this environment yet.':'Therapy Focus could not be loaded.'
  }finally{
    loading.value=false
  }
}
async function generateReflection(){
  generating.value=true
  captureError.value=''
  suggestionSource.value=''
  historySources.value=[]
  provenanceSessionId.value=null
  try{
    const result=await generateCareSuggestions({
      clientId:props.clientId,
      lensId:selectedLensId.value,
      input:capture.value,
      steering:steering.value,
      currentCare:items.value.filter(item=>item.status!=='historical'),
      sourceMode:'reflection'
    })
    suggestions.value=result.suggestions.map(suggestion=>({...suggestion,decision:'pending'}))
    suggestionSource.value='therapist_reflection'
  }catch(error){
    captureError.value=error.message||'Suggestions could not be generated.'
  }finally{
    generating.value=false
  }
}
async function generateHistory(){
  if(generating.value)return
  suggestions.value=[]
  historySources.value=[]
  historyCoverage.value=null
  uncoveredSessions.value=[]
  generating.value=true
  captureError.value=''
  suggestionSource.value=''
  provenanceSessionId.value=null
  try{
    const result=await generateCareSuggestions({
      clientId:props.clientId,
      lensId:selectedLensId.value,
      steering:steering.value,
      currentCare:items.value.filter(item=>item.status!=='historical'),
      sourceMode:'history',
      window:historyWindow.value,
      reviewGoal:reviewGoal.value,
      resourceAssignmentIds:resourceAssignmentIds.value
    })
    suggestions.value=result.suggestions.map(suggestion=>({...suggestion,decision:'pending'}))
    historySources.value=Array.isArray(result.sources)?result.sources:[]
    historyCoverage.value=result.coverage||null
    uncoveredSessions.value=result.uncoveredSessions||[]
    suggestionSource.value='clinical_history'
  }catch(error){
    historyCoverage.value=error.coverage||null
    uncoveredSessions.value=error.uncoveredSessions||[]
    captureError.value=error.message||'Therapy Focus could not be reviewed just now.'
  }finally{
    generating.value=false
  }
}
async function saveAccepted(){
  if(saving.value)return
  const accepted=suggestions.value.filter(suggestion=>suggestion.decision==='accepted'&&suggestion.body.trim())
  if(!accepted.length)return
  saving.value=true
  saveError.value=''
  try{
    for(const suggestion of accepted){
      const old=suggestion.action==='update'?targetItem(suggestion):null
      const reinterpreting=suggestionSource.value==='reinterpret'
      if(reinterpreting && (!old || old.status!=='current' || old.body!==suggestion.savedBody))throw new Error('Refresh Therapy Focus before saving.')
      const createPayload={
        clientId:props.clientId,
        kind:suggestion.kind,
        body:suggestion.body,
        origin:'ai_assisted',
        provenanceSessionId:reinterpreting ? old.provenanceSessionId : provenanceSessionId.value,
        aiPromptVersion:suggestion.promptVersion,
        evidence: reinterpreting ? {
          sources:[], ...old.evidence, lensId:selectedLensId.value, epistemic:'clinical_inference', evidenceStrength:'tentative_connection'
        } : suggestionSource.value==='clinical_history' ? {
          sources:historySources.value.filter(source=>(suggestion.sourceIds||[]).includes(source.id)),
          epistemic:suggestion.epistemic, evidenceStrength:suggestion.evidenceStrength,
          coverage:historyCoverage.value,
          priority:suggestion.priority===true || targetItem(suggestion)?.evidence?.priority===true
        } : null
      }
      const saved=await saveReviewedCareItem({...createPayload,replacesId:old?.id||null})
      items.value=[saved,...items.value.map(item=>item.id===old?.id?{...item,status:'historical'}:item)]
      suggestion.decision='saved'
      suggestions.value=suggestions.value.filter(item=>item.id!==suggestion.id)
      emit('changed',items.value)
    }
    suggestions.value=suggestions.value.filter(suggestion=>suggestion.decision!=='saved')
    if(!suggestions.value.length){
      suggestionSource.value=''
      provenanceSessionId.value=null
      historySources.value=[]
      showReview.value=false
    }
    emit('changed',items.value)
  }catch{
    saveError.value='These Therapy Focus changes could not be saved. Accepted suggestions remain staged so you can retry.'
  }finally{
    saving.value=false
  }
}
async function changeStatus(item,status){
  try{
    const updated=await updateClientCareItem(item.id,{status})
    items.value=items.value.map(entry=>entry.id===updated.id?updated:entry)
    emit('changed',items.value)
  }catch{
    saveError.value='That Therapy Focus item could not be updated.'
  }
}

function formatDate(value){return value?new Date(value).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):''}

onMounted(load)
</script>
