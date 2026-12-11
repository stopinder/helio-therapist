<template>
  <details v-if="resources.length || error" class="space-y-2">
    <summary class="cursor-pointer text-body-sm text-action-link">Include completed resources<span v-if="modelValue.length"> ({{ modelValue.length }})</span></summary>
    <p v-if="error" class="text-body-sm text-state-danger" role="alert">{{ error }}</p>
    <div v-else class="max-h-52 space-y-2 overflow-auto">
      <label v-for="item in resources" :key="item.id" class="flex items-center gap-2 text-body-sm">
        <input type="checkbox" :value="item.id" v-model="selection" :disabled="disabled || modelValue.length >= 10 && !modelValue.includes(item.id)" />
        {{ item.title }} · {{ new Date(item.completedAt).toLocaleDateString('en-GB') }}
      </label>
    </div>
  </details>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { listCompletedResourceEvidence } from '../../lib/clientResources.js'

const props = defineProps({
  clientId: { type: String, required: true },
  modelValue: { type: Array, required: true },
  disabled: Boolean
})
const emit = defineEmits(['update:modelValue'])
const resources = ref([])
const error = ref('')
const selection = computed({
  get: () => props.modelValue,
  set: value => emit('update:modelValue', value)
})

watch(() => props.clientId, async (id, _, invalidate) => {
  let current = true
  invalidate(() => { current = false })
  resources.value = []
  error.value = ''
  if (!id) return
  try {
    const items = await listCompletedResourceEvidence(id)
    if (current) resources.value = items
  } catch {
    if (current) error.value = 'Completed resources could not be loaded.'
  }
}, { immediate: true })
</script>
