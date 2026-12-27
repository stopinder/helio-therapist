<script setup>
import { buildPaymentReminder } from '../lib/paymentReminder.js'
import {money} from '../lib/paymentMoney.js'
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { useRoute } from 'vue-router'
import { payments } from '../lib/payments.js'
const route = useRoute()
const sample = route.query.sample === '1'
const direct = !sample && route.query.live === '1'
const available = ref(false)
const input = ref(null)
async function retrieve() {
  const restricted = input.value.value.trim()
  input.value.value = ''
  busy.value = true
  error.value = ''
  try {
    report.value = await payments('snapshot', { restricted })
  } catch (e) {
    error.value = e.message
  } finally {
    busy.value = false
  }
}
const today = new Date().toISOString().slice(0, 10)
const client = ref(route.query.client || ''),
  from = ref(client.value ? '' : today.slice(0, 8) + '01'),
  to = ref(today),
  search = ref(''), reconciliation = ref('all')
const report = ref(null),
  error = ref(''),
  busy = ref(false),
  editing = ref(null),
  choice = ref(''),
  fee = ref(null)
function example() {
  const date = Math.floor(Date.now() / 1000)
  const rows = ['paid', 'outstanding', 'paid', 'failed', 'payout pending'].map(
    (status, i) => ({
      id: 'sample' + i,
      date: date - i * 60,
      customer: i === 4 ? null : 'cus_' + i,
      name: [
        'Alex Morgan',
        'Sarah Jones',
        'Daniel Reed',
        'James Smith',
        'Bank payout',
      ][i],
      currency: 'gbp',
      amount: [7500, 7500, 6500, 8000, 13700][i],
      status,
    }),
  )
  return {
    rows,
    fees: [{ date, currency: 'gbp', amount: 300 }],
    clients: [{ id: 'sample', display_name: 'Alex Morgan' }],
    matches: [
      { customer: 'cus_0', client_id: 'sample', fee: 75, currency: 'gbp' },
    ],
  }
}
const setupMessage = ref('')
let timer
async function load() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    if (direct) {
      available.value = !!(await payments('status')).direct
      if (!available.value) throw Error('Live access requires a Professional or legacy account on the Stripe preview.')
    } else if (sample) {
      if (!(await payments('status')).preview)
        throw Error('Sample unavailable.')
      report.value = example()
    } else {
      const status = await payments('status')
      if (!status.connected) {
        report.value = null
        setupMessage.value = status.eligible === false
          ? 'Stripe payments require Professional access. Check your plan in Settings.'
          : 'Open Connection settings to check your Stripe connection and set up payments.'
        return
      }
      setupMessage.value = ''
      report.value = await payments('report')
    }
  } catch (e) {
    report.value = null
    error.value = e.message
  } finally {
    busy.value = false
  }
}
onMounted(() => {
  load()
  if (!sample && !direct)
    timer = setInterval(() => {
      if (!document.hidden && !editing.value) load()
    }, 120000)
})
onUnmounted(() => clearInterval(timer))
const day = (r) => new Date(r.date * 1000).toISOString().slice(0, 10)
const inRange = (r) =>
  (!from.value || day(r) >= from.value) && (!to.value || day(r) <= to.value)
const link = (r) => report.value.matches.find((m) => m.customer === r.customer)
const label = (r) =>
  report.value.clients.find((c) => c.id === link(r)?.client_id)?.display_name ||
  r.name ||
  r.email ||
  r.customer ||
  r.id
