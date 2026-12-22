<template>
  <div class="mx-auto max-w-5xl space-y-6 journal-page workspace-content">
    <header class="space-y-2 pb-1">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <h1 class="type-page-title text-ink">My reflective practice</h1>
        <div class="flex gap-4 text-action-link text-body-sm">
          <a href="/supervision/practice-reflection">Therapist Stance</a>
          <a href="/supervision/workspace">Supervision ↗</a>
        </div>
      </div>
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
            v-model="client" :disabled="active"
            class="ml-2 rounded-control border border-border bg-surface p-2"
            @change="clear"
          >
            <option value="">All my practice</option>
            <option v-for="[id, name] in clients" :key="id" :value="id">
              {{ name }}
            </option>
          </select>
        </label>
        <small v-if="active">Save or clear your writing before changing client.</small>
      </div>
      <nav class="tabs" aria-label="Reflective practice">
        <button v-for="(title,key) in views" :key="key" type="button" :aria-pressed="view===key" @click="show(key)">{{title}}</button>
      </nav>
      <button v-if="client && view==='journal' && sampleCount" type="button" class="text-action-link" @click="openHistory">
        View {{ sampleCount }} fictional sample {{ sampleCount===1?'reflection':'reflections' }} ↓
      </button>
      <ReflectiveConversation v-show="view==='journal'" :key="client" :client="client" :rows="scope" @active="active=$event" @saved="addWriting" @locate="locate"/>
      <div v-if="active && view!=='journal'"><button class="text-action-link" @click="show('journal')">Return to your unfinished reflection</button></div>
      <details ref="previous" :open="view!=='journal'||historyOpen" @toggle.self="historyOpen=$event.target.open" class="space-y-5">
      <summary class="cursor-pointer font-serif text-xl" v-show="view==='journal'">{{view==='journal'?'Previous reflections':'Explore this view'}} · {{filtered.length}}</summary>
      <details :open="!!(theme||search||unresolved)" class="space-y-3">
      <summary class="cursor-pointer text-action-link">Search and filter entries</summary>
      <div class="flex flex-wrap items-center gap-3">
        <label
          ><input v-model="unresolved" type="checkbox" @change="picked = []" />
          Unresolved questions only</label
        >
        <input type="search" aria-label="Search reflections" placeholder="Search reflections…" class="min-w-0 flex-1 rounded-control border border-border bg-surface px-3 py-2" v-model="search" @input="picked=[]"/>
        <select v-if="allThemes.length" v-model="theme" @change="picked=[]" aria-label="Filter by theme" class="max-w-full rounded-control border border-border bg-surface p-2">
          <option value="">All themes</option>
          <option v-for="tag in allThemes" :key="tag" :value="tag">{{tag}}</option>
        </select>
        <button v-if="theme||unresolved||search" class="text-action-link underline" @click="clear">Clear filters</button>
      </div>
      </details>
      <div v-if="view==='journal'" class="flex flex-wrap items-center gap-3">

        <button v-if="recurring.length" class="text-action-link underline" @click="show('patterns')">{{recurring.length}} recurring themes →</button>
        <button class="text-action-link underline" @click="show('patterns')">Explore writing with AI</button>
      </div>
      <div v-if="view==='patterns'" class="space-y-5">
      <JournalPatterns :key="JSON.stringify([client,theme,unresolved,search,filtered.map(r=>r.id)])" :rows="filtered" :label="label" />
      <section
        v-if="scope.length"
        class="space-y-3 rounded-panel bg-surface-muted p-5"
      >
        <h2 class="font-serif text-xl font-semibold">What keeps coming up?</h2>
        <p class="text-body-sm">
          Select a recurring theme to see the entries behind it. Counts cover the selected client or practice.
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
            @click="compareEnds"
          >
            Compare earliest and latest
          </button>
        </div>
      </section>

      <details v-if="filtered.length" @toggle="mapOpen=$event.target.open">
        <summary class="cursor-pointer text-action-link">Activity, triggers and recorded themes</summary>
        <Insights v-if="mapOpen" :reflections="filtered"/>
      </details>
      </div>
      <div v-if="view==='change' && filtered.length" class="space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h2 class="font-serif text-xl font-semibold">How did I respond?</h2>
          <button v-if="filtered.length>1" class="button-secondary" @click="compareEnds">Compare earliest and latest</button>
        </div>
        <ol class="border-l-2 border-border-muted pl-4 space-y-4">
          <li v-for="r in [...filtered].reverse()" :key="r.id">
            <button type="button" class="text-left text-action-link" @click="readEntry(r)">{{label(r)}} · {{response(r)}} →</button>
            <p class="mt-1 text-body-sm text-ink-secondary">{{recognition(r)}}</p>
          </li>
        </ol>
        <details @toggle="growthOpen=$event.target.open">
          <summary class="cursor-pointer text-action-link">Recurring themes, learning and development</summary>
          <Growth v-if="growthOpen" :key="JSON.stringify([client,theme,unresolved,search])" :allow-whole-practice="!client&&!theme&&!search&&!unresolved" :reflections="filtered"/>
        </details>
      </div>
      <section ref="comparePanel" tabindex="-1" v-if="comparison.length === 2" class="space-y-3">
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
          <template v-if="comparison[0].client_id && comparison[0].client_id===comparison[1].client_id">
            What did you find yourself doing in response to your client each time?
            How might your response and theirs have kept something familiar going between you?
            Was there a moment when either of you did something different?
          </template>
          <template v-else>What did you feel drawn to do in each encounter? What seemed to change between you and the person you were with?</template>
        </p>
      </section>
      <h2 v-if="view!=='journal'" class="font-serif text-xl">Related entries · {{filtered.length}}</h2>
      <p v-if="!filtered.length">
        {{
          scope.length
            ? 'No entries match these filters.'
            : 'Save your first reflection in the Journal to begin.'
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
            r.workspace_content?.guidedPractice?.tags.join(' · ') ||
            'Written reflection'
          }}
        </p>
        <details class="mt-2" :id="'reflection-'+r.id">
          <summary class="cursor-pointer text-action-link">
            <span v-if="r.workspace_content?.fictionalSample">Sample · </span>{{entryTitle(r)}}
          </summary>
          <p class="my-3 whitespace-pre-wrap break-words">{{ r.body }}</p>
          <div class="flex flex-wrap gap-4 text-action-link text-body-sm">
            <button v-if="r.workspace_content?.quickCaptureState==='captured'" @click="$emit('develop-reflection',r)">Develop reflection</button>
            <button @click="$emit('open-reflection',r)">Review and map</button>
            <button v-if="r.client_id && r.session_ref" @click="$emit('go-to-session',r)">Open session</button>
            <button v-else-if="!r.workspace_content?.guidedPractice && !r.client_id" @click="$emit('edit-reflection',r)">Edit</button>
            <button @click="$emit('delete-reflection',r)">Delete</button>
          </div>
        </details>
        <p v-if="saveError === r.id" role="alert">
          Could not update supervision. Try again.
        </p>
      </article>
      </details>
    </template>
  </div>
