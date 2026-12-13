<template>
  <button type="button" class="button-secondary" @click="open">Save as template</button>
  <span v-if="saved" role="status" class="text-caption">Saved in Templates</span>
  <dialog ref="dialog" aria-labelledby="template-heading" class="m-auto w-[94vw] max-w-3xl rounded-panel p-5 bg-surface text-ink backdrop:bg-black/40" @cancel.prevent="close">
    <div v-if="copy" class="space-y-4">
      <h2 id="template-heading" class="text-h3">Save as template</h2>
      <p>Review this separate copy. Replace personal details with placeholders such as [name]. The client link, dates, recipient and source records are excluded. Check the text itself for identifying details.</p>
      <label class="block">Template name<input v-model="name" class="block border border-border rounded-control p-2 w-full" maxlength="120" /></label>
      <PageFields v-model:page="copy.page" />
      <RichDocumentEditor v-model="copy.body" v-model:rich-content="copy.richContent" />
      <PageFields v-model:page="copy.page" footer />
      <label class="block"><input type="checkbox" v-model="confirmed" /> I’ve checked the wording and removed client information.</label>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="flex gap-2">
        <button class="button-secondary" :disabled="busy" @click="close">Cancel</button>
        <button class="button-primary" :disabled="busy || !confirmed || !name.trim() || !copy.body.trim()" @click="save">Save template</button>
      </div>
    </div>
  </dialog>
</template>
<script setup>
import {ref,watch,nextTick} from 'vue'
import {createUnscopedDocumentDraft} from '../../lib/documents.js'
import PageFields from './PageFields.vue'
import RichDocumentEditor from './RichDocumentEditor.vue'
const props=defineProps({form:Object})
const emit=defineEmits(['saved'])
const dialog=ref(),copy=ref(null),name=ref(''),confirmed=ref(false),saved=ref(false),busy=ref(false),error=ref('')
watch(copy,()=>{confirmed.value=false},{deep:true})
async function open(){
  const {page,body,richContent}=props.form
  copy.value=JSON.parse(JSON.stringify({body,richContent,page:{...page,details:''}}))
  name.value=''
  confirmed.value=saved.value=false
  error.value=''
  await nextTick()
  dialog.value.showModal()
}
function close(){
  if(busy.value)return
  dialog.value.close()
  copy.value=null
}
async function save(){
  if(!confirmed.value || busy.value)return
  busy.value=true
  try{
    await createUnscopedDocumentDraft({scope:'practice',title:name.value.trim(),content:{...copy.value,isTemplate:true}})
    saved.value=true
    emit('saved')
  }catch{error.value='Template could not be saved. Your original document is unchanged.'}
  finally{busy.value=false}
  if(saved.value)close()
}
</script>
