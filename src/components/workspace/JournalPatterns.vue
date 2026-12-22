<template>
  <aside class="surface-card space-y-3 p-5">
    <h2 class="font-serif text-xl font-semibold">
      Explore patterns in my writing
    </h2>
    <p class="text-body-sm">
      Optional AI review of 2–5 private entries, including free writing without
      themes. Your usual journal and comparison work without AI.
    </p>
    <template v-if="!open">
      <p v-if="rows.length < 2">Save at least two reflections to begin.</p>
      <button
        v-else
        type="button"
        class="button-secondary"
        @click="open = true"
      >
        Choose entries
      </button>
    </template>
    <template v-else>
      <fieldset :disabled="busy" class="space-y-3">
        <legend class="font-semibold">
          Select entries · {{ chosen.length }} of 5
        </legend>
        <div class="max-h-52 overflow-auto divide-y divide-border-muted">
          <label
            v-for="r in rows"
            :key="r.id"
            class="flex items-start gap-2 py-3"
          >
            <input
              type="checkbox"
              class="mt-1"
              :checked="!!drafts[r.id]"
              :disabled="!drafts[r.id] && chosen.length >= 5"
              @change="toggle(r)"
            />
            <span class="min-w-0"
              >{{ label(r)
              }}<span class="block truncate text-body-sm text-ink-secondary">{{
                excerpt(r).slice(0, 85) || 'No free writing'
              }}</span></span
            >
          </label>
        </div>
        <template v-if="chosen.length">
          <h3 class="font-semibold">Review what will be sent</h3>
          <p>
            These are editable copies, oldest first. Remove identifying details,
            quoted AI prompts and anything you want to keep private. Edits here
            leave your journal unchanged.
          </p>
          <label v-for="(r, i) in chosen" :key="r.id" class="block">
            Entry {{ i + 1 }} · {{ label(r) }}
            <textarea
              v-model="drafts[r.id].text"
              rows="4"
              class="mt-1 w-full rounded-control border border-border bg-surface p-3"
              @input="invalidate"
            />
          </label>
          <p class="text-body-sm">
            {{ size }} / 7,000 characters · At least 12 characters per entry.
            Use distinct excerpts.
          </p>
          <p class="text-body-sm">
            Helios sends only the numbered text above to OpenAI. Client records,
            session transcripts and unselected entries are excluded. Helios does
            not save the result or add it to supervision. One AI action.
          </p>
          <label
            class="flex items-start gap-2 rounded-control bg-surface-muted p-3"
          >
            <input
              v-model="consent"
              type="checkbox"
              :disabled="!valid"
              class="mt-1"
            />
            <span
              >I consent to Helios sending {{ chosen.length === 1 ? "this excerpt" : "these " + chosen.length + " excerpts" }} to
              OpenAI for this analysis only.</span
            >
          </label>
          <button
            type="button"
            class="button-primary"
            :disabled="!valid || !consent || busy"
            @click="analyse"
          >
            {{ busy ? 'Reading your excerpts…' : 'Analyse these excerpts' }}
          </button>
        </template>
      </fieldset>
      <p v-if="error" role="alert" class="text-state-danger">{{ error }}</p>
      <div v-if="result" class="space-y-4" aria-live="polite">
        <h3 ref="heading" tabindex="-1" class="font-serif text-xl">
          Possible patterns
        </h3>
        <p v-if="!result.patterns.length">
          No clear recurring pattern emerged from these excerpts.
        </p>
        <p v-else>
          Consider what fits and what you would question. The quotes are checked
          against your copies. The interpretation may be wrong.
        </p>
        <article
          v-for="(p, i) in result.patterns"
          :key="i"
          class="space-y-3 border-t border-border-muted pt-4"
        >
          <h4 class="font-semibold">{{ p.pattern }}</h4>
          <p>{{ p.reading }}</p>
          <blockquote
            v-for="e in p.evidence"
            :key="e.entry"
            class="border-l-2 border-action-link pl-3"
          >
            <span class="block text-caption text-ink-secondary"
              >Entry {{ e.entry }} · {{ label(chosen[e.entry - 1]) }}</span
            >
            “{{ e.quote }}”
          </blockquote>
          <h5 class="font-semibold">Another reading</h5>
          <p>{{ p.alternative }}</p>
          <h5 class="font-semibold">For supervision</h5>
          <p>{{ p.question }}</p>
        </article>
      </div>
      <button
        type="button"
        class="text-action-link underline"
        :disabled="busy"
        @click="close"
      >
        Close and clear
      </button>
    </template>
  </aside>
</template>
<script setup>
import { computed, ref, nextTick } from 'vue'
import { areas } from '../../lib/guidedPractice.js'
import { authenticatedFetch } from '../../lib/api.js'
const props = defineProps({
  rows: { type: Array, required: true },
  label: { type: Function, required: true },
})
const open = ref(false),
  drafts = ref({}),
  consent = ref(false),
  busy = ref(false),
  error = ref(''),
  result = ref(null),
  heading = ref(null)
const chosen = computed(() =>
  props.rows.filter((r) => drafts.value[r.id]).reverse(),
)
const texts = computed(() =>
  chosen.value.map((r) => drafts.value[r.id].text.trim()),
)
const size = computed(() => texts.value.join('').length)
const valid = computed(
  () =>
    chosen.value.length >= 2 &&
    chosen.value.length <= 5 &&
    size.value <= 7000 &&
    texts.value.every((t) => t.length >= 12) &&
    new Set(texts.value).size === chosen.value.length,
)
const tags = new Set(areas.flatMap((a) => a.options || []))
function excerpt(r) {
  const name = r.clients?.display_name?.trim()
  let text = String(r.body || '')
    .replace(/^Reflect on my practice · [^\n]*\n*/, '')
    .split('\n')
    .filter(
      (line) =>
        !areas.some((a) => a.title === line.trim()) &&
        !line.split(' · ').every((t) => tags.has(t.trim())),
    )
    .join('\n')
    .trim()
  if (name) text = text.replaceAll(name, '[client]')
  return text.replace(/\b[\w.+-]+@[\w.-]+\.[a-z]{2,}\b/gi, '[email]')
}
function invalidate() {
  consent.value = false
  result.value = null
  error.value = ''
}
function toggle(r) {
  invalidate()
  if (drafts.value[r.id]) delete drafts.value[r.id]
  else drafts.value[r.id] = { text: excerpt(r) }
}
function close() {
  invalidate()
  drafts.value = {}
  open.value = false
}
async function analyse() {
  if (!consent.value || !valid.value || busy.value) return
  const entries = chosen.value.map((r, i) => ({
    id: r.id,
    text: texts.value[i],
  }))
  invalidate()
  busy.value = true
  try {
    const response = await authenticatedFetch('/api/ai/assist', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: 'journal_patterns',
        version: 'journal-patterns-v1',
        consent: true,
        entries,
      }),
    })
    const data = await response.json()
    if (!response.ok || !Array.isArray(data.data?.patterns)) {
      error.value =
        data.error?.message || 'Review unavailable. Your journal is unchanged.'
      return
    }
    result.value = data.data
    await nextTick()
    heading.value?.focus()
  } catch {
    error.value = 'Review unavailable. Your journal is unchanged.'
  } finally {
    busy.value = false
  }
}
</script>
