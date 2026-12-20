<template>
  <details
    class="practice border-y border-border-muted py-3"
    @toggle="expanded = $event.target.open"
  >
    <summary class="cursor-pointer text-body-sm font-semibold text-action-link">
      Reflect on my practice
      <span class="ml-1 font-normal text-ink-muted">{{
        single ? '· This session' : '· Across sessions'
      }}</span>
    </summary>
    <div
      v-if="expanded || started"
      class="mt-4 space-y-4 text-body-sm text-ink"
    >
      <p class="text-ink-secondary">
        What did you notice in yourself? Write privately, or invite Helios to
        suggest questions. This stays outside the clinical record.
      </p>
      <fieldset v-if="!single" :disabled="locked" class="space-y-2">
        <legend class="font-semibold">
          Choose 2–5 sessions for this client
        </legend>
        <div class="max-h-44 overflow-auto divide-y divide-border-muted">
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
      <p v-if="chosen.length" class="text-caption text-ink-muted">
        {{ dates }}
      </p>
      <div v-if="!saved && !answer" class="space-y-2">
        <p v-if="blocked" role="status">
          Resolve the source review before using AI. You can still write your
          own reflection.
        </p>
        <template v-else>
          <p class="text-ink-secondary">
            Helios uses labelled transcript excerpts or the completed record when speaker roles are unclear or no transcript is linked. One AI action. Your private writing is excluded.
          </p>
          <button
            type="button"
            class="button-secondary"
            :disabled="!ready || !!busy || mic.busy.value"
            @click="generate"
          >
            {{
              busy === 'generate'
                ? 'Reading the selected material…'
                : single
                  ? 'Explore this session'
                  : 'Compare sessions'
            }}
          </button>
        </template>
      </div>
      <template v-if="answer && !saved">
        <div class="space-y-2">
          <h3 class="font-semibold">
            {{ single ? 'A moment to consider' : 'Patterns and differences' }}
          </h3>
          <p class="leading-relaxed">{{ answer.reflection }}</p>
          <p class="text-caption text-ink-muted">
            AI suggestions based on excerpts. Check the wording and who was
            speaking. This does not replace supervision.
          </p>
        </div>
        <details class="rounded-control bg-surface-subtle p-3">
          <summary class="cursor-pointer text-action-link">
            Check the evidence ({{ answer.evidence.length }})
          </summary>
          <article
            v-for="e in answer.evidence"
            :key="e.source"
            class="mt-3 space-y-1"
          >
            <strong>{{ e.source }} · {{ date(e.date) }} · {{ e.kind }}</strong>
            <blockquote class="border-l-2 border-action-link pl-3">
              <strong>{{ e.speaker }}</strong> · “{{ e.fragment }}”
            </blockquote>
            <p>{{ e.observation }}</p>
          </article>
        </details>
      </template>
      <template v-if="!saved">
        <details v-if="ready" :open="!!answer">
          <summary class="cursor-pointer font-semibold">
            Questions for reflection
          </summary>
          <div
            v-for="(q, k) in questions"
            :key="k"
            class="mt-3 flex items-start justify-between gap-3"
          >
            <p>{{ answer?.[k] || q }}</p>
            <button
              type="button"
              class="shrink-0 text-action-link underline"
              :disabled="!!busy || mic.busy.value"
              :aria-label="'Add question: ' + (answer?.[k] || q)"
              @click="append(answer?.[k] || q)"
            >
              Add to note
            </button>
          </div>
        </details>
        <div v-if="ready" class="space-y-2">
          <label class="block font-semibold" :for="inputId"
            >My private reflection</label
          >
          <div class="relative">
            <textarea
              :id="inputId"
              v-model="note"
              :disabled="!!busy || mic.busy.value"
              maxlength="18000"
              rows="4"
              class="w-full rounded-control border border-border bg-surface p-3 pr-14"
              placeholder="What fits? What would I question or bring to supervision?"
            />
            <WhisperMicButton
              class="absolute right-2 bottom-3"
              label="Dictate private reflection"
              :recording="mic.recording.value"
              :transcribing="mic.transcribing.value"
              :disabled="!!busy"
              @toggle="mic.toggle('practice')"
            />
          </div>
          <p class="text-caption text-ink-muted">
            Only the dates and text in this box are saved. Review any AI wording
            before saving. Unsaved text is lost if you leave.
          </p>
          <div class="flex flex-wrap gap-3">
            <button
              type="button"
              class="button-primary"
              :disabled="!!busy || mic.busy.value || !note.trim()"
              @click="save"
            >
              {{ busy === 'save' ? 'Saving…' : 'Save privately' }}
            </button>
            <button
              v-if="(answer || note) && !busy"
              type="button"
              class="text-action-link"
              :disabled="mic.busy.value"
              @click="reset"
            >
              Start over
            </button>
          </div>
        </div>
      </template>
      <div v-else class="space-y-3">
        <p role="status">
          {{
            included
              ? 'Saved and selected for your supervision workspace.'
              : 'Saved to your private reflections.'
          }}
        </p>
        <p class="whitespace-pre-wrap">{{ note }}</p>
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
      <p v-if="busy" role="status">
        {{ busy === 'generate' ? 'Preparing questions…' : 'Saving…' }}
      </p>
      <p v-if="error || mic.error.value" role="alert" class="text-state-danger">
        {{ error || mic.error.value }}
      </p>
    </div>
  </details>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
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
})
const questions = {
  noticed: 'What might I have overlooked?',
  assumptions: 'Where might my assumptions have influenced the work?',
  pace: 'Was there a moment when I moved too quickly towards an intervention?',
  unexplored: 'What remained unexplored?',
  supervision: 'What would I like to take to supervision?',
}
const expanded = ref(false),
  selection = ref([]),
  answer = ref(null),
  note = ref(''),
  busy = ref(''),
  error = ref(''),
  saved = ref(null),
  included = ref(false)
