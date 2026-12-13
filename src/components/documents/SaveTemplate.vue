<template>
  <template v-if="importing">
    <input ref="fileInput" type="file" hidden accept=".docx,.pdf" @change="readFile" />
    <button class="button-secondary" :disabled="busy" @click="fileInput.click()">{{ busy?'Reading…':'Import Word or PDF' }}</button>
    <p v-if="error && !copy" role="alert" class="w-full text-state-danger">{{ error }}</p>
  </template>
  <button v-else type="button" class="button-secondary" @click="open">Save as template</button>
  <span v-if="saved" role="status" class="text-caption">Saved in Templates</span>
  <dialog ref="dialog" aria-labelledby="template-heading" class="m-auto w-[94vw] max-w-3xl rounded-panel p-5 bg-surface text-ink backdrop:bg-black/40" @cancel.prevent="close">
    <div v-if="copy" class="space-y-4">
      <h2 id="template-heading" class="text-h3">Save as template</h2>
      <p>Review this separate copy. Replace personal details with fields such as [client name]. The client link, dates, recipient and source records are excluded. Check the text itself for identifying details.</p>
      <p v-if="importing" class="text-body-sm">Only editable text is imported. Check the reading order, spacing and any tables. Images and original styling are omitted. The original file stays on this device.</p>
      <TemplateFields />
      <label class="block">Template name<input v-model="name" class="block border border-border rounded-control p-2 w-full" maxlength="120" /></label>
      <PageFields v-model:page="copy.page" :profile="profile" />
      <RichDocumentEditor template-mode v-model="copy.body" v-model:rich-content="copy.richContent" />
      <PageFields v-model:page="copy.page" footer :profile="profile" />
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
import {reusable} from '../../lib/templateFields.js'
import {pageFor} from '../../lib/documentPage.js'
import TemplateFields from './TemplateFields.vue'
const props=defineProps({form:Object,client:Object,profile:Object,importing:Boolean})
const fileInput=ref()
async function readFile(event){
  const file=event.target.files[0]
  event.target.value=''
  if(!file || busy.value)return
  busy.value=true
  saved.value=false
  error.value=''
  try{
    const {importTemplate}=await import('../../lib/importTemplate.js')
    const body=await importTemplate(file)
    if(!dialog.value)return
    copy.value={body,richContent:null,page:pageFor({kind:'other',profile:props.profile})}
    name.value=''
    await nextTick()
    dialog.value.showModal()
  }catch(e){error.value=e.message}
  finally{busy.value=false}
}
const emit=defineEmits(['saved'])
const dialog=ref(),copy=ref(null),name=ref(''),confirmed=ref(false),saved=ref(false),busy=ref(false),error=ref('')
watch(copy,()=>{confirmed.value=false},{deep:true})
async function open(){
  copy.value=JSON.parse(JSON.stringify(reusable(props.form,props.client,props.profile)))
  name.value=''
  confirmed.value=saved.value=false
  error.value=''
  await nextTick()
  dialog.value.showModal()
}
function close(){
  if(busy.value)return
  error.value=''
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
