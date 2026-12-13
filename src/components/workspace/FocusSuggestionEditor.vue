<template>
  <div class="space-y-stack-sm">
    <label class="block text-body-sm font-medium text-ink">
      Proposed wording
      <textarea ref="field" v-model="draft" :disabled="busy" maxlength="5000" rows="5"
        class="mt-1 w-full rounded-control border border-border bg-surface px-inline-md py-stack-sm text-body text-ink" />
    </label>
    <details v-if="draft !== original">
      <summary class="cursor-pointer text-caption text-action-link">Compare original suggestion</summary>
      <p class="mt-1 text-body-sm text-ink-secondary">{{ original }}</p>
    </details>
    <label class="block text-body-sm text-ink-secondary">
      Guidance for Helios (optional)
      <textarea v-model="guidance" :disabled="busy" maxlength="2000" rows="2"
        placeholder="Add context, correct an assumption or suggest a different emphasis."
        class="mt-1 w-full rounded-control border border-border bg-surface px-inline-md py-stack-sm text-body-sm text-ink" />
    </label>
    <div class="flex flex-wrap items-center gap-inline-md">
      <button type="button" class="button-secondary" :disabled="busy || !guidance.trim() || !draft.trim()" @click="regenerate">
        {{ busy ? 'Regenerating…' : 'Regenerate' }}
      </button>
      <button v-if="previous" type="button" class="text-action-link text-body-sm" :disabled="busy" @click="undo">Undo regeneration</button>
    </div>
    <p v-if="error" role="alert" class="text-body-sm text-state-danger">{{ error }}</p>
    <p v-else role="status" class="text-caption text-ink-muted">{{ previous ? 'Review the revised wording above. Check any additions against the original sources.' : 'Regenerate uses one AI action. Only the proposed wording will be saved.' }}</p>
    <div class="flex flex-wrap items-center gap-inline-md">
      <button type="button" class="button-primary" :disabled="busy || !draft.trim() || draft.length > 5000"
        @click="emit('accept', draft.trim(), regenerated)">Accept wording</button>
      <button type="button" class="text-body-sm text-ink-secondary" @click="emit('cancel')">Cancel</button>
    </div>
  </div>
</template>

<script setup>
import { ref, onMounted } from 'vue'
import { refineCareSuggestion } from '../../lib/clientCare.js'
const props = defineProps({clientId:String, lensId:String, body:String, original:String})
const emit = defineEmits(['accept','cancel'])
const field = ref(null)
const draft = ref(props.body)
const guidance = ref('')
const previous = ref(null)
const regenerated = ref('')
const error = ref('')
const busy = ref(false)
onMounted(() => field.value?.focus({preventScroll:true}))

async function regenerate() {
  if (busy.value || !guidance.value.trim() || !draft.value.trim()) return
  busy.value = true
  error.value = ''
  try {
    const result = await refineCareSuggestion({clientId:props.clientId, lensId:props.lensId, body:draft.value, guidance:guidance.value})
    previous.value = {body:draft.value, guidance:guidance.value, version:regenerated.value}
    draft.value = result.body
    regenerated.value = result.promptVersion
    guidance.value = ''
  } catch {
    error.value = 'Could not regenerate. Your wording and guidance are still here.'
  } finally {
    busy.value = false
  }
}
function undo() {
  draft.value = previous.value.body
  guidance.value = previous.value.guidance
  regenerated.value = previous.value.version
  previous.value = null
  error.value = ''
}
</script>