const mic = useWhisperDictation({ onText: append })
const chosen = computed(() =>
  props.sessions
    .filter((s) => props.single || selection.value.includes(s.id))
    .sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt)),
)
const ready = computed(() =>
  props.single
    ? chosen.value.length === 1
    : chosen.value.length >= 2 && chosen.value.length <= 5,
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
      note.value ||
      saved.value ||
      mic.busy.value
    ),
)
const started = computed(() => locked.value || selection.value.length)
watch(selection, () => {
  error.value = ''
})
function append(text) {
  if (!ready.value) {
    error.value = 'Choose sessions before adding a question.'
    return
  }
  const next = [note.value, text].filter(Boolean).join('\n\n')
  if (next.length > 18000) {
    error.value = 'This addition would exceed 18,000 characters. Shorten your note first.'
    return
  }
  note.value = next
}
function reset() {
  if (
    !saved.value &&
    note.value &&
    !window.confirm('Discard your unsaved reflection?')
  )
    return
  note.value = error.value = ''
  saved.value = answer.value = null
  included.value = false
  selection.value = []
  mic.resetError()
}
async function generate() {
  if (!ready.value || busy.value || blocked.value) return
  busy.value = 'generate'
  error.value = ''
  try {
    const response = await authenticatedFetch('/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'practice_reflection',
        clientId: props.clientId,
        sessionIds: chosen.value.map((s) => s.id),
      }),
    })
    const result = await response.json()
    if (
      response.ok &&
      result.success &&
      result.data?.evidence?.length === chosen.value.length
    )
      answer.value = result.data
    else
      error.value =
        result.error?.message || 'Unable to prepare questions. Try again.'
  } catch {
    error.value = 'Unable to prepare questions. Your note is unchanged.'
  } finally {
    busy.value = ''
  }
}
async function save() {
  if (!ready.value || busy.value || saved.value || !note.value.trim()) return
  busy.value = 'save'
  error.value = ''
  try {
    // A standalone client reflection avoids replacing the session's structured private worksheet.
    const row = await createQuickReflection({
      clientId: props.clientId,
      body:
        'Reflect on my practice · ' + dates.value + '\n\n' + note.value.trim(),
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
.practice {
  overflow-wrap: anywhere;
}
.practice summary::marker {
  color: currentColor;
}
</style>
