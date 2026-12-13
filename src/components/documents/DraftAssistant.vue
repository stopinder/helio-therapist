<template>
  <dialog ref="panel" class="m-auto w-[94vw] max-w-2xl rounded-panel p-5 text-ink bg-surface backdrop:bg-black/40" aria-labelledby="draft-title" @cancel.prevent="emit('close')">
    <div class="flex justify-between items-center gap-2">
      <h2 class="text-h3" id="draft-title">Draft with Helios · {{ client.display_name }}</h2>
      <button class="button-secondary" @click="emit('close')">Cancel</button>
    </div>
    <div v-if="result" class="mt-4 space-y-4">
      <p>Check accuracy, consent and relevance before using this draft. Accepting replaces the editor text and formatting.</p>
      <p class="whitespace-pre-wrap break-words border border-border rounded-control p-3">{{ result }}</p>
      <button class="button-secondary" @click="result=''">Revise instructions</button>
      <button class="button-primary ml-2" @click="emit('accept',{body:result,sources:used})">Replace editor text</button>
    </div>
    <fieldset v-else :disabled="busy" class="mt-4 space-y-3">
      <p class="text-body-sm">Choose completed notes or a final longitudinal record. Review and remove irrelevant details before generating.</p>
      <p v-if="anchorId && !sessions.some(s=>s.id===anchorId)" class="text-caption">The current session has no completed note available. You can enter selected notes below.</p>
      <select class="w-full p-2 border border-border rounded-control" aria-label="Clinical source" v-model="key">
        <option value="">Select a source</option>
        <option v-for="s in sessions" :key="s.id" :value="s.id">{{ s.id===anchorId?'Current session · ':'' }}{{ date(s.occurredAt) }} · Session note</option>
        <option v-for="d in records" :key="d.id" :value="d.id">{{ d.title }} · {{ date(d.updatedAt) }}</option>
      </select>
      <button class="button-secondary" :disabled="!key" @click="add">Add to notes for review</button>
      <label class="block">Notes for this draft
        <textarea v-model="notes" rows="7" maxlength="16000" class="block w-full p-2 border border-border rounded-control" placeholder="Add selected facts here. Leave out identifying details where possible." />
      </label>
      <label class="block">Additional instructions
        <textarea v-model="instruction" rows="2" maxlength="1500" class="block w-full p-2 border border-border rounded-control" placeholder="For example, keep this to two paragraphs." />
      </label>
      <p class="text-caption">Only the title “{{ title }}”, notes above and instructions go to the AI. Check you have permission to use them. One AI action.</p>
      <button class="button-primary" :disabled="!notes.trim() || !title.trim()" @click="generate">{{ busy?'Preparing…':'Generate draft' }}</button>
    </fieldset>
    <p v-if="error" role="alert" class="text-state-danger">{{ error }}</p>
  </dialog>
</template>
<script setup>
import {ref,onMounted} from 'vue'
import {authenticatedFetch} from '../../lib/api.js'
import {listClientDocuments,checkSummarySourceSafety,summaryDocumentKind} from '../../lib/clientDocuments.js'
import {isUnusableSummary,isSummaryReviewNotice} from '../../lib/summarySafety.js'
const props=defineProps({client:Object,title:String,sessions:Array,anchorId:String})
const emit=defineEmits(['close','accept'])
const panel=ref(),records=ref([]),key=ref(''),used=ref([]),notes=ref(''),instruction=ref(''),busy=ref(false),error=ref(''),result=ref('')
const date=value=>new Date(value).toLocaleDateString('en-GB')
onMounted(async()=>{
  panel.value.showModal()
  try {
    records.value=(await listClientDocuments(props.client.id)).filter(d=>d.clientId===props.client.id && d.status==='completed' && summaryDocumentKind(d)==='across' && !isUnusableSummary(d.content))
  } catch {error.value='Longitudinal records unavailable. You can still add notes.'}
})
async function verify(id){
  if(!(await checkSummarySourceSafety(id))?.safe)throw new Error('Review this record’s sources before using it.')
}
async function add(){
  busy.value=true
  error.value=''
  try{
    const s=props.sessions.find(item=>item.id===key.value)
    const d=records.value.find(item=>item.id===key.value)
    if(d)await verify(d.id)
    const text=s?.notes || d?.content?.body
    if(!text?.trim() || isSummaryReviewNotice(text))throw new Error('No usable text in this source.')
    const combined=[notes.value,text].filter(Boolean).join('\n\n')
    if(combined.length>16000)throw new Error('Too much text. Enter a shorter excerpt instead.')
    notes.value=combined
    used.value.push(s?{kind:'session',id:s.id,version:s.version,occurredAt:s.occurredAt}:{kind:'document',id:d.id,version:d.version})
    key.value=''
  }catch(e){error.value=e.message}finally{busy.value=false}
}
async function generate(){
  busy.value=true
  error.value=''
  try{
    for(const source of used.value)if(source.kind==='document')await verify(source.id)
    const response=await authenticatedFetch('/api/ai/document-draft',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({clientId:props.client.id,title:props.title,notes:notes.value,instruction:instruction.value})})
    const data=await response.json()
    if(!response.ok || !data.body)throw new Error(data.error || 'Draft unavailable.')
    result.value=data.body
  }catch(e){error.value=e.message}finally{busy.value=false}
}
</script>