</template>
<script setup>
import ReflectiveConversation from '../../components/workspace/ReflectiveConversation.vue'
const active=ref(false)
function addWriting(row){
  const linked=scope.value.find(r=>r.client_id===row.client_id)?.clients
  rows.value.unshift({...row,clients:linked})
  clear()
}
const historyOpen=ref(false), previous=ref(null)
async function locate(row){clear();await nextTick();previous.value.open=true;readEntry(row)}

import JournalPatterns from "../../components/workspace/JournalPatterns.vue"
import { computed, ref, onMounted, watch, nextTick, inject, defineAsyncComponent } from 'vue'
defineOptions({inheritAttrs:false})
defineEmits(['open-reflection','edit-reflection','go-to-session','develop-reflection','delete-reflection'])
const Growth=defineAsyncComponent(()=>import('./SupervisionGrowth.vue'))
const Insights=defineAsyncComponent(()=>import('./SupervisionInsights.vue'))
import { useRoute } from 'vue-router'
import {
  practiceHistory,
  setReflectionSupervisionSelection,
} from '../../lib/reflections.js'
import { areas } from '../../lib/guidedPractice.js'
const route = useRoute()
const shared=inject('practiceJournal',null)
const views={journal:'Journal',patterns:'Patterns',change:'Change over time'}
const view=ref('journal'), search=ref(''), comparePanel=ref(null), mapOpen=ref(false),growthOpen=ref(false)
const rows = shared?.rows || ref([]),
  client = ref(
    typeof route.query.client === 'string' ? route.query.client : '',
  ),
  picked = ref([]),
  theme = ref(''),
  unresolved = ref(false)