const scoped = computed(() =>
  report.value.rows.filter(
    (r) => !client.value || link(r)?.client_id === client.value,
  ),
)
const rows = computed(() =>
  scoped.value.filter(
    (r) =>
      inRange(r) &&
      (reconciliation.value === 'all' || (reconciliation.value === 'unlinked' ? !!r.customer && !link(r) : r.status === reconciliation.value)) &&
      [label(r), r.status, r.email, r.id]
        .join(' ')
        .toLowerCase()
        .includes(search.value.trim().toLowerCase()),
  ),
)
const paid = (r) => ['paid', 'part refunded'].includes(r.status)
const last = computed(() => scoped.value.find(paid))
const totals = computed(() => {
  const result = {}
  function group(c) {
    return (result[c] ??= {
      Received: 0,
      Outstanding: 0,
      ...(!client.value
        ? { 'Processing fees': 0, 'After fees': 0, 'Payouts pending': 0 }
        : {}),
    })
  }
  for (const r of rows.value) {
    const g = group(r.currency)
    if (paid(r)) g.Received += r.amount
    if (r.status === 'outstanding') g.Outstanding += r.amount
    if (r.status === 'payout pending' || r.status === 'payout in_transit')
      g['Payouts pending'] += r.amount
  }
  if (!client.value && !search.value.trim() && reconciliation.value === 'all') {
    for (const f of report.value.fees.filter(inRange))
      group(f.currency)['Processing fees'] += f.amount
    for (const g of Object.values(result))
      g['After fees'] = g.Received - g['Processing fees']
  } else
    for (const g of Object.values(result)) {
      delete g['Processing fees']
      delete g['After fees']
    }
  return result
})
const reminderDraft=ref(''), reminderStatus=ref('')
function prepareReminder(r){reminderDraft.value=buildPaymentReminder(r, !!link(r))||'';reminderStatus.value=''}
async function copyPaymentReminder(){try{await navigator.clipboard.writeText(reminderDraft.value);reminderStatus.value='Draft copied. Review and choose the correct recipient before sending.'}catch{reminderStatus.value='Copy unavailable. Select and copy the text manually.'}}
function edit(r) {
  const possible = report.value.clients.filter(
    (c) => r.email && c.email?.toLowerCase() === r.email.toLowerCase(),
  )
  editing.value = r
  choice.value =
    link(r)?.client_id || (possible.length === 1 ? possible[0].id : '')
  fee.value = link(r)?.fee ?? null
}
async function save(action) {
  const r = editing.value
  busy.value = true
  try {
    await payments(action, {
      customer: r.customer,
      clientId: choice.value,
      fee: fee.value === '' ? null : fee.value,
      currency: r.currency,
    })
    editing.value = null
  } catch {
    error.value = 'Unable to save this link.'
    return
  } finally {
    busy.value = false
  }
  await load()
}
function download() {
  const csv = [
    ['Date (UTC)', 'Name', 'Status', 'Amount', 'Currency'],
    ...rows.value.map((r) => [
      day(r),
      label(r),
      r.status,
      money(r.amount, r.currency),
      r.currency,
    ]),
  ]
    .map((line) =>
      line
        .map(
          (v) =>
            '"' +
            String(v)
              .replace(/^([\s]*[=+@-])/, "'$1")
              .replaceAll('"', '""') +
            '"',
        )
        .join(','),
    )
    .join('\r\n')
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8' }),
  )
  a.download = sample ? 'sample-payments.csv' : 'payments.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
