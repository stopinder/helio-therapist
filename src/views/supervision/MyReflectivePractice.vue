<template>
  <div class="mx-auto max-w-5xl space-y-6 journal-page px-4 pt-4 md:px-9 md:pt-9">
    <header class="space-y-2 border-b border-border-muted pb-5">
      <h1 class="type-page-title text-ink">My reflective practice</h1>
      <p class="text-ink-secondary">
        Your private writing over time. Compare what you noticed, how you
        responded and what remains open.
      </p>
    </header>
    <p v-if="loading" role="status">Opening your reflections…</p>
    <div v-else-if="failed" role="alert">
      Could not load your reflections.
      <button class="text-action-link underline" @click="load">
        Try again
      </button>
    </div>
    <template v-else>
      <div class="flex flex-wrap items-center gap-4">
        <label class="font-semibold"
          >Show
          <select
            v-model="client"
            class="ml-2 rounded-control border border-border bg-surface p-2"
            @change="clear"
          >
            <option value="">All my practice</option>
            <option v-for="[id, name] in clients" :key="id" :value="id">
              {{ name }}
            </option>
          </select>
        </label>
        <label
          ><input v-model="unresolved" type="checkbox" @change="picked = []" />
          Unresolved questions only</label
        >
      </div>
      <section
        v-if="scope.length"
        class="space-y-3 rounded-panel bg-surface-muted p-5"
      >
        <h2 class="font-serif text-xl font-semibold">What keeps coming up?</h2>
        <p class="text-body-sm">
          Based on themes you selected in separate entries. Older free writing
          stays in your journal and isn’t automatically labelled.
        </p>
        <p v-if="!recurring.length">
          Select a theme in two reflections to see it here.
        </p>
        <div class="flex flex-wrap gap-2">
          <button
            v-for="[tag, group] in recurring"
            :key="tag"
            type="button"
            class="chip rounded-full border border-border bg-surface px-3 py-2"
            :aria-pressed="theme === tag"
            @click="toggleTheme(tag)"
          >
            {{ tag }} · {{ group.length }}
          </button>
        </div>
        <div v-if="theme && filtered.length >= 2" class="space-y-2">
          <p>
            With “{{ theme }}” selected, your earliest response was
            <strong>{{ response(filtered.at(-1)) }}</strong>. Your latest was
            <strong>{{ response(filtered[0]) }}</strong>.
          </p>
          <button
            class="text-action-link underline"
            @click="picked = [filtered.at(-1).id, filtered[0].id]"
          >
            Compare earliest and latest
          </button>
        </div>
      </section>
      <JournalPatterns :key="JSON.stringify([client,theme,unresolved])" :rows="filtered" :label="label" />
      <section v-if="comparison.length === 2" class="space-y-3">
        <div class="flex justify-between">
          <h2 class="font-serif text-xl">Then and now</h2>
          <button class="text-action-link" @click="picked = []">
            Close comparison
          </button>
        </div>
        <div class="grid gap-3 md:grid-cols-2">
          <article
            v-for="r in comparison"
            :key="r.id"
            class="surface-card min-w-0 p-4"
          >
            <h3 class="font-semibold">{{ label(r) }}</h3>
            <p class="mt-3 whitespace-pre-wrap break-words">{{ r.body }}</p>
          </article>
        </div>
        <p class="text-ink-secondary">
          Where did you have more room to choose your response? What still feels
          familiar?
        </p>
      </section>
      <div class="flex flex-wrap items-baseline justify-between gap-2">
        <h2 class="font-serif text-xl">
          Private journal · {{ filtered.length }}
        </h2>
        <button
          v-if="theme || unresolved"
          class="text-action-link underline"
          @click="clear"
        >
          Clear filters
        </button>
      </div>
      <p v-if="!filtered.length">
        {{
          scope.length
            ? 'No entries match these filters.'
            : 'Open Reflect on my practice in a session or client workspace, then save privately to begin.'
        }}
      </p>
      <p v-else class="text-ink-secondary">
        Select two entries to compare. Dates show when you wrote each
        reflection.
      </p>
      <article
        v-for="r in filtered"
        :key="r.id"
        class="border-b border-border-muted pb-4"
      >
        <div class="flex flex-wrap items-center justify-between gap-3">
          <label class="flex items-center gap-2 font-semibold"
            ><input
              type="checkbox"
              v-model="picked"
              :value="r.id"
              :disabled="picked.length === 2 && !picked.includes(r.id)"
            />
            {{ label(r) }}</label
          >
          <button
            class="text-action-link underline"
            :disabled="!!saving"
            @click="select(r)"
          >
            {{
              r.included_in_supervision
                ? 'Remove from supervision'
                : 'Add to supervision'
            }}
          </button>
        </div>
        <p
          v-if="r.workspace_content?.guidedPractice"
          class="mt-2 text-body-sm text-ink-secondary"
        >
          {{
            r.workspace_content.guidedPractice.sessions.length === 1
              ? 'Individual session'
              : 'Across sessions'
          }}
          ·
          {{
            r.workspace_content.guidedPractice.tags.join(' · ') ||
            'Written reflection'
          }}
        </p>
        <details class="mt-2">
          <summary class="cursor-pointer text-action-link">
            Read reflection
          </summary>
          <p class="my-3 whitespace-pre-wrap break-words">{{ r.body }}</p>
        </details>
        <p v-if="saveError === r.id" role="alert">
          Could not update supervision. Try again.
        </p>
      </article>
    </template>
  </div>
