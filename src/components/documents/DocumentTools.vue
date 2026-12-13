<template>
  <div class="flex flex-wrap gap-3 items-center text-body-sm">
    <button type="button" class="button-secondary" :disabled="disabled || busy || !form.body?.trim() || (form.page?.showLogo && profile?.logoError)" @click="download">{{busy?'Preparing Word…':'Export Word'}}</button>
    <button v-if="!form.isTemplate" type="button" class="text-action-link" :disabled="disabled" @mousedown.prevent @click="toggle" title="Place the cursor in the document before inserting your signature">{{form.signature?'Remove signature':'Insert signature'}}</button>
    <span v-if="message" role="status" class="text-caption">{{message}}</span>
  </div>
</template>
<script setup>
import {ref,computed,watch} from 'vue'
import {readFooter} from '../../lib/therapistFooter.js'
import {validInk} from '../../lib/signature.js'
const props=defineProps({form:Object,profile:Object,disabled:Boolean})
const emit=defineEmits(['signature'])
const saved=computed(()=>readFooter(props.profile?.footer).signature)
const busy=ref(false),message=ref('')
// A signature applies only to the wording and printable page that were reviewed.
watch(()=>[props.form.body,props.form.richContent,props.form.page],()=>{
  if(props.form.signature){
    emit('signature',null)
    message.value='Content changed. Insert your signature again after reviewing.'
  }
}, {deep:true, flush:'sync'})
function toggle(){
  message.value=''
  if(props.form.signature)return emit('signature',null)
  if(!validInk(saved.value)){message.value='Draw and save your signature in Documents → Practice identity first.';return}
  emit('signature',saved.value.map(line=>line.slice()))
}
async function download(){
  if(props.disabled || busy.value)return
  if(props.form.signature && !window.confirm('Your signature will be included in an editable Word file. Continue?'))return
  const snapshot=JSON.parse(JSON.stringify(props.form))
  busy.value=true
  message.value=''
  try{
    const {downloadWord}=await import('../../lib/wordDocument.js')
    if(!props.disabled)await downloadWord(snapshot,props.profile?.logo)
  }catch{message.value='Could not export Word. Your draft is unchanged.'}
  finally{busy.value=false}
}
</script>
