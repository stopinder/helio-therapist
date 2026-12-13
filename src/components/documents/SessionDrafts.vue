<template>
  <div class="space-y-4">
    <fieldset v-if="!rows.length" :disabled="busy" class="space-y-3">
      <label class="block">Completed session
        <select v-model="sessionId" class="block w-full p-2 rounded-control border border-border" @change="selectSession">
          <option value="">Choose a session</option>
          <option v-for="s in sessions" :key="s.id" :value="s.id">{{new Date(s.occurredAt).toLocaleString('en-GB')}}</option>
        </select>
      </label>
      <p v-if="!busy && !sessions.length && !error">No completed session notes available for this client.</p>
      <template v-if="source">
        <label class="block">Review the notes shared by all drafts
          <textarea v-model="notes" rows="6" class="block w-full rounded-control border border-border p-3" />
        </label>
        <p v-if="notes.length>16000" role="alert">Shorten the notes to 16,000 characters.</p>
        <div class="grid gap-2 sm:grid-cols-2">
          <label v-for="item in options" :key="item.key" class="flex items-center gap-2">
            <input v-model="selection" type="checkbox" :value="item.key"/> {{item.label}}
          </label>
        </div>
        <p class="text-body-sm">Choose at least two documents. Check consent and remove unnecessary details. Each title and the reviewed notes go to the AI once per draft. Nothing is sent to clients.</p>
        <button class="button-primary" :disabled="!ready" @click="generate">Generate drafts · {{selection.length}} AI actions</button>
      </template>
    </fieldset>
    <p v-else class="text-body-sm">Check every draft for accuracy and consent. Save each one separately to the client’s documents. No signatures are added.</p>
    <article v-for="row in rows" :key="row.key" class="rounded-control border border-border p-3 space-y-2">
      <h3 class="font-semibold">{{row.label}}</h3>
      <p v-if="row.error" role="alert">{{row.error}}</p>
      <button v-if="row.failed" class="button-secondary" :disabled="busy" @click="retry(row)">Retry · 1 AI action</button>
      <template v-else-if="row.done">
        <textarea v-model="row.body" :aria-label="row.label" class="block border border-border w-full rounded-control p-2" rows="6" :disabled="busy || row.saved"/>
        <p v-if="row.saved" role="status">Saved to client documents</p>
        <button v-else class="button-secondary" :disabled="busy || !row.body.trim()" @click="save(row)">Save draft</button>
      </template>
      <p v-else role="status">{{row.running?'Generating…':'Waiting…'}}</p>
    </article>
    <p v-if="error" role="alert">{{error}}</p>
    <button v-if="rows.some(r=>r.saved)" class="button-primary" :disabled="busy" @click="emit('open')">View client documents</button>
  </div>
</template>
<script setup>
import {computed,ref,onMounted} from 'vue'
import {documentChoices} from '../../lib/documentTemplates.js'
import {pageFor} from '../../lib/documentPage.js'
import {getDocumentProfile} from '../../lib/documentProfile.js'
import {listDocumentSourceSessions,createClientDocumentDraft} from '../../lib/clientDocuments.js'
import {isSummaryReviewNotice} from '../../lib/summarySafety.js'
import {authenticatedFetch} from '../../lib/api.js'
const props=defineProps({client:{type:Object,required:true},anchorId:String})
const emit=defineEmits(['saved','open'])
const options=documentChoices().filter(i=>['gp','referral','progress','attendance','correspondence'].includes(i.key))
const sessions=ref([]),sessionId=ref(''),notes=ref(''),selection=ref([]),rows=ref([]),busy=ref(true),error=ref('')
const source=computed(()=>sessions.value.find(s=>s.id===sessionId.value))
const ready=computed(()=>source.value && notes.value.trim() && notes.value.length<=16000 && selection.value.length>=2 && !busy.value)
const unsaved=computed(()=>rows.value.some(r=>r.done && !r.saved))
defineExpose({busy,unsaved})
const selectSession=()=>{notes.value=source.value?.notes || ''}
onMounted(async()=>{
  try{
    sessions.value=(await listDocumentSourceSessions(props.client.id)).filter(s=>s.notes?.trim() && !isSummaryReviewNotice(s.notes))
    if(sessions.value.some(s=>s.id===props.anchorId)){sessionId.value=props.anchorId;selectSession()}
  }catch{error.value='Could not load session notes.'}
  finally{busy.value=false}
})
async function verify(){
  const current=(await listDocumentSourceSessions(props.client.id)).find(s=>s.id===source.value.id)
  if(!current || current.version!==source.value.version || current.notes!==source.value.notes)
    throw Error('This session changed. Reopen the session and review its notes again.')
}
async function request(row){
  row.failed=false
  row.running=true
  row.error=''
  try{
    const response=await authenticatedFetch('/api/ai/document-draft',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({clientId:props.client.id,title:row.label,notes:notes.value,instruction:''})})
    const data=await response.json()
    if(!response.ok || !data.body?.trim() || isSummaryReviewNotice(data.body)){
      row.limited=response.status===429
      row.error=row.limited?'AI usage limit reached.':'Could not generate this draft.'
      row.failed=true
      return
    }
    row.body=data.body
    row.done=true
  }catch{row.failed=true;row.error='Could not generate this draft.'}
  finally{row.running=false}
}
async function generate(){
  if(!ready.value)return
  busy.value=true
  error.value=''
  try{
    await verify()
    rows.value=options.filter(i=>selection.value.includes(i.key)).map(({key,label})=>({key,label}))
    for(const row of rows.value){
      await request(row)
      if(row.limited){
        for(const pending of rows.value.filter(r=>!r.done && !r.failed)){
          pending.failed=true
          pending.error='Not attempted because the AI limit was reached.'
        }
        break
      }
    }
  }catch(e){error.value=e.message}
  finally{busy.value=false}
}
async function retry(row){
  if(busy.value)return
  busy.value=true
  try{await verify();await request(row)}catch(e){row.error=e.message}finally{busy.value=false}
}
async function save(row){
  if(busy.value || row.saved || !row.done || !row.body.trim())return
  busy.value=true
  row.error=''
  try{
    const profile=await getDocumentProfile()
    await verify()
    const {id,version,occurredAt}=source.value
    const page=pageFor({kind:row.key,title:row.label,client:props.client.display_name,profile})
    const sourceManifest=[{kind:'session',id,version,occurredAt}]
    const saved=await createClientDocumentDraft({client:props.client,title:row.label,
      documentType:row.key==='progress'?'progress_report':row.key==='attendance'?'other':'care_letter',
      content:{body:row.body,page,draftSources:sourceManifest},sourceManifest})
    row.saved=true
    emit('saved',saved)
  }catch(e){row.error=e.message || 'Could not save this draft.'}
  finally{busy.value=false}
}
</script>