</template>
<script setup>
import JournalPatterns from "../../components/workspace/JournalPatterns.vue"
import { computed, ref, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import {
  practiceHistory,
  setReflectionSupervisionSelection,
} from '../../lib/reflections.js'
import { areas, patterns } from '../../lib/guidedPractice.js'
const route = useRoute()
const rows = ref([]),
  client = ref(
    typeof route.query.client === 'string' ? route.query.client : '',
  ),
  picked = ref([]),
  theme = ref(''),
  unresolved = ref(false)
const loading = ref(true),
  failed = ref(false),
  saving = ref(false),
  saveError = ref(null)
const clients = computed(() => {
  const list = new Map()
  if (client.value) list.set(client.value, 'Selected client')
  for (const row of rows.value)
    if (row.client_id)
      list.set(row.client_id, row.clients?.display_name || 'Linked client')
  return Array.from(list)
})
const scope = computed(() =>
  rows.value.filter((r) => !client.value || r.client_id === client.value),
)
const recurring = computed(() => patterns(scope.value))
const filtered = computed(() =>
  scope.value.filter((r) => {
    const g = r.workspace_content?.guidedPractice
    return (
      (!theme.value || g?.tags.includes(theme.value)) &&
      (!unresolved.value || g?.unresolved || r.supervision_question?.trim())
    )
  }),
)
const comparison = computed(() =>
  filtered.value.filter((r) => picked.value.includes(r.id)).reverse(),
)
const response = (r) =>
  r.workspace_content.guidedPractice.tags
    .filter((t) => areas[2].options.includes(t))
    .join(' · ') || 'No response selected'
const label = (r) =>
  [
    new Date(r.created_at).toLocaleString('en-GB', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
    r.clients?.display_name,
  ]
    .filter(Boolean)
    .join(' · ')
function toggleTheme(tag) {
  theme.value = theme.value === tag ? "" : tag
  picked.value = []
}
function clear() {
  theme.value = ''
  picked.value = []
  unresolved.value = false
}
async function load() {
  loading.value = true
  failed.value = false
  try {
    rows.value = await practiceHistory()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}
onMounted(load)
async function select(row) {
  saving.value = true
  saveError.value = null
  const included = !row.included_in_supervision
  try {
    await setReflectionSupervisionSelection({ reflectionId: row.id, included })
    row.included_in_supervision = included
  } catch {
    saveError.value = row.id
  } finally {
    saving.value = false
  }
}
</script>
<style scoped>
.journal-page {
  padding-bottom: calc(6rem + env(safe-area-inset-bottom, 0px));
}
.chip[aria-pressed='true'] {
  background: #165955;
  color: white;
}
</style>

