<template>
  <div>
    <div class="flex flex-wrap gap-2 items-center mb-3">
      <input v-model="query" type="search" aria-label="Search templates" placeholder="Search templates" class="min-w-[10rem] flex-1 border border-border rounded-control px-3 py-2 bg-surface"/>
      <button v-if="items.some(i=>i.custom)" :aria-pressed="mine" @click="mine=!mine" class="button-secondary" :class="mine?'ring-2 ring-action-link':''">My templates</button>
      <slot />
    </div>
    <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 p-1" :class="picker?'max-h-[42dvh] overflow-y-auto':''">
      <div v-for="item in filtered" :key="item.key" class="relative min-w-0">
        <button type="button" class="card" :aria-label="item.label" :aria-pressed="selected?.key===item.key" @click="emit('choose',item)">
          <span class="preview" aria-hidden="true"><span class="sheet">
            <b>{{ item.page?.header || ' ' }}</b>
            <strong v-if="item.page?.heading">{{ item.page.heading }}</strong>
            {{ excerpt(item) }}
          </span></span>
          <span class="block px-3 py-2 break-words font-semibold text-body-sm" :class="item.custom && !picker?'pr-14':''">{{ item.label }}</span>
        </button>
        <button v-if="item.custom && !picker" class="absolute bottom-1 right-2 p-1 text-action-link text-body-sm" @click="emit('edit',item)">Edit</button>
      </div>
      <p v-if="!filtered.length" class="col-span-full text-body-sm">No matching templates. Try another name.</p>
    </div>
  </div>
</template>
<script setup>
import {computed,ref} from 'vue'
const props=defineProps({items:Array,selected:Object,picker:Boolean})
const emit=defineEmits(['choose','edit'])
const query=ref(''),mine=ref(false)
const filtered=computed(()=>props.items.filter(item=>(!mine.value || item.custom) && item.label.toLowerCase().includes(query.value.trim().toLowerCase())))
function excerpt(item){
  return item.body?.trim().slice(0,420) || ({
    session_summary:'Session summary\n\nChoose reviewed sessions and a clinical perspective to prepare a summary for your client.',
    across_session_review:'Longitudinal clinical record\n\nReview selected sessions in a private therapist record.'
  })[item.key] || 'Start with a blank page'
}
</script>
<style scoped>
.card{display:block;width:100%;height:100%;background:white;text-align:left;border:1px solid #d5dfdd;border-radius:12px;overflow:hidden;color:#163740}
.card:hover,.card[aria-pressed=true]{border-color:#21776f;box-shadow:0 0 0 1px #21776f}
.card[aria-pressed=true]{background:#e2f2ef}
.preview{display:flex;justify-content:center;height:9rem;overflow:hidden;padding:14px 12px 0;background:#eaf0ef;border-bottom:1px solid #d5dfdd}
.sheet{display:block;background:white;width:95%;max-width:235px;box-shadow:0 1px 6px #14363518;padding:12px 10%;white-space:pre-line;overflow-wrap:anywhere;font:10px/1.35 Georgia,serif;color:#33494c}
.sheet b,.sheet strong{display:block;margin-bottom:7px}
.sheet b{border-bottom:1px solid #b6cecc;color:#17554f;white-space:nowrap;overflow:hidden;min-height:4px}
@media(max-width:540px){.preview{height:6rem;padding:9px 5px 0}.sheet{padding:7px;font-size:9px}}
</style>
