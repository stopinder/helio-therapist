<template>
  <section aria-labelledby="resources-heading" class="space-y-stack-lg">
    <div class="flex flex-col md:flex-row md:items-end justify-between gap-stack-md border-b border-border pb-stack-md">
      <div>
        <h2 id="resources-heading" class="text-h2 font-semibold text-ink">Resources</h2>
        <p class="text-body-sm text-ink-secondary mt-1">Materials and activities for this client.</p>
      </div>
      <button v-if="!archived" type="button" class="min-h-[2.75rem] px-inline-md py-stack-xs border border-border bg-surface-elevated text-body-sm font-medium text-ink rounded-control hover:bg-surface-subtle" @click="pickerOpen = true">Send resource</button>
    </div>

    <p v-if="loading" class="text-body-sm text-ink-muted py-stack-lg" aria-live="polite">Loading resources…</p>
    <div v-else-if="error" class="rounded-panel border border-state-danger/20 bg-surface-elevated p-inline-lg py-stack-md">
      <p class="text-body-sm text-state-danger">{{ error }}</p>
      <button type="button" class="text-body-sm text-action-link font-medium mt-stack-sm hover:underline" @click="load">Try again</button>
    </div>
    <div v-else-if="!groups.active.length && !groups.completed.length" class="border-y border-border py-stack-xl text-center">
      <p class="text-body text-ink-secondary">No resources have been sent to this client yet.</p>
    </div>

    <div v-else class="space-y-stack-xl">
      <section v-if="groups.active.length" aria-labelledby="active-resources-heading">
        <h3 id="active-resources-heading" class="text-caption uppercase tracking-wide text-ink-muted mb-stack-md">Active</h3>
        <div class="space-y-stack-sm">
          <article v-for="item in groups.active" :key="item.id" class="bg-surface-elevated border border-border-muted rounded-panel p-inline-md py-stack-md flex items-start justify-between gap-inline-md">
            <div>
              <p class="text-body font-medium text-ink">{{ item.title }}</p>
              <div class="flex flex-wrap gap-x-inline-sm gap-y-1 mt-1">
                <span class="text-caption text-ink-muted">{{ typeLabel(item.kind) }}</span>
                <span v-if="item.status!=='assigned'" class="text-caption text-ink-muted">• Sent {{ formatDate(item.sentAt) }}</span>
                <span v-if="item.dueAt" class="text-caption text-ink-muted">• Due {{ formatDate(item.dueAt) }}</span>
              </div>
            </div>
            <div class="text-right shrink-0">
              <StatusBadge :status="item.status" :label="item.statusLabel" />
              <button v-if="item.status==='assigned' && !archived" type="button" class="block text-action-link text-body-sm mt-2" @click="sendingItem = item">Send to client</button>
              <button v-if="item.status==='awaiting_review'" type="button" class="block text-action-link text-body-sm mt-2" @click="openResponse(item)">View response</button>
            </div>
          </article>
        </div>
      </section>

      <section v-if="groups.completed.length" aria-labelledby="completed-resources-heading">
        <h3 id="completed-resources-heading" class="text-caption uppercase tracking-wide text-ink-muted mb-stack-md">Completed</h3>
        <div class="space-y-stack-sm">
          <article v-for="item in groups.completed" :key="item.id" class="bg-surface-elevated border border-border-muted rounded-panel p-inline-md py-stack-md flex items-start justify-between gap-inline-md">
            <div>
              <p class="text-body font-medium text-ink">{{ item.title }}</p>
              <div class="flex flex-wrap gap-x-inline-sm gap-y-1 mt-1">
                <span class="text-caption text-ink-muted">{{ typeLabel(item.kind) }}</span>
                <span v-if="item.reviewedAt" class="text-caption text-ink-muted">• Reviewed {{ formatDate(item.reviewedAt) }}</span>
                <span v-else-if="item.completedAt" class="text-caption text-ink-muted">• Completed {{ formatDate(item.completedAt) }}</span>
                <span class="text-caption text-ink-muted">• Sent {{ formatDate(item.sentAt) }}</span>
              </div>
            </div>
            <div class="text-right shrink-0">
              <StatusBadge :status="item.status === 'reviewed' || item.status === 'completed' ? 'success' : item.status" :label="item.statusLabel" />
              <button type="button" class="block text-action-link text-body-sm mt-2" @click="openResponse(item)">View response</button>
            </div>
          </article>
        </div>
      </section>
    </div>

    <p v-if="responseError" role="alert" class="text-body-sm text-state-danger">{{ responseError }}</p>
    <ClientResourceAction v-if="sendingItem" :client="client" :resource="{ title: sendingItem.title, assignmentId: sendingItem.id }" @close="sendingItem = null" @changed="load" />
    <Teleport to="body">
      <dialog ref="responseDialog" class="m-auto max-h-[85vh] w-[min(36rem,calc(100%-2rem))] overflow-auto rounded-panel border border-border bg-surface-elevated p-5 text-ink backdrop:bg-black/40">
        <h3 class="text-h3 font-semibold">{{ response?.title }}</h3>
        <p v-if="response?.score != null" class="text-body-sm mt-2">Total score {{ response.score }}</p>
        <details v-if="response?.text" class="my-3"><summary>View original form text</summary><p class="whitespace-pre-wrap break-words">{{response.text}}</p></details>
        <dl v-if="response?.answers.length"  class="space-y-3 my-4">
          <div v-for="answer in response.answers" :key="answer.id">
            <dt class="font-medium">{{ answer.label }}</dt>
            <dd class="whitespace-pre-wrap break-words">{{ answer.value }}</dd>
          </div>
        </dl>
        <p v-else class="my-4 text-body-sm">No structured answers are available.</p>
        <form method="dialog"><button class="button-secondary">Close</button></form>
      </dialog>
    </Teleport>
    <ResourcePicker v-if="pickerOpen" :client="client" @close="pickerOpen = false" @sent="handleSent" />
  </section>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import ClientResourceAction from '../resources/ClientResourceAction.vue'