</script>
<template>
  <main class="workspace-page text-ink space-y-6">
    <header class="flex flex-wrap gap-3 justify-between items-center">
      <h1 class="type-page-title">Payments</h1>
      <RouterLink class="text-action-link" to="/settings"
        >Connection settings</RouterLink
      >
    </header>
    <p v-if="setupMessage && !error" role="status" class="rounded-panel border border-border-muted p-5">{{ setupMessage }}</p>
    <p v-if="sample" class="rounded-panel bg-teal-50 p-4 text-teal-900">
      Sample data only · No Stripe account connected to this view.
    </p>
    <section v-if="direct && available" class="rounded-panel border border-border-muted bg-surface-elevated p-5 space-y-3">
      <h2 class="text-h3 font-semibold">Live Stripe payments · One-time view</h2>
      <template v-if="!report">
        <p>Use a restricted key with read access only. Helios sends it to the preview server to retrieve your Stripe account’s payments, invoices, fees and payouts. Helios does not save the key or link these results to clients.</p>
        <form autocomplete="off" class="flex flex-wrap gap-3 items-end" @submit.prevent="retrieve">
          <label>Restricted live key<input ref="input" type="password" autocomplete="off" data-1p-ignore data-lpignore="true" class="ph-no-capture" placeholder="rk_live_…" required pattern="rk_live_[a-zA-Z0-9_]{16,256}" :disabled="busy" /></label>
          <button class="button-primary" :disabled="busy">View payments</button>
        </form>
      </template>
      <button class="button-secondary" v-else @click="report=null; search=''">Clear payments</button>
    </section>
    <p v-if="error" role="alert">
      {{ error }} <button class="button-secondary" v-if="!available" @click="load">Retry</button>
    </p>
    <p v-if="busy && !report">Loading payments…</p>
    <template v-if="report">
      <div class="payment-tools flex flex-wrap gap-3 items-end">
        <label v-if="!direct"
          >Client<select v-model="client">
            <option value="">All payments</option>
            <option v-for="c in report.clients" :key="c.id" :value="c.id">
              {{ c.display_name }}
            </option>
          </select></label
        >
        <details><summary class="cursor-pointer py-3 text-action-link">{{ from || to ? (from || 'Start') + ' – ' + (to || 'Today') : 'All dates' }} · Change dates</summary>
        <div class="flex flex-wrap gap-2 items-end"><label>From<input type="date" v-model="from" :max="to" /></label
        ><label>To<input type="date" v-model="to" :min="from" /></label>
        <button class="button-secondary"
          @click="
            from = '';
            to = ''
          "
        >
          All dates
        </button></div></details>
        <label
          >Search<input
            v-model="search"
            type="search"
            placeholder="Name or status"
        /></label>
        <label>Reconciliation<select v-model="reconciliation" aria-label="Reconciliation"><option value="all">All statuses</option><option value="outstanding">Outstanding</option><option value="failed">Failed</option><option v-if="!direct" value="unlinked">Unlinked payer</option></select></label>
        <button class="action-compact text-[color:var(--action-link)] hover:underline" :disabled="!rows.length" @click="download">Export CSV</button>
        <button class="button-secondary" v-if="!sample && !direct" :disabled="busy" @click="load">Refresh</button>
      </div>
      <p role="status" class="text-caption text-ink-secondary">{{ rows.length }} matching payments. Review links manually before confirming.</p>
      <p v-if="client && last">
        Last payment · {{ day(last) }} · {{ money(last.amount, last.currency) }}
      </p>
      <div
        v-for="(group, currency) in totals"
        :key="currency"
        class="grid grid-cols-2 md:flex flex-wrap gap-4 bg-surface-elevated rounded-panel p-4"
      >
        <div
          v-for="(amount, title) in group"
          :key="title"
          class="flex-1 min-w-0 break-words"
        >
          <div class="text-ink-muted">{{ title }}</div>
          <strong class="text-xl tabular-nums">{{
            money(amount, currency)
          }}</strong>
        </div>
      </div>
      <p class="text-caption text-ink-muted">
        Dates use UTC and each item's creation date. Received reflects refunds.
        Fees use settlement currency and posting date. After fees is an estimate
        when currencies or dates differ.
      </p>
      <form
        v-if="editing"
        @submit.prevent="save('link')"
        class="rounded-panel border p-4 space-y-3"
      >
        <p>
          Link all payments for {{ editing.name || editing.customer }} ({{
            editing.email || editing.customer
          }}) to this client? Check any suggested match.
        </p>
        <label v-if="!direct"
          >Client<select required v-model="choice">
            <option value="">Choose client</option>
            <option v-for="c in report.clients" :key="c.id" :value="c.id">
              {{ c.display_name }} · {{ c.email }}
            </option>
          </select></label
        >
        <label
          >Session fee ({{ editing.currency.toUpperCase() }})<input
            type="number"
            step=".01"
            min="0"
            v-model.number="fee"
        /></label>
        <button class="button-primary" :disabled="busy">Confirm link</button>
        <button class="button-secondary"
          type="button"
          v-if="link(editing)"
          :disabled="busy"
          @click="save('unlink')"
        >
          Unlink
        </button>
        <button class="button-secondary" type="button" @click="editing = null">Cancel</button>
      </form>
      <section v-if="reminderDraft" class="rounded-panel border border-border-muted p-4 space-y-3"><h2 class="text-body font-semibold">Payment reminder draft</h2><p class="text-body-sm">Check the current balance and recipient before sending. Helios does not send this message or issue an invoice.</p><textarea v-model="reminderDraft" aria-label="Payment reminder draft" class="control-field min-h-32 ph-no-capture"></textarea><div class="flex flex-wrap gap-2"><button type="button" class="button-primary" @click="copyPaymentReminder">Copy draft</button><button type="button" class="button-secondary" @click="reminderDraft=''">Close</button></div><p role="status">{{ reminderStatus }}</p></section>
      <div
        class="overflow-x-auto rounded-panel bg-surface-elevated"
      >
        <table class="payment-list w-full text-left">
          <thead>
            <tr>
              <th>Date</th>
              <th>Client or payer</th>
              <th>Status</th>
              <th>Amount</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="r in rows"
              :key="r.id"
              class="border-t border-border-muted"
            >
              <td data-label="Date">{{ day(r) }}</td>
              <td data-label="Payer">
                {{ label(r)
                }}<small class="block" v-if="link(r)?.fee != null"
                  >Session fee
                  {{ money(link(r).fee, link(r).currency, true) }}</small
                >
              </td>
              <td data-label="Status"
                class="capitalize"
                :class="
                  paid(r)
                    ? 'text-state-success'
                    : r.status === 'failed'
                      ? 'text-state-danger'
                      : ''
                "
              >
                {{ r.status }}
              </td>
              <td data-label="Amount">{{ money(r.amount, r.currency) }}</td>
              <td>
                <button class="button-secondary" v-if="r.customer && !sample && !direct" @click="edit(r)">
                  {{ link(r) ? 'Edit link' : 'Link client' }}
                </button>
                <button v-if="!sample && !direct && buildPaymentReminder(r, !!link(r))" class="button-secondary ml-2" type="button" @click="prepareReminder(r)">Draft reminder</button>
              </td>
            </tr>
          </tbody>
        </table>
        <p class="p-5" v-if="!rows.length">
          No matching payments.
          {{ client ? 'Select All payments to link a Stripe customer.' : '' }}
        </p>
      </div>
    </template>
  </main>
</template>
<style scoped>
label {
  display: grid;
  gap: 4px;
  font-size: 14px;
}
input,
select {
  padding: 9px 12px;
  background: white;
  border: 1px solid #d6e2df;
  border-radius: var(--radius-control);
  max-width: 100%;
}
td,
th {
  padding: 12px;
  white-space: nowrap;
}
th {
  font-size: 14px;
  color: #516964;
}
label,select,input,.payment-tools details{min-width:0;max-width:100%}
@media(max-width:639px){
.payment-tools label,.payment-tools details{width:100%}
.payment-list,.payment-list tbody,.payment-list tr{display:block}
.payment-list thead{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}
.payment-list td{display:block;white-space:normal;overflow-wrap:anywhere;padding:6px 12px}
.payment-list td[data-label]::before{content:attr(data-label);float:left;width:70px;color:var(--text-muted)}
.payment-list tr{padding-block:8px}
}
</style>
