<template>
  <form class="space-y-4" @submit.prevent="send">
    <h2 ref="heading" tabindex="-1" class="text-h3 font-semibold">Prepare message</h2>
    <p class="text-body-sm">To {{ client.name }}<span v-if="canEmail"> · {{ client.email }}</span></p>
    <p v-if="!canEmail" class="text-body-sm text-ink-secondary">{{ client.email ? 'This address cannot receive email. You can copy the message to share separately.' : 'No email address is saved. You can copy the message to share separately.' }}</p>
    <label class="block text-body-sm">
      Subject
      <input v-model="subject" class="control-field mt-1 w-full" :maxlength="RESOURCE_SUBJECT_LIMIT" :disabled="busy || sent" required />
    </label>
    <label class="block text-body-sm">
      Message
      <textarea v-model="message" rows="7" class="control-field mt-1 w-full" :maxlength="RESOURCE_MESSAGE_LIMIT" :disabled="busy || sent" required />
    </label>
    <details class="rounded-control border border-border p-3 text-body-sm">
      <summary class="cursor-pointer">Preview message</summary>
      <p class="mt-3 font-semibold">{{ subject }}</p>
      <p class="my-3 whitespace-pre-wrap break-words">{{ message }}</p>
      <p v-for="link in links" :key="link.url" class="my-2"><span class="button-secondary">{{ link.title }}</span></p>
      <p class="mt-3 text-ink-secondary">{{ RESOURCE_MESSAGE_FOOTER }}</p>
    </details>
    <p v-if="status" role="status" class="text-body-sm">{{ status }}</p>
    <p v-if="error" role="alert" class="text-body-sm text-state-danger">{{ error }}</p>
    <label v-if="manualCopy" class="block text-body-sm">
      Full message
      <textarea ref="copyField" :value="copyText" readonly rows="6" class="control-field mt-1 w-full" @focus="$event.target.select()" />
    </label>
    <div class="flex flex-wrap justify-end gap-2">
      <button type="button" class="button-secondary" :disabled="busy" @click="emit('close')">Done</button>
      <button type="button" class="button-secondary" :disabled="busy || !valid" @click="copy">Copy message</button>
      <button v-if="canEmail && !sent" type="submit" class="button-primary" :disabled="busy || !valid">{{ busy ? 'Sending…' : failed ? 'Retry email' : 'Send email' }}</button>
    </div>
  </form>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'
import { authenticatedFetch } from '../../lib/api.js'
import { assignmentCompletionUrl } from '../../lib/clinicalExchange.js'
import { getDocumentProfile } from '../../lib/documentProfile.js'
import { RESOURCE_MESSAGE_FOOTER, RESOURCE_MESSAGE_LIMIT, RESOURCE_MESSAGE_SUBJECT, RESOURCE_SUBJECT_LIMIT, resourceEmailAvailable, resourceLinkLabel, resourceMessageText } from '../../lib/resourceMessage.js'

const props = defineProps({
  client: { type: Object, required: true },
  items: { type: Array, required: true },
  questionnaire: Boolean
})
const emit = defineEmits(['close', 'sent', 'busy'])
const subject = ref(RESOURCE_MESSAGE_SUBJECT)
const firstName = String(props.client.name || props.client.display_name || '').trim().split(/\s+/)[0]
const invitation = props.questionnaire
  ? 'I’d like to invite you to fill in a short questionnaire before our next session. It asks how you’ve been feeling over the past two weeks. We can look at your answers together when we meet.'
  : 'I’d like to share something for you to look at before our next session. You can open it using the secure link below. We can talk about it when we meet.'
const draft = `Hi${firstName ? ' ' + firstName : ''},\n\n${invitation}\n\nBest,\nYour therapist`
const message = ref(draft)
const links = computed(() => props.items.map((item, index) => ({
  title: resourceLinkLabel(props.items.length, index),
  url: assignmentCompletionUrl(item.token)
})))
const canEmail = computed(() => resourceEmailAvailable(props.client.email))
const valid = computed(() => Boolean(subject.value.trim() && message.value.trim()))
const copyText = computed(() => `Subject: ${subject.value.trim()}\n\n${resourceMessageText(message.value, links.value)}`)
const busy = ref(false), sent = ref(false), failed = ref(false), status = ref(''), error = ref('')
const heading = ref(null)
const manualCopy = ref(false), copyField = ref(null)

onMounted(async () => {
  heading.value?.focus()
  const profile = await getDocumentProfile().catch(() => null)
  if (profile?.fullName && message.value === draft && !busy.value && !sent.value) {
    message.value = draft.replace(/Your therapist$/, () => profile.fullName)
  }
})

async function copy() {
  try {
    await navigator.clipboard.writeText(copyText.value)
    status.value = 'Message copied.'
  } catch {
    manualCopy.value = true
    await nextTick()
    copyField.value?.focus()
  }
}

async function send() {
  if (!canEmail.value || !valid.value || busy.value || sent.value) return
  busy.value = true
  emit('busy', true)
  error.value = ''
  try {
    const response = await authenticatedFetch('/api/resource-delivery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ clientId: props.client.id, expectedEmail: props.client.email, items: props.items, subject: subject.value, message: message.value })
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) throw new Error(data.error || 'The email could not be sent.')
    sent.value = true
    status.value = `Sent securely to ${data.email}.`
    emit('sent')
  } catch (cause) {
    failed.value = true
    error.value = cause.message
  } finally {
    busy.value = false
    emit('busy', false)
  }
}
</script>
