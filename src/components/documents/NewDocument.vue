<template>
  <dialog ref="picker" class="m-auto rounded-panel bg-surface text-ink p-5 w-[94vw] max-w-2xl backdrop:bg-black/40" aria-labelledby="new-document-heading" @cancel.prevent="emit('close')">
    <div class="flex justify-between items-center mb-4">
      <h2 class="text-h2" id="new-document-heading">New document</h2>
      <button class="button-secondary" @click="emit('close')">Cancel</button>
    </div>
    <div class="grid grid-cols-2 gap-2 max-h-[48dvh] overflow-y-auto">
      <button v-for="item in choices" :key="item.key" :aria-pressed="item.key===choice?.key"
        class="border rounded-control p-2 sm:p-3 text-left text-body-sm break-words"
        :class="item.key===choice?.key?'bg-state-selected border-action-link font-semibold':'border-border hover:bg-surface-subtle'"
        @click="choice=item">{{ item.label }}<span v-if="item.custom" class="text-caption"> · My template</span></button>
      <button v-if="!client" class="button-secondary" @click="emit('custom')">+ Custom template</button>
    </div>
    <p v-if="client" class="mt-4 font-semibold">{{ client.display_name || client.name }}</p>
    <label v-else-if="choice" class="block mt-4">Save to
      <select v-model="clientId" class="w-full border border-border rounded-control p-3 bg-surface">
        <option value="" :disabled="choice.clientOnly">{{ choice.clientOnly?'Choose a client':'Practice library' }}</option>
        <option v-for="person in clients" :key="person.id" :value="person.id">{{ person.display_name || person.name }}</option>
      </select>
    </label>
    <p v-if="error" role="alert">{{ error }}</p>
    <p v-if="choice && selected" class="mt-2 text-caption">Choose clinical material in the editor. Nothing is sent to the recipient.</p>
    <button class="button-primary mt-4 w-full" :disabled="!choice || (choice.clientOnly && !selected)" @click="start">Open editor</button>
  </dialog>
  <ClientDocumentComposer v-if="writing" :key="writing.id" :client="writing" :client-email="writing.email || ''"
     :initial-document-type="clientType" :starter="choice" :anchor-id="anchorId"
    @saved="emit('saved',$event)" @close="emit('close')" @show-documents="showDocuments" />
</template>
<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { listClients } from '../../lib/clients.js'
import { listDocuments } from '../../lib/documents.js'
import { documentChoices } from '../../lib/documentTemplates.js'
import ClientDocumentComposer from '../workspace/ClientDocumentComposer.vue'
const props=defineProps({client:Object, documents:Array, initial:Object, anchorId:String})
const emit=defineEmits(['close','saved','custom','practice','show-documents'])
const router=useRouter()
const picker=ref(null), writing=ref(null), clients=ref([]), clientId=ref(''), error=ref('')
const choice=ref(props.initial), library=ref(props.documents || [])
const choices=computed(()=>documentChoices(library.value))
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
function showDocuments(){
  const id=writing.value.id
  emit('close')
  if (router.currentRoute.value.name==='ClientWorkspace') return emit('show-documents')
  router.push({name:'ClientWorkspace',params:{clientId:id},hash:'#section-documents'})
}
</script>
