<script setup>
import { ref, onMounted } from 'vue'
import { CreditCard } from '@lucide/vue'
import { payments, useStripeStatus } from '../lib/payments.js'
const status = useStripeStatus(),
  busy = ref(false),
  message = ref('')
async function run(action, params) {
  busy.value = true
  message.value = ''
  try {
    const result = await payments(action, params)
    if (result.url) return location.assign(result.url)
    window.dispatchEvent(new Event('stripe-change'))
    if (action === 'disconnect')
      message.value =
        'Disconnected. Remove the app in Stripe to revoke access there too.'
  } catch {
    message.value = 'Could not update Stripe. Please try again.'
  } finally {
    busy.value = false
  }
}
function disconnect() {
  if (
    confirm(
      'Disconnect Stripe and remove all payment links and agreed fees from Helios?',
    )
  )
    run('disconnect')
}
onMounted(() => {
  if (!location.hash.startsWith('#stripe?')) return
  const { code, state } = Object.fromEntries(
    new URLSearchParams(location.hash.slice(8)),
  )
  history.replaceState(history.state, '', location.pathname)
  if (code && state) run('finish', { code, state })
  else message.value = 'Connection cancelled.'
})
</script>
<template>
  <div
    class="flex flex-wrap items-center gap-4 p-4 border-t border-border-muted text-body-sm"
  >
    <span class="icon-surface icon-surface-accent !w-10 !h-10"
      ><CreditCard class="workspace-icon-lg"
    /></span>
    <div class="flex-1">
      <div class="font-medium text-body">Stripe</div>
      <p class="text-ink-subtle">
        {{
          status.error
            ? 'Status unavailable'
            : status.connected
              ? 'Connected · Read only'
              : status.eligible === false
                ? 'Professional plan'
                : status.ready === false
                  ? 'Setup pending'
                  : 'Read-only payments'
        }}
      </p>
      <p role="status">{{ message }}</p>
    </div>
    <RouterLink v-if="status.direct" class="text-action-link" to="/payments?live=1">View live payments</RouterLink>
    <RouterLink
      v-if="status.preview && !status.connected"
      class="text-action-link"
      to="/payments?sample=1"
      >Sample payments</RouterLink
    >
    <RouterLink v-if="status.connected" class="text-action-link" to="/payments"
      >Payments</RouterLink
    >
    <button
      v-if="status.installed"
      class="text-state-danger"
      :disabled="busy"
      @click="disconnect"
    >
      Disconnect
    </button>
    <button
      v-else-if="status.eligible && status.ready"
      class="text-action-link"
      :disabled="busy"
      @click="run('start')"
    >
      Connect Stripe
    </button>
  </div>
</template>
