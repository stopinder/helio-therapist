import {mount,flushPromises} from '@vue/test-utils'
import {it,expect,vi} from 'vitest'
import Payments from './Payments.vue'
import handler,{paymentRows} from '../../api/practice-payments.js'
import {requireAuthenticatedUser} from '../../api/_lib/supabase.js'
vi.mock('../../api/_lib/supabase.js',()=>({requireAuthenticatedUser:vi.fn()}))
vi.mock('vue-router',()=>({useRoute:()=>({query:{sample:'1'}})}))
vi.mock('../lib/payments.js',()=>({payments:async()=>({preview:true})}))
it('keeps failed attempts separate and deducts partial refunds',()=>{
 const rows=paymentRows([{status:'succeeded',captured:true,amount_captured:5000,amount_refunded:800},{status:'failed',amount:200}], [{amount_remaining:800}],[])
 expect(rows.map(r=>[r.status,r.amount])).toEqual([['part refunded',4200],['failed',200],['outstanding',800]])
})
it('blocks free accounts before accessing payment data',async()=>{
 const db={from:vi.fn(()=>db),select:()=>db,eq:()=>db,maybeSingle:async()=>({data:null})}
 requireAuthenticatedUser.mockResolvedValue({supabase:db,user:{id:'u',created_at:'2026-12-01'}})
 const res={setHeader:vi.fn(),status:vi.fn(()=>res),json:vi.fn()}
 await handler({method:'POST',body:{action:'report'}},res)
 expect(res.status).toHaveBeenCalledWith(403)
 expect(db.from).toHaveBeenCalledTimes(1)
})
it('shows sample totals and filters by payer',async()=>{
 const w=mount(Payments,{global:{stubs:{RouterLink:true}}})
 await flushPromises()
 expect(w.text()).toContain('£140.00')
 expect(w.text()).toContain('£137.00')
 await w.find('input[type=search]').setValue('Daniel')
 expect(w.text()).toContain('£65.00')
 expect(w.text()).not.toContain('£140.00')
 w.unmount()
})
it('limits one-time reads to the dedicated preview and never touches client or credential tables',async()=>{
 const db={from:vi.fn(()=>db),select:()=>db,eq:()=>db,maybeSingle:async()=>({data:{status:'active'}})}
 requireAuthenticatedUser.mockResolvedValue({supabase:db,user:{id:'u',created_at:'2026-12-01'}})
 const res={setHeader:vi.fn(),status:vi.fn(()=>res),json:vi.fn()}
 const call=restricted=>handler({method:'POST',body:{action:'snapshot',restricted}},res)
 const fake='rk_live_'+'x'.repeat(30)
 const stripe=vi.fn(async()=>({ok:true,json:async()=>({data:[]})}))
 vi.stubGlobal('fetch',stripe)
 try {
 vi.stubEnv('VERCEL_GIT_COMMIT_REF','feature/stripe-payments-preview')
 vi.stubEnv('VERCEL_ENV','production')
 await call(fake)
 expect(res.status).toHaveBeenLastCalledWith(403)
 vi.stubEnv('VERCEL_ENV','preview')
 await call(fake.replace('rk_','sk_'))
 expect(res.status).toHaveBeenLastCalledWith(400)
 expect(stripe).not.toHaveBeenCalled()
 await call(fake)
 expect(res.status).toHaveBeenLastCalledWith(200)
 expect(stripe).toHaveBeenCalledTimes(4)
 expect(db.from.mock.calls.every(([name])=>name==='therapist_subscriptions')).toBe(true)
 expect(JSON.stringify(res.json.mock.calls)).not.toContain(fake)
 }finally{vi.unstubAllEnvs();vi.unstubAllGlobals()}
})
