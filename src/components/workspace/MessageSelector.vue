<template>
  <fieldset class="my-3 text-body-sm">
    <legend class="font-semibold">Client messages</legend>
    <p v-if="loading">Loading messages…</p>
    <p v-else-if="error" role="alert">{{ error }} <button type="button" class="text-action-link" @click="$emit('retry')">Retry</button></p>
    <p v-else-if="!rows.length" class="text-ink-muted">No messages available for this selection.</p>
    <div v-else class="space-y-1 max-h-48 overflow-y-auto">
      <label v-for="row in rows" :key="row.id" class="flex gap-2 items-baseline">
        <input v-model="selected" type="checkbox" :value="row.id">
        <span>{{ row.received_on }} · {{ row.preview }}</span>
      </label>
    </div>
  </fieldset>
</template>
<script setup>
defineProps({rows:Array,loading:Boolean,error:String})
defineEmits(['retry'])
const selected=defineModel({type:Array,required:true})
</script>
