import {mount,flushPromises} from '@vue/test-utils'
import {it,expect,vi} from 'vitest'
import Settings from '../components/Settings.vue'
import {authenticatedFetch} from '../lib/api.js'
vi.mock('../lib/supabase.js',()=>({supabase:{auth:{getUser:async()=>({data:{user:null}})}}}))
vi.mock('../lib/api.js',()=>({authenticatedFetch:vi.fn()}))
it('starts only on request, updates the summary and keeps billing separate',async()=>{
 const requests=[]
 authenticatedFetch.mockImplementation(async(url,opts={})=>{
   if(url!=='/api/billing/status')return {ok:true,json:async()=>({})}
   requests.push(opts)
   const pass=opts.method==='POST'?{active:true,endsAt:'2026-12-27T09:00:00Z',remaining:60}:{available:true}
   return {ok:true,json:async()=>({pass,subscription:null})}
 })
 const wrapper=mount(Settings,{global:{stubs:{PracticeStripe:true}}})
 await flushPromises()
 expect(requests).toEqual([{}])
 const offer=wrapper.findAll('button').find(b=>b.text().includes('Start my 14-day trial'))
 expect(offer).toBeTruthy()
 await offer.trigger('click')
 await flushPromises()
 expect(requests[1].method).toBe('POST')
 expect(JSON.parse(requests[1].body)).toEqual({action:'start-trial'})
 expect(wrapper.text()).toContain('60 advanced trial AI actions remaining')
 expect(wrapper.text()).not.toContain('Start my 14-day trial')
 expect(wrapper.text()).not.toContain('Free plan:')
 wrapper.unmount()
})