import { authenticatedFetch } from '../../lib/api.js'
import { displayAnswer, formItems } from '../../lib/resourceForms.js'
import { listClientResources } from '../../lib/clientResources.js'
import ResourcePicker from '../tools/ResourcePicker.vue'
import StatusBadge from './StatusBadge.vue'

const props = defineProps({
  client: { type: Object, required: true }
})

const groups = ref({ active: [], completed: [] })
const loading = ref(false)
const error = ref('')
const pickerOpen = ref(false)
const sendingItem = ref(null)
const response = ref(null)
const responseDialog = ref(null)
const responseError = ref('')
let responseRequest = 0

async function openResponse(item) {
  const request = ++responseRequest
  responseError.value = ''
  try {
    const result = await authenticatedFetch(`/api/resource-assignments?assignmentId=${encodeURIComponent(item.id)}`)
    const data = await result.json().catch(() => ({}))
    if (request !== responseRequest) return
    if (!result.ok) throw new Error(data.error || 'The response could not be loaded.')
    const assignment = data.assignment
    const submitted = Array.isArray(assignment.client_resource_responses) ? assignment.client_resource_responses[0] : assignment.client_resource_responses
    const measure = Array.isArray(assignment.outcome_measure_results) ? assignment.outcome_measure_results[0] : assignment.outcome_measure_results
    response.value = {
      title: item.title,
      text: assignment.resource_versions?.form_definition?.contentText,
      score: measure?.scores?.total,
      answers: submitted ? formItems(assignment.resource_versions?.form_definition).map(field => ({
        id: field.id,
        label: field.label,
        value: displayAnswer(field, submitted.structured_answers?.[field.id])
      })) : []
    }
    if (!responseDialog.value.open) responseDialog.value.showModal()
  } catch (cause) {
    if (request === responseRequest) responseError.value = cause.message
  }
}
const archived = props.client?.archived === true

async function load() {
  loading.value = true
  error.value = ''
  try {
    groups.value = await listClientResources(props.client.id)
  } catch (cause) {
    error.value = cause?.message || 'Resources could not be loaded.'
  } finally {
    loading.value = false
  }
}

function handleSent(result) {
  if (!result?.awaitingClose) pickerOpen.value = false
  load()
}

function typeLabel(kind) {
  return ({
    worksheet: 'Worksheet',
    thought_record: 'Thought record',
    behavioural_experiment: 'Behavioural experiment',
    sleep_diary: 'Sleep diary',
    psychoeducation: 'Psychoeducation',
    diagnostic_tool: 'Diagnostic tool',
    outcome_measure: 'Outcome measure',
    therapist_resource: 'Therapist resource',
    document: 'Document'
  })[kind] || 'Resource'
}

function formatDate(value) {
  if (!value) return ''
  return new Date(value).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
}

onMounted(load)
</script>
