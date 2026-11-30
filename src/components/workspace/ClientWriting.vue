<template>
  <section class="rounded-panel border border-border-muted bg-surface p-4 space-y-3">
    <div class="flex flex-wrap items-center justify-between gap-2">
      <h3 class="text-h3 font-semibold">Client messages</h3>
      <button type="button" class="button-secondary" @click="start">Add client message</button>
    </div>
    <p v-if="loadError" role="alert">{{ loadError }} <button class="text-action-link" @click="load">Retry</button></p>
    <div v-if="rows.length" class="max-h-48 overflow-y-auto space-y-1">
      <button v-for="row in rows" :key="row.id" class="block text-left text-action-link" @click="read(row)">
        {{ row.received_on }} · {{ row.preview }}
      </button>
    </div>
    <form v-if="visible" class="space-y-3" @submit.prevent="save">
      <fieldset class="space-y-3" :disabled="busy">
        <label class="block">Date received <input v-model="date" required type="date" :disabled="!!original" class="border rounded-control p-2"></label>
        <label class="block">Original message
          <textarea v-model="body" required maxlength="40000" :readonly="!!original" rows="8" class="w-full border rounded-control p-3"></textarea>
        </label>
        <label class="block">Linked session
          <select v-model="sessionId" class="border rounded-control p-2">
            <option value="">No session link</option>
            <option v-for="s in sessions" :key="s.id" :value="s.id">{{ new Date(s.startedAt).toLocaleString() }}</option>
          </select>
        </label>
        <label class="block">Private therapist notes
          <textarea v-model="note" maxlength="20000" rows="3" placeholder="What stands out to you?" class="w-full border rounded-control p-3"></textarea>
        </label>
        <button class="button-primary" :disabled="!body.trim()">Save message</button>
        <button v-if="original" type="button" class="button-secondary ml-2" @click="reflect">Reflect on this message</button>
        <button type="button" class="ml-2 text-action-link" @click="visible=false">Close</button>
      </fieldset>
      <p v-if="feedback" role="status">{{ feedback }}</p>
      <ul v-if="ideas.length" class="space-y-3">
        <li v-for="idea in ideas" :key="idea.quote"><blockquote class="border-l-2 pl-3">{{ idea.quote }}</blockquote><p>{{ idea.reflection }}</p><button type="button" class="text-action-link" @click="note=[note,idea.reflection].filter(Boolean).join('\n\n')">Add to private notes</button></li>
      </ul>
    </form>
  </section>
</template>
<script setup>
import {onMounted,ref} from 'vue'
import {supabase} from '../../lib/supabase.js'
import {listClientMessages,reflectOnClientMessage} from '../../lib/clientMessages.js'
const props=defineProps({clientId:String,sessions:Array})
const rows=ref([]),original=ref(null),visible=ref(false),busy=ref(false),feedback=ref(''),loadError=ref('')
const date=ref(''),body=ref(''),note=ref(''),sessionId=ref(''),ideas=ref([])
let draftId
async function load(){
  try { rows.value=await listClientMessages(props.clientId); loadError.value='' }
  catch { loadError.value='Messages could not be loaded.' }
}
onMounted(load)
async function read(row){
  if(busy.value)return
  busy.value=true
  try {
    const {data,error}=await supabase.from('client_messages').select('id,received_on,session_id,body,private_note,revision')
      .eq('client_id',props.clientId).eq('id',row.id).single()
    if(error)throw error
    open(data); loadError.value=''
  }catch{loadError.value='Could not open this message.'}finally{busy.value=false}
}
function open(row){
  original.value=row; date.value=row.received_on; body.value=row.body; note.value=row.private_note
  sessionId.value=row.session_id || ''; visible.value=true; feedback.value=''; ideas.value=[]
}
function start(){
  if(busy.value)return
  const today=new Date()
  open({received_on:new Date(today.getTime()-today.getTimezoneOffset()*60000).toISOString().slice(0,10),body:'',private_note:''})
  original.value=null; draftId=crypto.randomUUID()
}
async function save(){
  if(busy.value)return
  busy.value=true; feedback.value=''
  try {
    const changes={private_note:note.value,session_id:sessionId.value || null}
    let query
    if(original.value){
      query=supabase.from('client_messages').update({...changes,revision:original.value.revision+1}).eq('id',original.value.id).eq('client_id',props.clientId)
        .eq('revision',original.value.revision)
      query=original.value.session_id ? query.eq('session_id',original.value.session_id) : query.is('session_id',null)
    } else {
      query=supabase.from('client_messages').insert({...changes,id:draftId,client_id:props.clientId,received_on:date.value,body:body.value})
    }
    const {data,error}=await query.select('id,received_on,session_id,body,private_note,revision').maybeSingle()
    if(error || !data)throw new Error('Could not save. Reopen the latest message before retrying.')
    original.value=data; await load(); feedback.value='Saved.'
  }catch(e){feedback.value=e.message}finally{busy.value=false}
}
async function reflect(){
  if(!original.value || busy.value)return
  busy.value=true; feedback.value='Preparing reflections…'
  try { ideas.value=await reflectOnClientMessage(props.clientId,original.value.id); feedback.value='Private reflections' }
  catch(e){feedback.value=e.message}finally{busy.value=false}
}
</script>
