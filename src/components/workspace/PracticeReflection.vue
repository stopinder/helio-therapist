<template>
  <component :is="embedded ? 'div' : 'details'"
    ref="panel" :open="embedded || expanded"
    class="practice py-3"
    @toggle.self="expanded = $event.target.open"
  >
    <summary v-if="!embedded" class="cursor-pointer text-body-sm font-semibold text-action-link">
      Reflect on my practice
      <span class="ml-1 font-normal text-ink-muted">{{
        single ? '· This session' : ''
      }}</span>
    </summary>
    <div
      v-if="expanded || started"
      class="mt-4 space-y-4 text-body-sm text-ink"
    >
      <div class="flex flex-wrap items-center justify-between gap-2">
        <p class="text-ink-secondary">Private · For your own reflection</p>
        <a
          class="text-action-link underline"
          :href="
            '/supervision/my-practice?client=' + encodeURIComponent(clientId)
          "
          target="_blank"
          rel="noopener"
          >My reflective practice ↗</a
        >
      </div>
      <p v-if="chosen.length && !single" class="text-caption text-ink-muted">
        {{ chosen.length===1 ? 'Session' : chosen.length+' sessions' }} · {{ dates }}
      </p>
      <details v-if="!single && sessions.length>1" v-show="!locked" :open="picking" @toggle.self="picking=$event.target.open">
        <summary class="cursor-pointer text-action-link">{{chosen.length?'Change sessions':'Choose sessions'}}</summary>
      <fieldset :disabled="locked" class="space-y-2">
        <legend class="font-semibold">Which sessions?</legend>
        <div class="flex flex-wrap gap-2">
          <button v-for="option in scopes" :key="option.id" type="button" class="rounded-control border border-border px-3 py-2" :class="scope===option.id ? 'bg-state-selected text-action-link font-semibold' : ''" :aria-pressed="scope===option.id" @click="chooseScope(option.id)">{{ option.label }}</button>
        </div>
        <p v-if="scope==='choose'" class="text-caption">Choose one to five sessions.</p>
        <div v-show="scope==='choose'" class="max-h-44 overflow-auto divide-y divide-border-muted">
          <label
            v-for="s in sessions"
            :key="s.id"
            class="flex items-center gap-3 py-2"
          >
            <input
              v-model="selection"
              type="checkbox"
              :value="s.id"
              :disabled="!selection.includes(s.id) && selection.length >= 5"
            />
            <span>{{ date(s.startedAt) }}</span>
            <span v-if="s.reviewTranscriptId" class="text-ink-muted"
              >Source review outstanding</span
            >
          </label>
        </div>
      </fieldset>
      </details>
      <template v-if="!saved">
        <div v-if="ready" class="space-y-3">
          <label class="sr-only" :for="inputId">My private reflection</label>
          <div class="relative">
            <textarea
              ref="writingBox"
              :id="inputId"
              @input="additionMessage=''"
              v-model="note"
              :disabled="!!busy || mic.busy.value"
              maxlength="18000"
              rows="4"
              class="w-full rounded-control border border-border bg-surface p-3 pr-14"
              placeholder="What did I notice in myself?"
            />
            <WhisperMicButton
              v-if="!mic.busy.value || recordingField === -1"
              class="absolute right-2 bottom-3"
              label="Dictate private reflection"
              :recording="mic.recording.value"
              :transcribing="mic.transcribing.value"
              :disabled="!!busy"
              @toggle="dictate(-1)"
            />
          </div>
          <p v-if="additionMessage" class="text-caption text-ink-muted">
            <span role="status" class="font-semibold text-action-link">{{ additionMessage }}</span>
          </p>
          <details>
            <summary class="cursor-pointer text-action-link">Prompts for reflection</summary>
          <div
            class="divide-y divide-border-muted"
          >
            <details
              v-for="(area, i) in areas"
              :key="i"
              :open="active === i"
              class="p-3"
              @toggle="changeArea($event, i)"
            >
              <summary class="cursor-pointer font-semibold">
                {{ i + 1 }}. {{ area.title }}
                <span
                  v-if="guide[i].tags.length || guide[i].text.trim()"
                  class="text-action-link text-caption"
                >
                  · Added</span
                >
              </summary>
              <p class="my-3 text-ink-secondary">{{ area.prompt }}</p>
              <div v-if="area.options" class="mb-3 flex flex-wrap gap-2">
                <button
                  v-for="tag in area.options"
                  :key="tag"
                  type="button"
                  class="theme rounded-full border border-border px-3 py-2"
                  :aria-pressed="guide[i].tags.includes(tag)"
                  :disabled="!!busy"
                  @click="toggleTag(i, tag)"
                >
                  {{ tag }}
                </button>
              </div>
              <div class="relative">
                <textarea
                  v-model="guide[i].text"
                  :aria-label="area.title"
                  :disabled="!!busy || mic.busy.value"
                  class="w-full rounded-control border border-border bg-surface p-3 pr-14"
                  rows="3"
                  maxlength="4000"
                  placeholder="In my own words…"
                />
                <WhisperMicButton
                  v-if="!mic.busy.value || recordingField === i"
                  class="absolute right-2 bottom-3"
                  :label="'Dictate ' + area.title"
                  :recording="mic.recording.value"
                  :transcribing="mic.transcribing.value"
                  :disabled="!!busy"
                  @toggle="dictate(i)"
                />
              </div>
            </details>
          </div>
          </details>
          <p v-if="body.length > 18000" role="alert">
            Shorten your reflection to 18,000 characters before saving.
          </p>
          <div class="flex flex-wrap gap-3">
            <button
              type="button"
              class="button-primary"
              :disabled="
                !!busy || mic.busy.value || !body || body.length > 18000
              "
              @click="save"
            >
              {{ busy === 'save' ? 'Saving…' : 'Save privately' }}
            </button>
            <button
              v-if="(answer || body) && !busy"
              type="button"
              class="text-action-link"
              :disabled="mic.busy.value"
              @click="reset"
            >
              Start over
            </button>
          </div>
        </div>
        <section ref="feedbackPanel" tabindex="-1" v-if="ready && !answer" class="scroll-mt-4 rounded-control border border-border-muted bg-surface p-3">
          <h3 class="font-semibold">Feedback on my practice</h3>
          <p v-if="updateAvailable" role="status" class="text-caption">
            Feedback has been updated. Save any writing you want to keep, then refresh this page.
          </p>
          <div class="mt-3 space-y-3">
            <p v-if="blocked">Resolve the outstanding source review first.</p>
            <template v-else>
              <div v-for="req in speakerRequests" :key="req.id" class="space-y-2">
                <p v-if="chosen.length>1">{{date(chosen.find(s=>s.id===req.sessionId)?.startedAt)}}</p>
                <SpeakerReview compact :request="req" @confirmed="continueFeedback(req)" />
              </div>
              <div v-if="offerNotes && !review">
                <p>There isn’t enough clear dialogue to review your responses.</p>
                <button type="button" class="text-action-link" :disabled="!!busy" @click="generate()">Reflect from saved notes · 1 action</button>
              </div>
              <template v-if="!offerNotes && rolesReady && !review">
                <div class="flex flex-wrap items-center gap-2">
                  <button type="button" class="button-primary" :disabled="updateAvailable || !!busy || mic.busy.value" @click="reviewPractice">
                    {{ chosen.length===1 ? 'Explore this session' : 'Compare sessions' }}
                  </button>
                  <span class="text-caption text-ink-secondary">AI reviews the session transcript or saved notes · 1 action · Private writing excluded</span>
                </div>
              </template>
              <p v-if="busy==='feedback'" role="status">Reading the session…</p>
              <p v-if="feedbackError" role="alert" class="text-state-danger">{{feedbackError}}</p>
              <template v-if="review">
                <div v-if="review.overview || typingFeedback" class="flex flex-wrap items-center justify-between gap-2">
                  <h4 v-if="review.overview" class="font-semibold">Your part in the conversation</h4>
                  <button v-if="typingFeedback" type="button" class="text-action-link text-sm" @click="finishTyping">Show full response</button>
                </div>
                <p v-if="review.pattern" class="leading-relaxed whitespace-pre-line"><span :class="{ 'sr-only': typingFeedback }">{{review.pattern}}</span><span v-if="typingFeedback" aria-hidden="true">{{typedPattern}}</span></p>
                <details v-show="!typingFeedback || typedQuestion" :open="!review.overview || chosen.length>1">
                  <summary class="cursor-pointer text-action-link">Moments from the conversation ({{review.evidence.length+(review.moments||[]).length}})</summary>
                <article v-for="(moment,i) in [...review.evidence,...(review.moments||[])]" :key="i" class="space-y-2 py-2">
                  <p v-if="chosen.length>1" class="text-caption">{{date(moment.date)}}</p>

                  <p v-if="!review.fallback && (review.overview || moment.reflection || chosen.length>1) && (moment.reflection || moment.observation)!==review.pattern">{{moment.reflection || moment.observation}}</p>
                  <details>
                    <summary class="cursor-pointer text-action-link">Revisit the conversation{{moment.time?' · '+moment.time.replace(/\.000$/,''):''}}</summary>
                    <p>Client · {{moment.before}}</p><p class="font-semibold">You · {{moment.response}}</p><p>{{moment.differentLabels?'Next speaker':'Client'}} · {{moment.after}}</p>
                  </details>
                </article>
                </details>
                <details v-if="review.alternative" v-show="!typingFeedback || typedQuestion"><summary class="cursor-pointer text-action-link">Another reading</summary><p>{{review.alternative}}</p></details>
                <details v-if="review.tryInstead" v-show="!typingFeedback || typedQuestion">
                  <summary class="cursor-pointer text-action-link">Another way to respond</summary>
                  <p>“{{review.tryInstead}}”</p>
                </details>
                <p v-if="review.question && !review.fallback">
                  <span :class="{ 'sr-only': typingFeedback }"><strong>For supervision</strong> · {{review.question}}</span>
                  <span v-if="typingFeedback && typedQuestion" aria-hidden="true"><strong>For supervision</strong> · {{typedQuestion}}</span>
                </p>
                <details v-if="!review.fallback" v-show="!typingFeedback">
                  <summary class="cursor-pointer text-action-link">Challenge this interpretation</summary>
                  <label class="block my-2">What would you read differently?
                    <textarea v-model="challenge" :disabled="!!busy" maxlength="280" rows="2" class="block w-full border border-border rounded-control p-2" />
                  </label>
                  <button type="button" class="button-secondary" :disabled="updateAvailable || !rolesReady || !challenge.trim() || !!busy || mic.busy.value" @click="reviewPractice">Reconsider with AI · 1 action</button>
                </details>
                <div v-show="!typingFeedback" class="flex flex-wrap gap-3">
                  <button v-if="review.question && !review.fallback" type="button" class="text-action-link underline" :disabled="!!busy || mic.busy.value" @click="addFeedback(true)">Add supervision question</button>
                  <button v-if="!review.fallback" type="button" class="text-action-link underline" :disabled="!!busy || mic.busy.value" @click="addFeedback(false)">Add feedback to reflection</button>
                  <button type="button" class="text-action-link" :disabled="!!busy" @click="clearReview">Clear feedback</button>
                </div>
              </template>
            </template>
          </div>
        </section>
      </template>
      <section v-if="!saved && ready && answer" class="border-t border-border-muted pt-4 space-y-3">
        <template v-if="answer && !saved">
          <p v-if="fromNotes" class="text-caption">Reflection from saved session notes</p>
          <div class="space-y-2">
            <h3 class="font-semibold">
              {{ chosen.length === 1 ? 'Reflections on your practice' : 'Patterns and differences' }}
            </h3>
            <template v-if="answer.evidence[0]?.title">
              <article v-for="e in answer.evidence" :key="e.turn" class="space-y-1 py-2">
                <h4 class="font-semibold">{{ e.title }}</h4>
                <p class="leading-relaxed">{{ e.observation }}</p>
              </article>
            </template>
            <p v-else class="whitespace-pre-line leading-relaxed">{{ answer.reflection }}</p>
            <p class="text-caption text-ink-muted">
              {{fromNotes?'Based on saved notes.':'AI suggestions based on excerpts.'}} Check the wording and who was
              speaking. This does not replace supervision.
            </p>
          </div>
          <details class="rounded-control bg-surface-subtle p-3">
            <summary class="cursor-pointer text-action-link">
              Revisit the conversation ({{ answer.evidence.length }})
            </summary>
            <article
              v-for="e in answer.evidence"
              :key="e.turn ?? e.source"
              class="mt-3 space-y-1"
            >
              <strong
                >{{ e.title || (e.source+' · '+date(e.date)+' · '+e.kind) }}</strong
              >
              <blockquote class="border-l-2 border-action-link pl-3">
                <strong>{{ e.speaker }}</strong> · “{{ e.fragment }}”
              </blockquote>
              <p v-if="e.reply">Client · “{{ e.reply }}”</p>
              <p v-else>{{ e.observation }}</p>
            </article>
          </details>
        </template>
        <details v-if="answer" :open="!!answer">
          <summary class="cursor-pointer font-semibold">
            Questions for reflection
          </summary>
          <div
            v-for="(q, k) in questions"
            :key="k"
            class="mt-3 flex flex-wrap items-start justify-between gap-2"
          >
            <p class="basis-64 grow">{{ answer?.[k] || q }}</p>
            <button
              type="button"
              class="shrink-0 text-action-link underline"
              :disabled="!!busy || mic.busy.value"
              :aria-label="reflectionAction(answer?.[k] || q) + ' — ' + (answer?.[k] || q)"
              @click="addToReflection(answer?.[k] || q)"
            >
              {{ reflectionAction(answer?.[k] || q) }}
            </button>
          </div>
        </details>
      </section>
      <div v-else-if="saved" class="space-y-3">
        <p role="status">
          {{
            included
              ? 'Saved and selected for your supervision workspace.'
              : 'Saved to your private reflections.'
          }}
        </p>
        <p class="whitespace-pre-wrap">{{ body }}</p>
        <div class="flex flex-wrap gap-3">
          <button
            v-if="!included"
            type="button"
            class="button-secondary"
            :disabled="!!busy"
            @click="include"
          >
            Add to supervision
          </button>
          <button
            type="button"
            class="text-action-link"
            :disabled="!!busy"
            @click="reset"
          >
            New reflection
          </button>
        </div>
      </div>
      <LiveDraft v-if="liveText" :text="liveText" />
          <p v-if="busy && busy!=='feedback'" role="status">
        {{ busy === 'generate' ? 'Preparing questions…' : 'Saving…' }}
      </p>
      <p v-if="error || mic.error.value" role="alert" class="text-state-danger">
        {{ error || mic.error.value }}
      </p>
    </div>
  </component>
