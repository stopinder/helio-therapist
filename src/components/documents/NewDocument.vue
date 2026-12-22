<template>
  <dialog ref="picker" class="m-auto rounded-panel bg-surface text-ink p-5 w-[94vw] max-w-4xl backdrop:bg-black/40" aria-labelledby="new-document-heading" @cancel.prevent="closePicker">
    <div class="flex justify-between items-center mb-4">
      <h2 class="text-h2" id="new-document-heading">New document</h2>
      <button class="button-secondary" @click="closePicker" :disabled="batchPanel?.busy">Close</button>
    </div>
    <button v-if="batch" type="button" class="text-action-link text-body-sm mb-3" :disabled="batchPanel?.busy" @click="toggleBatch">Back to templates</button>
    <template v-if="batch">
      <label v-if="!client" class="block mb-3">Client
        <select v-model="clientId" :disabled="!!batchPanel?.busy || !!batchPanel?.unsaved" class="block w-full p-2 border border-border rounded-control">
          <option value="">Choose a client</option>
          <option v-for="person in clients" :key="person.id" :value="person.id">{{person.display_name || person.name}}</option>
        </select>
      </label>
      <strong v-else>{{client.display_name || client.name}}</strong>
      <SessionDrafts v-if="selected && !selected.archived" ref="batchPanel" :key="selected.id" :client="selected" :anchor-id="anchorId" @saved="emit('saved',$event)" @open="openBatchDocuments"/>
      <p v-if="error" role="alert">{{error}}</p>
    </template>
    <template v-else>
    <div v-if="compact"  class="rounded-control bg-surface-subtle p-4">
      <button class="text-action-link text-body-sm" @click="compact=false">Change template</button>
      <p class="mt-2 whitespace-pre-line break-words max-h-[30dvh] overflow-auto text-body-sm">{{ choice.body }}</p>
    </div>
    <div v-else-if="!browse" class="space-y-2">
      <p v-if="client" class="font-semibold">{{ client.display_name || client.name }}</p>
      <button v-for="item in common" :key="item.key" type="button"
        class="flex w-full items-center justify-between rounded-control border border-border p-4 text-left hover:bg-surface-subtle"
        :aria-pressed="choice?.key===item.key" @click="choice=item; if(client) start()">
        {{ item.label }} <span aria-hidden="true">{{choice?.key===item.key?'✓':'→'}}</span>
      </button>
      <button class="text-action-link py-2" @click="browse=true; choice=null">Browse all templates</button>
    </div>
    <div v-else>
      <button class="text-action-link mb-3" @click="browse=false; choice=null">← Common documents</button>
      <nav aria-label="What would you like to prepare?" class="flex flex-wrap gap-2 mb-4">
        <button v-for="group in purposes" :key="group.label" class="min-h-touch rounded-control px-3 text-body-sm font-medium" :aria-pressed="purpose===group"
          :class="purpose===group ? 'bg-state-selected text-action-link' : 'text-ink-secondary hover:bg-surface-subtle'" @click="purpose=group; choice=null">{{ group.label }}</button>
      </nav>
      <TemplateGallery :key="purpose.label" picker :items="filteredChoices" :selected="choice" @choose="choice=$event">
      <button v-if="!client" class="button-secondary" @click="emit('custom')">+ Custom template</button>
    </TemplateGallery></div>
    <p v-if="choice" class="mt-2 text-body-sm font-semibold">Selected · {{ choice.label }}</p>
    <p v-if="client && (browse || compact)" class="mt-4 font-semibold">{{ client.display_name || client.name }}</p>
    <label v-else-if="choice && !client" class="block mt-4">Save to
      <select v-model="clientId" class="w-full border border-border rounded-control p-3 bg-surface">
        <option value="" :disabled="choice.clientOnly">{{ choice.clientOnly?'Choose a client':'Practice library' }}</option>
        <option v-for="person in clients" :key="person.id" :value="person.id">{{ person.display_name || person.name }}</option>
      </select>
    </label>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="choice && selected" class="mt-2 text-caption">Choose clinical material in the editor. Nothing is sent to the recipient.</p>
    <button v-if="choice" class="button-primary mt-4 w-full" :disabled="!choice || (choice.clientOnly && !selected)" @click="start">Open editor</button>
    <button v-if="!choice" type="button" class="block text-action-link text-body-sm mt-4" @click="toggleBatch">Multiple drafts from one session</button>
    </template>
  </dialog>
  <ClientDocumentComposer v-if="writing" :key="writing.id" :client="writing" :client-email="writing.email || ''"
     :initial-document-type="clientType" :starter="choice" :anchor-id="anchorId"
    @saved="emit('saved',$event)" @close="emit('close')" @show-documents="showDocuments()" />
