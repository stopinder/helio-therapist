<template>
  <section class="conversation" aria-label="Private reflection">
    <div v-if="!turns.length && !quiet" class="space-y-3">
      <h2 class="font-serif text-2xl">Something worth returning to</h2>
      <blockquote v-for="item in moments" :key="item.id">
        <small>{{ item.date }} · From your journal</small>
        <p>“{{ item.text }}”</p>
      </blockquote>
      <p class="font-serif text-xl">{{ prompt }}</p>
      <button type="button" class="text-action-link" @click="index++">
        Another question
      </button>
    </div>
    <div aria-live="polite">
      <div v-for="(t, i) in turns" :key="i" class="space-y-2 py-3">
        <small>You</small>
        <p class="words">{{ t.you }}</p>
        <blockquote>
          <small>Helios · AI</small>
          <p class="words">{{ t.reply }}</p>
        </blockquote>
      </div>
    </div>
    <p v-if="quiet" class="font-serif text-xl">Take as long as you like.</p>
    <div class="relative">
      <textarea
        ref="editor"
        v-model="writing"
        aria-label="Your private reflection"
        :disabled="busy || mic.busy.value || reviewing"
        rows="4"
        maxlength="16000"
        class="w-full rounded-control border border-border bg-surface p-4 pr-14"
        :placeholder="
          turns.length ? 'What fits, or what did Helios miss?' : 'Write freely…'
        "
      />
      <div v-if="!reviewing" class="absolute top-2 right-2">
        <WhisperMicButton
          label="Dictate private reflection"
          :disabled="busy"
          :recording="mic.recording.value"
          :transcribing="mic.transcribing.value"
          @toggle="mic.toggle('writing')"
        />
      </div>
    </div>
    <p class="text-body-sm text-ink-secondary">
      Typing stays here until you save or share. Dictation sends audio for
      transcription. Leaving clears unsaved writing.
    </p>
    <fieldset :disabled="busy || mic.busy.value" class="space-y-3">
      <div v-if="reviewing" class="space-y-3" @input="consent = false">
        <h3 class="font-semibold">Review this exchange</h3>
        <p>
          Remove identifying details. Only the text below goes to OpenAI for one
          reply. One AI action. Helios does not save the conversation
          automatically.
        </p>
        <label v-if="moments.length" class="block"
          >Journal excerpts · optional
          <textarea
            v-model="context"
            rows="3"
            class="w-full rounded-control border bg-surface p-3"
            placeholder="Leave blank to keep previous entries private"
          />
        </label>
        <button
          v-if="moments.length && !context"
          class="text-action-link"
          @click="
            context = moments.map((m) => m.text).join('\n');
            consent = false
          "
        >
          Include the displayed excerpts
        </button>
        <label v-if="turns.length" class="block"
          ><input type="checkbox" v-model="include" @change="consent = false" />
          Include up to four previous exchanges</label
        >
        <div
          v-if="include"
          v-for="(t, i) in history"
          :key="i"
          class="words text-body-sm"
        >
          <p>You · {{ t.you }}</p>
          <p>Helios · {{ t.reply }}</p>
        </div>
        <label class="block"
          >Your message
          <textarea
            v-model="message"
            rows="3"
            class="w-full rounded-control border bg-surface p-3"
          />
        </label>
        <p v-if="tooLong">
          Shorten the message or remove context to fit 8,000 characters.
        </p>
      </div>
      <label v-if="reviewing" class="block"
        ><input type="checkbox" v-model="consent" /> I consent to sending this
        selection to OpenAI for this reply only.</label
      >
      <div class="flex flex-wrap gap-4 items-center">
        <template v-if="reviewing">
          <button
            class="button-primary"
            :disabled="!consent || tooLong || !message.trim()"
            @click="send"
          >
            {{ busy ? 'Listening…' : 'Send for one reply' }}
          </button>
          <button class="text-action-link" @click="cancel">
            Back to writing
          </button>
        </template>
        <template v-else>
          <button
            class="button-primary"
            :disabled="!own.trim() || own.length > 20000"
            @click="save"
          >
            Save my words privately
          </button>
          <button
            v-if="!quiet"
            class="text-action-link"
            :disabled="!writing.trim()"
            @click="review"
          >
            Explore with AI
          </button>
          <button class="text-action-link" @click="quiet = !quiet">
            {{ quiet ? 'Return to reflection' : 'Stay with this' }}
          </button>
          <button
            v-if="turns.length || writing"
            class="text-action-link"
            @click="discard"
          >
            Clear conversation
          </button>
        </template>
      </div>
    </fieldset>
    <p v-if="own.length > 20000">
      Shorten your writing to 20,000 characters to save.
    </p>
    <p v-if="turns.length" class="text-body-sm">
      Saving keeps only your words and ends the exchange. AI replies stay out of
      your journal.
    </p>
    <LiveDraft v-if="liveText" :text="liveText" />
          <p v-if="error || mic.error.value" role="alert">
      {{ error || mic.error.value }}
    </p>
    <p v-if="saved" role="status">
      Saved to your private journal.
      <button
        class="text-action-link underline"
        @click="$emit('locate', saved)"
      >
        View entry and supervision options
      </button>
    </p>
  </section>
