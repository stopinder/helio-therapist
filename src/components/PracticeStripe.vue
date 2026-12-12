<script setup>
import { ref, onMounted } from 'vue'
import { CreditCard } from '@lucide/vue'
import { payments, useStripeStatus } from '../lib/payments.js'
const entering = ref(false),
  keyField = ref(null)
function remember() {
  const restricted = keyField.value.value.trim()
  keyField.value.value = ''
  run('remember', { restricted })
}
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
    entering.value = false
    if (action === 'remember' || action === 'finish') message.value = 'Connection saved.'
    if (action === 'disconnect')
      message.value = !status.value.oauth
        ? 'Disconnected. You can also revoke the key in Stripe.'
        : 'Disconnected. Remove the app in Stripe to revoke access there too.'
  } catch (e) {
    message.value = e.message || 'Could not update Stripe. Please try again.'
  } finally {
    busy.value = false
  }
}
function toggleToday(event) {
  const today = event.target.checked
  event.target.checked = !today
  run('preference', { today })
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
  const outcome = new URLSearchParams(location.search).get('stripe')
  if (!outcome) return
  history.replaceState(history.state, '', location.pathname)
  if (outcome === 'finish') run('finish')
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
                : status.persistent
                  ? 'Not connected'
                  : status.ready === false
                    ? 'Setup pending'
                    : 'Read-only payments'
        }}
      </p>
      <p v-if="status.ready && status.eligible && !status.installed" class="text-ink-subtle">
        Sign in on Stripe to share payments, invoices, fees and payouts with Helios.
      </p>
      <p role="status">{{ message }}</p>
    </div>
    <button
      v-if="status.direct && status.persistent && !status.installed"
      class="text-action-link"
      @click="entering = !entering"
      :disabled="busy"
    >
      {{ entering ? 'Cancel' : status.ready ? 'Use a restricted key' : 'Connect Stripe' }}
    </button>
    <RouterLink
      v-if="status.preview && status.direct && !status.installed && !entering"
      class="text-action-link"
      to="/payments?live=1"
      >One-time view</RouterLink
    >
    <RouterLink
      v-if="status.preview && !status.connected && !entering"
      class="text-action-link"
      to="/payments?sample=1"
      >Sample payments</RouterLink
    >
    <RouterLink v-if="status.connected" class="text-action-link" to="/payments"
      >View payments</RouterLink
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
      v-else-if="status.eligible && status.ready && !entering"
      class="text-action-link"
      :disabled="busy"
      @click="run('start')"
    >
      Connect Stripe
    </button>
    <form
      v-if="entering && !status.installed"
      class="w-full space-y-3"
      autocomplete="off"
      @submit.prevent="remember"
    >
      <p>
        Use a restricted live key with read access only to Balance, Charges and
        Refunds, Invoices and Payouts. Helios encrypts and saves the key for
        your account until you disconnect.
      </p>
      <label class="block"
        >Restricted live key
        <input
          ref="keyField"
          class="ph-no-capture block w-full rounded-control border border-border-muted p-3"
          type="password"
          required
          autocomplete="off"
          data-1p-ignore
          data-lpignore="true"
          placeholder="rk_live_…"
          pattern="rk_live_[a-zA-Z0-9_]{16,256}"
          :disabled="busy"
      /></label>
      <button class="button-primary" :disabled="busy">
        {{ busy ? 'Checking access…' : 'Save connection' }}
      </button>
    </form>
    <label
      v-if="status.connected && status.persistent"
      class="w-full flex items-center gap-2"
    >
      <input
        type="checkbox"
        :checked="status.today"
        :disabled="busy"
        @change="toggleToday"
      />
      Show this month’s payments on Today
    </label>
  </div>
</template>
