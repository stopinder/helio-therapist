import { authenticatedFetch } from './api.js'
import { ref, onMounted, onUnmounted } from 'vue'

export async function payments(action, params = {}) {
  const response = await authenticatedFetch('/api/practice-payments', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...params }),
  })
  const data = await response.json()
  if (!response.ok) throw Error(data.error)
  return data
}

export function useStripeStatus() {
  const status = ref({})
  async function refresh() {
    try {
      status.value = await payments('status')
    } catch {
      status.value = { error: true }
    }
  }
  onMounted(() => {
    refresh()
    window.addEventListener('stripe-change', refresh)
  })
  onUnmounted(() => window.removeEventListener('stripe-change', refresh))
  return status
}