const loading = shared?.loading || ref(true),
  failed = shared?.failed || ref(false),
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
const sampleCount=computed(()=>scope.value.filter(r=>r.workspace_content?.fictionalSample).length)
async function openHistory(){
  clear()
  await nextTick()
  if(!previous.value)return
  previous.value.open=true
  previous.value.querySelector('summary')?.focus()
  previous.value.scrollIntoView({block:'center'})
}
const rowTags=r=>[...new Set([...(r.workspace_content?.guidedPractice?.tags||[]),r.theme,r.workspace_content?.reflectiveMap?.innerPosition].filter(Boolean))]
const allThemes=computed(()=>[...new Set(scope.value.flatMap(rowTags))].sort())
const recurring = computed(() => allThemes.value.map(tag=>[tag,scope.value.filter(r=>rowTags(r).includes(tag))]).filter(([,rs])=>rs.length>=2).sort((a,b)=>b[1].length-a[1].length))
const entryTitle=r=>r.workspace_content?.fictionalSample ? r.body.split('\n')[0].replace(/^Reflect on my practice · /,'') : 'Read reflection'
const recognition=r=>r.body?.split('What am I beginning to recognise?\n')[1]?.split('\n\n')[0] || r.workspace_content?.reflectiveMap?.spaceCreated || r.body?.slice(0,160)
function show(key){view.value=key;mapOpen.value=growthOpen.value=false}
function compareEnds(){picked.value=[filtered.value.at(-1).id,filtered.value[0].id]}
async function readEntry(row){
  await nextTick()
  const el=document.getElementById('reflection-'+row.id)
  if(el){el.open=true;el.scrollIntoView?.({block:'center'})}
}
watch(()=>route.query.view, v=>show(Object.hasOwn(views,v)?v:'journal'),{immediate:true})
watch(()=>route.query.client,v=>{client.value=typeof v==='string'?v:'';clear()})
watch(comparisonSource, async pair=>{if(pair.length===2){await nextTick();comparePanel.value?.focus()}})
function comparisonSource(){return picked.value}

const filtered = computed(() =>
  scope.value.filter((r) => {
    const g = r.workspace_content?.guidedPractice
    return (
      (!theme.value || rowTags(r).includes(theme.value)) &&
      (!search.value.trim() || [r.body,r.clients?.display_name,r.session_ref,...rowTags(r)].join(' ').toLowerCase().includes(search.value.trim().toLowerCase())) &&
      (!unresolved.value || g?.unresolved || r.supervision_question?.trim())
    )
  }),
)
const comparison = computed(() =>
  filtered.value.filter((r) => picked.value.includes(r.id)).reverse(),
)
const response = (r) =>
  r.workspace_content?.guidedPractice?.tags
    .filter((t) => areas[2].options.includes(t))
    .join(' · ') || r.workspace_content?.reflectiveMap?.innerPosition || 'No response selected'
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
  search.value=''
  theme.value = ''
  picked.value = []
  unresolved.value = false
}
async function load() {
  if(shared)return shared.load()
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
onMounted(()=>{if(!shared) load()})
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
.tabs {display:flex;gap:1.4rem;border-bottom:1px solid #cad7d6;flex-wrap:wrap;row-gap:0}
.tabs button {padding:.75rem 0;border-bottom:3px solid transparent;font-weight:600}
.tabs button[aria-pressed=true] {border-color:#15655f;color:#155f59}
@media(max-width:520px){.tabs{gap:.85rem;font-size:.875rem}}

.journal-page {
  padding-bottom: calc(6rem + env(safe-area-inset-bottom, 0px));
}
.chip[aria-pressed='true'] {
  background: #165955;
  color: white;
}
</style>