</template>

<script setup>
import SpeakerReview from '../SpeakerReview.vue'
import LiveDraft from '../../components/ui/LiveDraft.vue'
import { liveRequest } from '../../lib/liveResponse.js'
const liveText = ref('')
function showDraft(text) { liveText.value = text }

import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { areas, blankGuide, guideBody } from '../../lib/guidedPractice.js'
import { authenticatedFetch } from '../../lib/api.js'
import {
  createQuickReflection,
  setReflectionSupervisionSelection,
} from '../../lib/reflections.js'
import { useWhisperDictation } from '../../composables/useWhisperDictation.js'
import WhisperMicButton from '../ui/WhisperMicButton.vue'

const props = defineProps({
  clientId: { type: String, required: true },
  sessions: { type: Array, required: true },
  single: Boolean,
  embedded: Boolean,
  anchor: String,
})
const questions = {
  noticed: 'What might I have overlooked?',
  supervision: 'What would I like to take to supervision?',
}
const panel = ref(null)
function open(){
  expanded.value=true
  if(panel.value) {
    panel.value.open=true
    panel.value.scrollIntoView?.({block:'start'})
  }
}
const feedbackPanel=ref(null)
const updateAvailable=ref(false)
let lastCheck=0
async function checkFeedbackBuild(){
  if(!import.meta.env.PROD || updateAvailable.value || document.hidden || Date.now()-lastCheck<60000)return
  const selector='script[type="module"][src]'
  const current=document.querySelector(selector)?.getAttribute('src')
  if(!current)return
  lastCheck=Date.now()
  try{
    const response=await fetch('/index.html',{cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'})
    if(!response.ok || !response.headers.get('content-type')?.includes('text/html'))return
    const html=await response.text()
    const latest=html.match(/<script\b(?=[^>]*\btype=["']module["'])[^>]*\bsrc=["']([^"']+)["']/i)?.[1]
    if(latest && latest!==current)updateAvailable.value=true
  }catch{ /* An offline build check must not discard a draft. */ }
}
onMounted(()=>{
  checkFeedbackBuild()
  window.addEventListener('focus',checkFeedbackBuild)
})
onUnmounted(()=>window.removeEventListener('focus',checkFeedbackBuild))
async function openFeedback(){
  // Retain unsaved writing, consent and the selected sessions when returning.
  if(saved.value && !busy.value) reset()
  if(!ready.value && !locked.value) chooseScope('one')
  picking.value=false
  expanded.value=true
  if(panel.value && !props.embedded) panel.value.open=true
  await nextTick()
  const details=feedbackPanel.value
  if(!details){
    panel.value?.scrollIntoView?.({block:'start'})
    return
  }
  details.focus({preventScroll:true})
  details.scrollIntoView?.({block:'start'})
}
defineExpose({open,openFeedback})
const picking=ref(false), scope=ref('one')
const initialIds=()=>props.anchor?[props.anchor]:props.sessions.slice(0,1).map(s=>s.id)
const scopes=computed(()=>[
  {id:'one',label:props.anchor?'This session':'Latest session'},
  ...(props.sessions.length>=3 ? [{id:'three',label:'Last three'}] : []),
  ...(props.sessions.length>=5 ? [{id:'five',label:'Last five'}] : []),
  ...(props.sessions.length>1 && props.sessions.length<5 && props.sessions.length!==3 ? [{id:'all',label:'All sessions'}] : []),
  {id:'choose',label:'Choose'}
])
function chooseScope(id){
  if(locked.value)return
  picking.value=id==='choose'
  scope.value=id
  selection.value=id==='choose'?[]:id==='one'?[props.anchor||props.sessions[0].id]:
    props.sessions.slice(0,id==='three'?3:5).map(s=>s.id)
}
const expanded = ref(props.embedded),
  selection = ref(initialIds()),
  answer = ref(null),
  note = ref(''),
  busy = ref(''),
  error = ref(''),
  saved = ref(null),
  included = ref(false)
const active = ref(-1),
  guide = ref(blankGuide()),
  recordingField = ref(-1)
const body = computed(() => guideBody(guide.value, note.value))
function changeArea(event, i) {
  if (event.target.open) active.value = i
  else if (active.value === i) active.value = -1
}
function toggleTag(i, tag) {
  const tags = guide.value[i].tags
  if (tags.includes(tag)) tags.splice(tags.indexOf(tag), 1)
  else tags.push(tag)
}
function dictate(i) {
  recordingField.value = i
  mic.toggle(String(i))
}
const mic = useWhisperDictation({
  onText(text, context) {
    const i = Number(context)
    if (i === -1) return append(text)
    const field = guide.value[i]
    field.text = [field.text, text].filter(Boolean).join(' ')
  },
})
const chosen = computed(() =>
  props.sessions
    .filter((s) => props.single || selection.value.includes(s.id))
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)),
)
const ready = computed(() =>
  props.single
    ? chosen.value.length === 1
    : chosen.value.length >= 1 && chosen.value.length <= 5,
)
const blocked = computed(() => chosen.value.some((s) => s.reviewTranscriptId))
const inputId = computed(
  () => 'practice-' + (props.single ? props.sessions[0]?.id : props.clientId),
)
const date = (value) =>
  new Date(value).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })
const dates = computed(() =>
  chosen.value.map((s) => date(s.startedAt)).join(' · '),
)
const locked = computed(
  () =>
    !!(
      busy.value ||
      answer.value ||
      body.value ||
      saved.value ||
      mic.busy.value
    ),
)
const started = computed(() => locked.value || selection.value.length)
const offerNotes=ref(false),fromNotes=ref(false)
const review=ref(null), challenge=ref(''), feedbackError=ref('')
// Animate only verified prose. The underlying review always stays complete.
const typingFeedback = ref(false)
const typedPattern = ref('')
const typedQuestion = ref('')
let feedbackTimer
function finishTyping() {
  clearTimeout(feedbackTimer)
  typingFeedback.value = false
  typedPattern.value = typedQuestion.value = ''
}
watch(review, result => {
  finishTyping()
  if (!result || document.hidden || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
  const words = text => text?.match(/\s*\S+\s*/gu) ?? []
  const main = words(result.pattern)
  const question = result.fallback ? [] : words(result.question)
  const total = main.length + question.length
  if (total < 2) return
  const duration = Math.min(6500, total * 40)
  const start = performance.now()
  typingFeedback.value = true
  function tick() {
    const count = 1 + Math.floor((performance.now() - start) * total / duration)
    if (count >= total || document.hidden) return finishTyping()
    typedPattern.value = main.slice(0, count).join('')
    typedQuestion.value = question.slice(0, Math.max(0, count - main.length)).join('')
    feedbackTimer = setTimeout(tick, 32)
  }
  tick()
}, { flush: 'sync' })
onUnmounted(finishTyping)
const speakerRequests=ref([])
const rolesReady=computed(()=>!speakerRequests.value.length)
function clearReview(){
  speakerRequests.value=[]
  review.value=null
  offerNotes.value=fromNotes.value=false
  challenge.value=feedbackError.value=''
}
const feedbackKey=computed(()=>JSON.stringify([props.clientId,chosen.value.map(s=>[s.id,s.version,s.reviewTranscriptId])]))
watch(feedbackKey,clearReview)
function addFeedback(questionOnly){
  const r=review.value
  const lines=questionOnly?[r.question]:[r.pattern,...(r.overview||chosen.value.length>1||r.fallback?r.evidence.map(e=>e.observation):[]),...(r.moments||[]).map(m=>m.reflection||m.observation),r.alternative,r.tryInstead,r.question].filter(Boolean)
  const unique=[...new Set(lines.map(line=>line.trim()).filter(Boolean))]
  addToReflection((r.fallback?'Questions for reflection\n':'AI feedback for reflection\n')+unique.join('\n\n'))

}
function continueFeedback(req){
  if(!speakerRequests.value.includes(req))return
  speakerRequests.value=speakerRequests.value.filter(r=>r!==req)
  if(rolesReady.value)reviewPractice()
}
async function reviewPractice(){
  await checkFeedbackBuild()
  if(updateAvailable.value || !rolesReady.value || busy.value || blocked.value || !ready.value || mic.busy.value) return
  const key=feedbackKey.value
  busy.value='feedback'
  feedbackError.value=''
  try{
    const response=await authenticatedFetch('/api/ai/assist',{
      method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({mode:'practice_feedback',consent:true,clientId:props.clientId,
        sessionIds:chosen.value.map(s=>s.id),
        challenge:review.value?'Earlier reading: '+review.value.pattern.slice(0,260)+'\nChallenge: '+challenge.value:''})
    })
    const result=await response.json()
    if(key!==feedbackKey.value)return
    if(!review.value && ['FEEDBACK_MISSING','FEEDBACK_EXCHANGES','FEEDBACK_UNCERTAIN','FEEDBACK_LABELS'].includes(result.error?.code)){
      offerNotes.value=true
      return
    }
    if(result.speakerRequest){
      review.value=null
      const req=result.speakerRequest
      speakerRequests.value=[...speakerRequests.value.filter(r=>r.sessionId!==req.sessionId),req]
      return
    }
    if(!response.ok || !result.success || !(result.data?.pattern || result.data?.question || result.data?.moments?.some(m=>m.observation) || result.data?.evidence?.some(m=>m.observation)) || !result.data.evidence?.length || result.data.evidence.length>chosen.value.length || ![...result.data.evidence,...(result.data.moments||[])].every(m=>m.move && m.reply))
      feedbackError.value=result.error?.message || 'Unable to review responses.'
    else {
      review.value=result.data
      challenge.value=''
    }
  } catch { feedbackError.value='Unable to review responses. Your draft is unchanged.' }
  finally { busy.value='' }
}
watch(selection, () => {
  error.value = ''
})
const writingBox=ref(null), additionMessage=ref('')
function reflectionAction(text){
  return note.value.includes(text) ? 'Show in reflection' : 'Add to reflection'
}
async function addToReflection(text){
  if(!text || busy.value || mic.busy.value || !ready.value)return
  const already=note.value.includes(text)
  additionMessage.value=''
  if(!already){
    if(!append(text))return
  }
  await nextTick()
  const box=writingBox.value
  if(!box)return
  const end=note.value.indexOf(text)+text.length
  box.focus({preventScroll:true})
  box.setSelectionRange(end,end)
  if(end===note.value.length)box.scrollTop=box.scrollHeight
  box.scrollIntoView?.({block:'center'})
  additionMessage.value=already?'Already in your draft.':'Added to your draft.'
}
function append(text) {
  if (!ready.value) {
    error.value = 'Choose sessions before adding a question.'
    return
  }
  const next = [note.value, text].filter(Boolean).join('\n\n')
  if (next.length > 18000 || body.value.length + next.length - note.value.length > 18000) {
    error.value =
      'This addition would exceed 18,000 characters. Shorten your reflection first.'
    return
  }
  error.value=''
  note.value = next
  return true
}
function reset() {
  if (
    !saved.value &&
    body.value &&
    !window.confirm('Discard your unsaved reflection?')
  )
    return
  clearReview()
  guide.value = blankGuide()
  active.value = -1
  additionMessage.value = note.value = error.value = ''
  saved.value = answer.value = null
  included.value = false
  selection.value = initialIds()
  scope.value='one'
  picking.value=false
  mic.resetError()
}
async function generate() {
  if (!ready.value || busy.value || blocked.value) return
  busy.value = 'generate'
  error.value = ''
  try {
    const response = await liveRequest(authenticatedFetch, '/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'practice_reflection', notesOnly:true,
        clientId: props.clientId,
        sessionIds: chosen.value.map((s) => s.id),
      }),
    }, showDraft)
    const result = await response.json()
    if (
      response.ok &&
      result.success &&
      (result.data?.evidence?.length === chosen.value.length ||
        (chosen.value.length===1 && result.data?.evidence?.length>1 &&
          result.data.evidence.length<=5 && result.data.evidence.every(e=>e.source===1 && e.title && e.reply)))
    )
      {answer.value = result.data;fromNotes.value=true}
    else
      error.value =
        result.error?.message || 'Unable to prepare questions. Try again.'
  } catch {
    error.value = 'Unable to prepare questions. Your reflection is unchanged.'
  } finally {
    busy.value = ''
  }
}
async function save() {
  if (
    !ready.value ||
    busy.value ||
    saved.value ||
    !body.value ||
    body.value.length > 18000 ||
    mic.busy.value
  )
    return
  busy.value = 'save'
  error.value = ''
  try {
    // A standalone client reflection avoids replacing the session's structured private worksheet.
    const row = await createQuickReflection({
      clientId: props.clientId,
      guidedPractice: {
        version: 1,
        tags: guide.value.flatMap((g) => g.tags),
        sessions: chosen.value.map((s) => ({ id: s.id, date: s.startedAt })),
        unresolved: !!guide.value[4].text.trim(),
      },
      body: 'Reflect on my practice · ' + dates.value + '\n\n' + body.value,
    })
    saved.value = row.id
  } catch {
    error.value = 'Could not save your reflection. Your text is still here.'
  } finally {
    busy.value = ''
  }
}
async function include() {
  if (!saved.value || busy.value || included.value) return
  busy.value = 'supervision'
  error.value = ''
  try {
    await setReflectionSupervisionSelection({
      reflectionId: saved.value,
      included: true,
    })
    included.value = true
  } catch {
    error.value =
      'Your private reflection is saved. Try adding it to supervision again.'
  } finally {
    busy.value = ''
  }
}
</script>

<style scoped>
.theme[aria-pressed='true'] {
  background: #165955;
  color: white;
  border-color: #165955;
}
.theme[aria-pressed='true']::before {
  content: '✓ ';
}
.practice {
  overflow-wrap: anywhere;
}
.practice summary::marker {
  color: currentColor;
}
</style>

