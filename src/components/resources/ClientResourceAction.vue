<template>
  <Teleport to="body">
    <dialog ref="dialog" class="m-auto w-[min(30rem,calc(100%-2rem))] rounded-panel border border-border bg-surface-elevated p-5 text-ink backdrop:bg-black/40" @cancel.prevent="close">
      <form class="space-y-4" @submit.prevent="submit">
        <h2 class="text-h3 font-semibold">{{ assignOnly ? 'Assign to client' : 'Send to client' }}</h2>
        <p>{{ resource.title }}</p>
        <label v-if="!client" class="block text-body-sm">
          Client
          <select v-model="clientId" class="control-field mt-1 w-full" :disabled="loading || busy || Boolean(assignmentId)">
            <option value="">{{ loading ? 'Loading clients…' : 'Choose a client' }}</option>
            <option v-for="item in clients" :key="item.id" :value="item.id">{{ item.name }}{{ item.email ? ' · ' + item.email : '' }}</option>
          </select>
        </label>
        <p v-else class="text-body-sm">{{ client.name }}</p>
        <p v-if="recipient && !assignOnly && !link" class="text-body-sm">{{ recipient.email ? 'A secure completion link will be emailed to ' + recipient.email + '.' : 'This client has no email address. You can copy the secure link to share with them.' }}</p>
        <p v-if="error" role="alert" class="text-state-danger text-body-sm">{{ error }}</p>
        <p v-if="message" role="status" class="text-body-sm">{{ message }}</p>
        <label v-if="link" class="block text-body-sm">
          Secure completion link
          <input :value="link" readonly class="control-field mt-1 w-full" @focus="$event.target.select()" />
        </label>
        <div class="flex flex-wrap justify-end gap-2">
          <button type="button" class="button-secondary" :disabled="busy" @click="close">{{ link || message ? 'Done' : 'Cancel' }}</button>
          <button v-if="link" type="button" class="button-secondary" :disabled="busy" @click="copyLink">Copy link</button>
          <button v-if="!message && (!link || recipient?.email)" type="submit" class="button-primary" :disabled="!recipient || busy">
            {{ busy ? 'Working…' : link ? 'Retry email' : assignOnly ? 'Assign to client' : recipient?.email ? 'Send secure email' : 'Create secure link' }}
          </button>
        </div>
      </form>
    </dialog>
  </Teleport>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { authenticatedFetch } from '../../lib/api.js'
import { listClients } from '../../lib/clients.js'
import { assignmentCompletionUrl } from '../../lib/clinicalExchange.js'

const props = defineProps({
  resource: { type: Object, required: true },
  client: { type: Object, default: null },
  assignOnly: Boolean
})
const emit = defineEmits(['close', 'changed', 'resource-ready'])
const dialog = ref(null)
const clients = ref([])
const clientId = ref(props.client?.id || '')
const recipient = computed(() => props.client || clients.value.find(item => item.id === clientId.value))
const loading = ref(!props.client)
const busy = ref(false)
const error = ref('')
const message = ref('')
const link = ref('')
const assignmentId = ref(props.resource.assignmentId || '')
const requestKeys = new Map()
const token = Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join('')

async function request(path, method, body) {
  const response = await authenticatedFetch(path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok) throw new Error(data.error || 'The resource could not be processed.')
  return data
}

async function submit() {
  if (busy.value || !recipient.value || message.value) return
  const client = recipient.value
  busy.value = true
  error.value = ''
  try {
    if (!assignmentId.value) {
      let versionId = props.resource.version?.id
      if (!versionId) {
        const { resource } = await request('/api/resources', 'POST', { template: props.resource.template, reuseTemplate: true })
        versionId = resource.version.id
        emit('resource-ready', resource)
      }
      const idempotencyKey = requestKeys.get(client.id) || crypto.randomUUID()
      requestKeys.set(client.id, idempotencyKey)
      const result = await request('/api/resource-assignments', 'POST', { clientId: client.id, resourceVersionIds: [versionId], assignOnly: true, idempotencyKey })
      assignmentId.value = result.assignments[0].id
      emit('changed')
    }
    if (props.assignOnly) {
      message.value = `Assigned to ${client.name}.`
      return
    }
    if (!link.value) {
      await request('/api/resource-assignments', 'PATCH', { clientId: client.id, assignmentId: assignmentId.value, action: 'activate', token })
      link.value = assignmentCompletionUrl(token)
      emit('changed')
    }
    if (client.email) {
      const result = await request('/api/resource-delivery', 'POST', { clientId: client.id, expectedEmail: client.email, items: [{ assignmentId: assignmentId.value, token }] })
      message.value = `Sent securely to ${result.email}.`
      emit('changed')
    } else {
      message.value = 'Secure link ready to share.'
    }
  } catch (cause) {
    error.value = cause.message
  } finally {
    busy.value = false
  }
}

async function copyLink() {
  try {
    await navigator.clipboard.writeText(link.value)
  } catch {
    error.value = 'Select the secure link and copy it manually.'
  }
}

function close() {
  if (!busy.value) emit('close')
}

onMounted(async () => {
  dialog.value.showModal()
  if (props.client) return
  try {
    clients.value = await listClients()
    if (!clients.value.length) error.value = 'Add an active client before sharing resources.'
  } catch (cause) {
    error.value = cause.message
  } finally {
    loading.value = false
  }
})
</script>
