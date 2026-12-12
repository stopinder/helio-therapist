<script setup>
import { ref, watch, onUnmounted } from 'vue'
import { payments, useStripeStatus } from '../lib/payments.js'
import { money } from '../lib/paymentMoney.js'
const status = useStripeStatus()
const amount = ref('')
let timer
watch(status, (state, _, cleanup) => {
  clearInterval(timer)
  amount.value = ''
  if (!state.connected || !state.today) return
  let active = true
  cleanup(() => {
    active = false
  })
  async function refresh() {
    if (document.hidden) return
    try {
      const { totals } = await payments('summary')
      if (active)
        amount.value =
          Object.entries(totals)
            .map(([currency, value]) => money(value, currency))
            .join(' · ') || 'No payments yet'
    } catch {
      if (active) amount.value = 'Unavailable'
    }
  }
  refresh()
  timer = setInterval(refresh, 120000)
})
onUnmounted(() => clearInterval(timer))
</script>
<template>
  <RouterLink
    v-if="status.connected && status.today"
    to="/payments"
    class="flex flex-wrap items-center gap-3 rounded-panel border border-border-muted px-4 py-3 bg-surface-elevated type-ui"
  >
    <span class="text-ink-muted">Payments received this month</span>
    <strong class="text-ink">{{ amount || 'Loading…' }}</strong>
    <span class="ml-auto text-action-link">View payments →</span>
  </RouterLink>
</template>
