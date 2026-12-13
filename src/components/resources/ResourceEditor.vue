<template>
  <Teleport to="body">
    <dialog ref="dialog" class="m-auto max-h-[90vh] w-[min(34rem,calc(100%-2rem))] overflow-auto rounded-panel border border-border bg-surface-elevated p-5 text-ink backdrop:bg-black/40" aria-labelledby="resource-editor-title" @cancel.prevent="close">
      <form class="space-y-4" @submit.prevent="save">
        <h2 id="resource-editor-title" class="text-h3 font-semibold">{{ resource ? 'Edit resource' : 'Add resource' }}</h2>
        <fieldset :disabled="saving" class="space-y-4">
          <p v-if="starter" class="text-body-sm">This creates a reusable client form from the document text. Remove personal details and fill any gaps before saving. Choose a client separately from Resources to send it.</p>
          <label class="block text-body-sm">Title<input v-model="draft.title" class="control-field mt-1 w-full" maxlength="160" required /></label>
          <label class="block text-body-sm">Description (optional)<textarea v-model="draft.description" class="control-field mt-1 w-full" rows="2" maxlength="1200" /></label>
          <label class="block text-body-sm">Resource text<textarea v-model="draft.formDefinition.contentText" class="control-field mt-1 w-full" rows="4" :maxlength="RESOURCE_TEXT_LIMIT" placeholder="Paste text here or attach a PDF below" /></label>
          <label class="block text-body-sm">
            Attach PDF (up to 2 MB)
            <input type="file" accept=".pdf,application/pdf" class="mt-1 block w-full" @change="selectFile" />
          </label>
          <p v-if="attachmentName && !file" class="text-body-sm text-ink-secondary">Attached PDF · {{ attachmentName }}</p>

          <details :open="draft.formDefinition.items.length > 0" class="space-y-3 rounded-control border border-border p-3">
            <summary class="cursor-pointer text-body-sm font-medium">{{ draft.formDefinition.items.length ? 'Questions for the client' : 'Add questions (optional)' }}</summary>
            <div class="flex flex-wrap gap-2">
              <button v-for="item in blockTypes" :key="item.type" class="button-secondary" type="button" @click="addBlock(item.type)">{{ item.label }}</button>
            </div>
            <div class="space-y-3">
              <article v-for="(item,index) in draft.formDefinition.items" :key="item.id" class="block-card">
                <div class="block-top">
                  <span>{{ blockLabel(item.type) }}</span>
                  <div>
                    <button type="button" :disabled="index===0" aria-label="Move question up" @click="move(index,-1)">↑</button>
                    <button type="button" :disabled="index===draft.formDefinition.items.length-1" aria-label="Move question down" @click="move(index,1)">↓</button>
                    <button type="button" class="danger" @click="remove(index)">Remove</button>
                  </div>
                </div>

                <label>Question / heading<input v-model="item.label" /></label>
                <label>Help text<input v-model="item.help" placeholder="Optional" /></label>

                <div v-if="item.type==='single_choice' || item.type==='checkboxes'" class="choices">
                  <div v-for="(choice,choiceIndex) in item.choices" :key="choiceIndex" class="choice-edit">
                    <input v-model="choice[1]" :placeholder="`Option ${choiceIndex+1}`" />
                    <button type="button" aria-label="Remove option" @click="item.choices.splice(choiceIndex,1)">×</button>
                  </div>
                  <button type="button" class="mini" @click="addChoice(item)">+ Add option</button>
                </div>

                <div v-if="item.type==='scale'" class="scale-grid">
                  <label>Minimum<input v-model.number="item.min" type="number" /></label>
                  <label>Maximum<input v-model.number="item.max" type="number" /></label>
                  <label>Step<input v-model.number="item.step" type="number" min="1" /></label>
                </div>

                <label v-if="item.type!=='signature'" class="required-row"><input v-model="item.required" type="checkbox" /> Required</label>
              </article>
            </div>
            <details v-if="draft.formDefinition.items.length" class="space-y-2">
              <summary class="cursor-pointer text-body-sm">Preview questions</summary>
              <ResourceFormRenderer v-model="previewAnswers" :definition="draft.formDefinition" />
            </details>
          </details>
          <label v-if="starter" class="flex gap-2 text-body-sm"><input v-model="reviewed" type="checkbox"/>I’ve reviewed this form and removed all client information.</label>
        </fieldset>
        <p v-if="error" role="alert" class="text-body-sm text-state-danger">{{ error }}</p>
        <div class="flex justify-end gap-2">
          <button type="button" class="button-secondary" :disabled="saving" @click="close">Cancel</button>
          <button type="submit" class="button-primary" :disabled="saving || !canSave">{{ saving ? 'Saving…' : resource ? 'Save changes' : 'Add to my resources' }}</button>
        </div>
      </form>
    </dialog>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import ResourceFormRenderer from './ResourceFormRenderer.vue'
import { RESOURCE_FILE_LIMIT, RESOURCE_TEXT_LIMIT } from '../../lib/resourceContent.js'
import { authenticatedFetch } from '../../lib/api.js'

const props = defineProps({ starter:Object, resource: { type: Object, default: null } })
const emit = defineEmits(['close','saved'])

