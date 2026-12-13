<template>
  <div ref="root" class="page-fields" :class="{bottom:footer}">
    <label v-for="field in fields" :key="field.key" :class="field.key">
      <span class="sr-only">{{ field.label }}</span>
      <textarea :aria-label="field.label" :placeholder="field.label + ' (optional)'"
        :maxlength="field.max" :rows="1" :value="page[field.key]" @input="update(field.key,$event)" />
      <span class="printed" v-if="page[field.key]">{{ page[field.key] }}</span>
    </label>
  </div>
</template>
<script setup>
import {computed, onMounted, onBeforeUnmount, ref, watch, nextTick} from 'vue'
const props=defineProps({page:{type:Object,required:true},footer:Boolean})
const emit=defineEmits(['update:page'])
const fields=computed(()=>props.footer?[{key:'footer',label:'Footer',max:100}]:[
  {key:'header',label:'Letterhead',max:500},
  {key:'heading',label:'Printed heading',max:160},
  {key:'details',label:'Date, recipient or reference',max:600}
])
function update(key,event){
  const value=event.target.value
  emit('update:page',{...props.page,[key]:key==='footer'?value.replace(/[\r\n]/g,' '):value})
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
.bottom {margin-top:auto;margin-bottom:0;padding-top:1rem}
label {display:block;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.55}
.header {font-weight:600;color:#254951}
.heading {font:500 24px/1.35 Georgia,serif;margin:8px 0}
.footer {font-size:12px;color:#50666b}
textarea {display:block;width:100%;font:inherit;color:inherit;background:transparent;resize:none;overflow:hidden;padding:4px 0;border:1px solid transparent}
textarea:placeholder-shown {font:400 13px/1.6 system-ui}
textarea:hover,textarea:focus {border-bottom-color:#94afaa}
.printed {display:none}
@media print {
  textarea,label:has(textarea:placeholder-shown){display:none}
  .printed{display:block}
}
</style>