</template>
<script setup>
import SessionDrafts from './SessionDrafts.vue'
import TemplateGallery from './TemplateGallery.vue'
import { ref, computed, onMounted, shallowRef } from 'vue'
import { useRouter } from 'vue-router'
import { listClients } from '../../lib/clients.js'
import { listDocuments } from '../../lib/documents.js'
import { documentChoices } from '../../lib/documentTemplates.js'
import ClientDocumentComposer from '../workspace/ClientDocumentComposer.vue'
const props=defineProps({client:Object, documents:Array, initial:Object, anchorId:String})
const emit=defineEmits(['close','saved','custom','practice','show-documents'])
const router=useRouter()
const picker=ref(null), writing=ref(null), clients=ref([]), clientId=ref(''), error=ref('')
const batch=ref(false),batchPanel=ref(null)
function canLeave(){
  return !batchPanel.value?.busy && (!batchPanel.value?.unsaved || window.confirm('Discard the remaining unsaved drafts?'))
}
function closePicker(){if(canLeave())emit('close')}
function toggleBatch(){if(canLeave())batch.value=!batch.value}
function openBatchDocuments(){
  if(!canLeave())return
  showDocuments(selected.value.id)
}
const compact=ref(!!props.initial)
const choice=ref(props.initial), library=ref(props.documents || [])
const choices=computed(()=>documentChoices(library.value).map(item =>
  item.key==='session_summary' ? {...item,label:'Summary for the client'} : item.key==='across_session_review' ? {...item,label:'Clinical report across sessions'} : item))
const browse=ref(false)
const common=computed(()=>['session_summary','correspondence','across_session_review']
  .map(key=>choices.value.find(item=>item.key===key)).filter(Boolean))
const purposes=[
  {label:'For a client',keys:['session_summary','information_sheet','marketing_letter','correspondence','agreement']},
  {label:'Letters and reports',keys:['gp','referral','correspondence','attendance','progress','across_session_review','other']},
  {label:'Forms and agreements',keys:['consent_form','agreement','other']},
  {label:'Reusable templates',custom:true},
  {label:'All'}
]
const purpose=shallowRef(purposes[4])
const filteredChoices=computed(()=>choices.value.filter(item=>purpose.value.custom ? item.custom || !item.clientOnly :
  !purpose.value.keys || purpose.value.keys.includes(item.key)))
const clientType=computed(()=> {
  if (['session_summary','across_session_review'].includes(choice.value?.id)) return choice.value.id
  if (choice.value?.key==='progress') return 'progress_report'
  return ['gp','referral','correspondence'].includes(choice.value?.key)?'care_letter':'other'
})
const selected=computed(()=>props.client || clients.value.find(c=>c.id===clientId.value))
onMounted(async()=>{
  picker.value.showModal()
  try {
    if (!props.client) clients.value=await listClients()
    if (!props.documents) library.value=await listDocuments({scope:'practice'})
  } catch {error.value='Could not load clients or personal templates. Close and retry.'}
})
function start(){
  if(!choice.value || selected.value?.archived || (choice.value.clientOnly && !selected.value))return
  if(!selected.value)return emit('practice',choice.value)
  writing.value=selected.value
  picker.value.close()
}
function showDocuments(id=writing.value.id){
  emit('close')
  if (router.currentRoute.value.name==='ClientWorkspace') return emit('show-documents')
  router.push({name:'ClientWorkspace',params:{clientId:id},hash:'#section-documents'})
}
</script>