const baseDefinition = props.resource?.version?.form_definition || { schema: 'helio-form-v1', version: 1, items: [] }
const draft = reactive({
  title: props.resource?.title || props.starter?.title || '',
  description: props.resource?.subtitle || '',
  formDefinition: JSON.parse(JSON.stringify(baseDefinition))
})
if (!Array.isArray(draft.formDefinition.items)) draft.formDefinition.items = []

const dialog = ref(null)
const file = ref(null)
const attachmentName = baseDefinition.attachment?.name
const previewAnswers = ref({})
const saving = ref(false)
const error = ref('')
if(props.starter && !props.resource){
  draft.formDefinition.contentText=props.starter.body
  addBlock('signature')
}
const blockTypes = [
  { type:'signature',label:'Electronic signature' },
  { type: 'short_text', label: 'Short answer' },
  { type: 'long_text', label: 'Long answer' },
  { type: 'scale', label: 'Scale' },
  { type: 'single_choice', label: 'Multiple choice' },
  { type: 'checkboxes', label: 'Checkboxes' },
]

const reviewed=ref(false)
watch([draft,file],()=>{reviewed.value=false},{deep:true})
const canSave = computed(() => draft.title.trim()
  && (!props.starter || (draft.formDefinition.contentText?.trim() && draft.formDefinition.contentText.length<=RESOURCE_TEXT_LIMIT && reviewed.value))
  && (file.value || attachmentName || draft.formDefinition.contentText?.trim() || draft.formDefinition.items.length)
  && draft.formDefinition.items.every(item => item.label?.trim()))

onMounted(() => dialog.value.showModal())

function close() {
  if (!saving.value) emit('close')
}

function selectFile(event) {
  const selected = event.target.files[0]
  error.value = ''
  if (selected && (!/\.pdf$/i.test(selected.name) || selected.size > RESOURCE_FILE_LIMIT)) {
    file.value = null
    event.target.value = ''
    error.value = 'Choose a PDF up to 2 MB.'
    return
  }
  file.value = selected || null
}

async function encodePdf(selected) {
  const bytes = new Uint8Array(await selected.arrayBuffer())
  let binary = ''
  for (let offset = 0; offset < bytes.length; offset += 16384) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 16384))
  }
  return { name: selected.name, data: btoa(binary) }
}

function newId() {
  return `field_${Date.now()}_${Math.random().toString(36).slice(2,7)}`
}
function blockLabel(type) {
  return ({signature:'Electronic signature',short_text:'Short answer',long_text:'Long answer',scale:'Scale',single_choice:'Multiple choice',checkboxes:'Checkboxes'})[type] || 'Field'
}
function addBlock(type) {
  const item = { id:newId(), type, label:'', help:'', required:true }
  if(type==='signature')item.label='Electronic signature'
  if (type === 'scale') Object.assign(item,{min:0,max:10,step:1})
  if (type === 'single_choice' || type === 'checkboxes') item.choices = [['1','Option 1'],['2','Option 2']]
  draft.formDefinition.items.push(item)
}
function addChoice(item) {
  const value = String(item.choices.length + 1)
  item.choices.push([value,`Option ${value}`])
}
function remove(index) {
  draft.formDefinition.items.splice(index,1)
}
function move(index,delta) {
  const next = index + delta
  if (next < 0 || next >= draft.formDefinition.items.length) return
  const [item] = draft.formDefinition.items.splice(index,1)
  draft.formDefinition.items.splice(next,0,item)
}
function normaliseChoices() {
  for (const item of draft.formDefinition.items) {
    if (item.type === 'single_choice' || item.type === 'checkboxes') {
      item.choices = item.choices.map((choice,index) => [String(index+1), String(choice[1] || `Option ${index+1}`)])
    }
  }
}
async function save() {
  if (!canSave.value || saving.value) return
  saving.value = true
  error.value = ''
  normaliseChoices()
  try {
    const completionMode = draft.formDefinition.items.length ? 'complete_in_helio' : 'read_only'
    const response = await authenticatedFetch('/api/resources', {
      method: props.resource ? 'PATCH' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(props.resource ? { resourceId: props.resource.id } : { resourceKind: 'worksheet', audience: 'client' }),
        title: draft.title,
        description: draft.description,
        completionMode,
        formDefinition: draft.formDefinition,
        ...(file.value ? { file: await encodePdf(file.value) } : {})
      })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || 'Could not save this resource.')
    emit('saved', data.resource)
  } catch (cause) {
    error.value = cause.message
  } finally {
    saving.value = false
  }
}
</script>

<style scoped>
.block-card{padding:.75rem;border:1px solid var(--border);border-radius:.6rem}
.block-card label{display:block;margin-top:.5rem;font-size:.85rem}
.block-card input:not([type=checkbox]){width:100%;margin-top:.25rem;padding:.45rem;border:1px solid var(--border);border-radius:.4rem}
.block-top,.choice-edit,.scale-grid{display:flex;align-items:center;gap:.45rem}
.block-top{justify-content:space-between}
.block-top button,.mini,.choice-edit button{padding:.3rem;color:var(--action-link)}
.scale-grid label{min-width:0;flex:1}
.required-row input{margin-right:.35rem}
</style>
