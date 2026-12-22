<template>
  <div class="space-y-6">
    <div v-for="(label, key) in populated" :key="key" class="space-y-2">
      <h5 class="text-caption font-bold text-ink-muted uppercase tracking-wider">{{ label }}</h5>
      <div class="clinical-reading whitespace-pre-wrap break-words p-4 rounded-control border border-border-muted bg-surface-subtle text-body-sm text-ink leading-relaxed">
        {{ data[key] }}
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
const props = defineProps({
  fields: { type: Object, required: true },
  data: { type: Object, required: true }
});
const populated = computed(() => Object.fromEntries(
  Object.entries(props.fields).filter(([key]) => String(props.data[key] ?? '').trim())
))
</script>
