import { mount, flushPromises, RouterLinkStub } from '@vue/test-utils'
import { it, expect, vi } from 'vitest'
import AppSidebar from '../components/shell/AppSidebar.vue'
import Payments from './Payments.vue'
import { payments } from '../lib/payments.js'

vi.mock('vue-router', () => ({ useRoute: () => ({ path: '/payments', query: {} }) }))
vi.mock('../lib/payments.js', () => ({ payments: vi.fn() }))
const global = { stubs: { RouterLink: RouterLinkStub } }

it.each([true, false])('shows Payments before Stripe setup, mobile=%s', mobile => {
  const sidebar = mount(AppSidebar, { global, props: { mobile, accountIdentity: {} } })
  const link = sidebar.findAllComponents(RouterLinkStub).find(l => l.props('to') === '/payments')
  expect(link.text()).toContain('Payments')
  sidebar.unmount()
})

it.each([[false, 'Professional access'], [true, 'Connection settings']])('explains setup when eligible=%s', async (eligible, message) => {
  payments.mockReset().mockResolvedValue({ connected: false, eligible })
  const page = mount(Payments, { global })
  await flushPromises()
  expect(page.get('[role="status"]').text()).toContain(message)
  expect(payments).not.toHaveBeenCalledWith('report')
  page.unmount()
})

it('loads the report for connected practices', async () => {
  payments.mockReset().mockResolvedValueOnce({ connected: true }).mockResolvedValueOnce(null)
  const page = mount(Payments, { global })
  await flushPromises()
  expect(payments).toHaveBeenCalledWith('report')
  page.unmount()
})