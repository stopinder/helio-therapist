<template>
  <div class="mt-4 text-body-sm">
    <strong>Handwritten signature</strong>
    <p class="text-caption my-1">Draw with a mouse, pen or finger. Save your profile to reuse it. Each document requires a separate choice to insert it.</p>
    <div class="relative bg-white border border-border rounded-control max-w-[480px]">
      <svg viewBox="0 0 480 144" class="block w-full touch-none cursor-crosshair" aria-label="Draw signature" @pointerdown="start" @pointermove="move" @pointerup="finish" @lostpointercapture="finish">
        <path d="M20 115H460" stroke="#d7e3e1" />
        <polyline v-for="(line,i) in lines" :key="i" :points="line.join(' ')" stroke="#18333c" fill="none" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round"/>
      </svg>
    </div>
    <div class="flex gap-4 mt-2">
      <button type="button" class="text-action-link" :disabled="!lines.length" @click="change(lines.slice(0,-1))">Undo stroke</button>
      <button type="button" class="text-action-link" :disabled="!lines.length" @click="change([])">Clear signature</button>
    </div>
    <p v-if="limit" role="alert">Drawing limit reached. Undo a stroke or clear and try again.</p>
  </div>
</template>
<script setup>
import {ref,watch} from 'vue'
import {validInk} from '../../lib/signature.js'
const props=defineProps({modelValue:Array})
const emit=defineEmits(['update:modelValue'])
const lines=ref([]),limit=ref(false)
let pointer=null
watch(()=>props.modelValue,v=>{lines.value=validInk(v)?v.map(l=>l.slice()):[]},{immediate:true})
function change(value){
  limit.value=false
  lines.value=value
  emit('update:modelValue',value.length?value.map(l=>l.slice()):undefined)
}
function point(e){
  const r=e.currentTarget.getBoundingClientRect()
  return [[e.clientX-r.left,r.width,480],[e.clientY-r.top,r.height,144]].map(([v,size,max])=>Math.max(0,Math.min(max,Math.round(v*max/size))))
}
function start(e){
  if(pointer!==null || e.button!==0)return
  if(lines.value.length>=64){limit.value=true;return}
  pointer=e.pointerId
  e.currentTarget.setPointerCapture(pointer)
  lines.value.push([point(e)])
}
function move(e){
  if(e.pointerId!==pointer)return
  const line=lines.value.at(-1),p=point(e)
  if(lines.value.reduce((n,l)=>n+l.length,0)>=1600){limit.value=true;return}
  if(String(line.at(-1))!==String(p))line.push(p)
}
function finish(e){
  if(pointer!==e.pointerId)return
  pointer=null
  if(lines.value.at(-1)?.length<2)lines.value.pop()
  const capped=limit.value
  change(lines.value)
  limit.value=capped
}
</script>