</template>
<script setup>
import LiveDraft from '../../components/ui/LiveDraft.vue'
import { liveRequest } from '../../lib/liveResponse.js'
const liveText = ref('')
function showDraft(text) { liveText.value = text }

import { computed, ref, watch, nextTick } from 'vue'
import { areas } from '../../lib/guidedPractice.js'
import { authenticatedFetch } from '../../lib/api.js'
import { createQuickReflection } from '../../lib/reflections.js'
import { useWhisperDictation } from '../../composables/useWhisperDictation.js'
import WhisperMicButton from '../ui/WhisperMicButton.vue'
const props = defineProps(['rows', 'client'])
const emit = defineEmits(['saved', 'locate', 'active'])
const writing = ref(''),
  turns = ref([]),
  quiet = ref(false),
  reviewing = ref(false),
  busy = ref(false),
  index = ref(0),
  saved = ref(null),
  editor = ref(null)
const consent = ref(false),
  context = ref(''),
  message = ref(''),
  include = ref(false),
  error = ref('')
const mic = useWhisperDictation({
  onText(text) {
    writing.value = [writing.value, text].filter(Boolean).join(' ')
  },
})
const tags = areas.flatMap((a) => a.options || [])
function snippet(r) {
  const lines = (r.body || '')
    .split('\n')
    .map((l) => l.trim())
    .filter(
      (l) =>
        l &&
        !/^Reflect on my practice ·|^Fictional sample /.test(l) &&
        !areas.some((a) => a.title === l) &&
        !l.split(' · ').every((t) => tags.includes(t)),
    )
  return {
    id: r.id,
    date: new Date(r.created_at).toLocaleDateString('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }),
    text:
      lines.join(' ').slice(0, 240) + (lines.join(' ').length > 240 ? '…' : ''),
  }
}
const moments = computed(() => {
  const entries = props.rows.map(snippet).filter((m) => m.text)
  return props.client && entries.length > 1
    ? [entries.at(-1), entries[0]]
    : entries.slice(0, 1)
})
const prompt = computed(() => {
  const questions = [
    moments.value.length === 2
      ? 'Reading those moments together, what do you notice about your part in what happened?'
      : moments.value.length
        ? 'What still feels alive in those words?'
        : 'Which moment from your work has stayed with you?',
    'What do you notice in your body as you return to that moment?',
    'How might each of you have shaped what the other did next?',
    'What would you like to leave unanswered for now?',
  ]
  return questions[index.value % questions.length]
})
const own = computed(() =>
  [...turns.value.map((t) => t.original), writing.value]
    .filter(Boolean)
    .join('\n\n'),
)
const history = computed(() =>
  include.value
    ? turns.value.slice(-4).map(({ you, reply }) => ({ you, reply }))
    : [],
)
const tooLong = computed(
  () =>
    JSON.stringify({
      journal: context.value,
      previous: history.value,
      latest: message.value,
    }).length > 8000,
)
watch(
  () => Boolean(own.value || busy.value || mic.busy.value || reviewing.value),
  (v) => emit('active', v),
)
function cancel() {
  reviewing.value = consent.value = include.value = false
  context.value = message.value = error.value = ''
}
function review() {
  cancel()
  message.value = writing.value
  reviewing.value = true
  include.value = turns.value.length > 0
}
async function send() {
  if (busy.value || !consent.value || !message.value.trim() || tooLong.value)
    return
  busy.value = true
  consent.value = false
  error.value = ''
  try {
    const res = await liveRequest(authenticatedFetch, '/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'journal_patterns',
        version: 'journal-dialogue-v1',
        consent: true,
        context: context.value,
        history: history.value,
        writing: message.value,
      }),
    }, showDraft)
    const data = await res.json()
    if (!res.ok || !data.data?.reply) {
      error.value =
        res.status === 429
          ? 'Your AI allowance or request limit has been reached. You can still save privately.'
          : 'No reply available. Your writing is still here.'
      return
    }
    turns.value.push({
      you: message.value,
      original: writing.value,
      reply: data.data.reply,
    })
    writing.value = ''
    cancel()
  } catch {
    error.value = 'No reply available. Your writing is still here.'
  } finally {
    busy.value = false
    await nextTick()
    if (!reviewing.value) editor.value?.focus()
  }
}
function reset() {
  cancel()
  turns.value = []
  writing.value = ''
  quiet.value = false
  saved.value = null
}
function discard() {
  if (window.confirm('Clear this unsaved conversation?')) reset()
}
async function save() {
  if (!own.value.trim() || busy.value) return
  busy.value = true
  try {
    const row = await createQuickReflection({
      clientId: props.client || null,
      body: own.value,
    })
    reset()
    saved.value = row
    emit('saved', row)
  } catch {
    error.value = 'Could not save. Your writing is still here.'
  } finally {
    busy.value = false
  }
}
</script>
<style scoped>
.conversation {
  max-width: 45rem;
  margin: 2rem auto 3rem;
  line-height: 1.6;
  overflow-wrap: anywhere;
}
.conversation > * + * {
  margin-top: 1rem;
}
blockquote {
  border-left: 3px solid #82aead;
  padding-left: 1rem;
}
small {
  font-size: 0.875rem;
  opacity: 0.8;
}
.words {
  white-space: pre-wrap;
}
button:disabled {
  opacity: 0.55;
}
</style>

