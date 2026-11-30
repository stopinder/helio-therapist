<template>
  <details v-if="cited.length" class="mt-3 text-body-sm">
    <summary class="cursor-pointer text-action-link">Review passages supported by client messages</summary>
    <div v-for="claim in cited" :key="claim.text" class="my-3">
      <p>{{ claim.text }}</p>
      <details v-for="id in claim.sourceIds.filter(id=>id.startsWith('message:'))" :key="id" @toggle="read($event,id)">
        <summary class="text-action-link cursor-pointer">Read original message {{ dates[id] }}</summary>
        <p class="whitespace-pre-wrap max-h-64 overflow-auto">{{ originals[id] || 'Loading…' }}</p>
      </details>
    </div>
  </details>
</template>
<script setup>
import {computed,reactive} from 'vue'
import {supabase} from '../../lib/supabase.js'
const props=defineProps({clientId:String,claims:Array,sources:Array})
const dates=computed(()=>Object.fromEntries((props.sources||[]).filter(s=>s.kind==='client_message').map(s=>[s.id,s.receivedOn])))
const cited=computed(()=>(props.claims||[]).filter(c=>c.sourceIds?.some(id=>id in dates.value)))
const originals=reactive({})
async function read(event,id){
  if(!event.target.open)return
  try{
    const {data,error}=await supabase.from('client_messages').select('body').eq('client_id',props.clientId).eq('id',id.slice(8)).single()
    if(error)throw error
    originals[id]=data.body
  }catch{originals[id]='Could not retrieve this original. Close and reopen to retry.'}
}
</script>
