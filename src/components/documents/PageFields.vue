<template>
  <div ref="root" class="page-fields" :class="{bottom:footer}">
    <template v-if="footer">
      <button ref="trigger" type="button" class="signature" :class="{editing,empty:!page.footer?.trim()}"
        aria-label="Edit footer" title="Edit footer" @click="edit">
        <span v-if="parts.name" class="identity">
          <strong>{{ parts.name }}</strong>
          <span v-if="parts.role">{{ parts.role }}</span>
        </span>
        <span v-if="parts.details" :class="{details:parts.name}">{{ parts.details }}</span>
        <span v-if="!page.footer?.trim()">+ Add footer</span>
      </button>
      <div v-if="editing" class="footer-tools" @keydown.esc.stop="done">
        <textarea ref="editor" aria-label="Footer" maxlength="900" rows="2" :value="page.footer" @input="update('footer',$event)" />
        <div class="flex items-center justify-between gap-2">
          <button v-if="profile && !page.linkedFooter" type="button" class="text-action-link" @click="restore">Use therapist profile</button>
          <button class="button-secondary ml-auto" type="button" @click="done">Done</button>
        </div>
      </div>
    </template>
    <label v-for="field in fields" :key="field.key" :class="field.key">
      <span class="sr-only">{{ field.label }}</span>
      <textarea :aria-label="field.label" :placeholder="field.label + ' (optional)'"
        :maxlength="field.max" :rows="1" :value="page[field.key]" @input="update(field.key,$event)" />
      <span class="printed" v-if="page[field.key]">{{ page[field.key] }}</span>
    </label>
  </div>
</template>
<script setup>
import {therapistFooter,footerParts} from '../../lib/therapistFooter.js'
import {computed, onMounted, onBeforeUnmount, ref, watch, nextTick} from 'vue'
const props=defineProps({page:{type:Object,required:true},footer:Boolean,profile:Object})
const emit=defineEmits(['update:page'])
const editing=ref(false),editor=ref(null),trigger=ref(null)
const parts=computed(()=>footerParts(props.page.footer,props.page.linkedFooter))
async function edit(){
  editing.value=true
  await nextTick()
  fit()
  editor.value?.focus()
}
async function done(){
  editing.value=false
  await nextTick()
  trigger.value?.focus({preventScroll:true})
}
const fields=computed(()=>props.footer?[]:[
  {key:'header',label:'Letterhead',max:500},
  {key:'heading',label:'Printed heading',max:160},
  {key:'details',label:'Date, recipient or reference',max:600}
])
function update(key,event){
  const value=event.target.value
  emit('update:page',{...props.page,[key]:value,...(key==='footer'?{linkedFooter:false}:{})})
}
function restore(){
  emit('update:page',{...props.page,linkedFooter:true,footer:therapistFooter(props.profile)})
}
const root=ref(null)
function fit(){
  root.value?.querySelectorAll('textarea').forEach(el=>{
    el.style.height='auto'
    el.style.height=el.scrollHeight+2+'px'
  })
}
onMounted(()=>{fit();window.addEventListener('resize',fit)})
watch(()=>props.page,()=>nextTick(fit))
onBeforeUnmount(()=>window.removeEventListener('resize',fit))
</script>
<style scoped>
.page-fields {margin-bottom:1rem}
.bottom {margin-top:auto;margin-bottom:0;padding-top:2rem;break-inside:avoid}
.bottom {container-type:inline-size}
.signature {
  display:flex;align-items:center;justify-content:space-between;gap:24px;
  width:100%;padding:16px 0 0;background:none;text-align:left;
  border-top:1px solid #b5c8c6;white-space:pre-line;overflow-wrap:anywhere;
  font:400 12px/1.6 'Noto Sans',sans-serif;color:#52666b;
}
.identity {display:grid;gap:2px;min-width:0;flex:1}
.identity strong {font-size:15px;line-height:1.35;color:#183d42;font-weight:600}
.details {text-align:right;max-width:54%}
.footer-tools {font:13px/1.6 system-ui;color:#254951}
.footer-tools textarea {padding:8px;border:1px solid #94afaa;margin:0 0 8px;border-radius:6px}
@container (max-width:440px) {
  .signature {flex-direction:column;align-items:flex-start;gap:6px}
  .details {text-align:left;max-width:100%}
}
@media screen {
  .signature.editing {display:none}
  .signature:hover,.signature:focus-visible {border-color:#38665f;background:#f5f9f8}
}
label {display:block;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.55}
.header {font-weight:600;color:#254951}
.heading {font:500 24px/1.35 Georgia,serif;margin:8px 0}

textarea {display:block;width:100%;font:inherit;color:inherit;background:transparent;resize:none;overflow:hidden;padding:4px 0;border:1px solid transparent}
textarea:placeholder-shown {font:400 13px/1.6 system-ui}
textarea:hover,textarea:focus {border-bottom-color:#94afaa}
.printed {display:none}
@media print {
  .signature.empty,.footer-tools,textarea,label:has(textarea:placeholder-shown){display:none}
  .printed{display:block}
}
</style>
