import { describe, it, expect, vi } from 'vitest'
import { mount, flushPromises } from '@vue/test-utils'
import { defineComponent, nextTick } from 'vue'
import { createRouter, createMemoryHistory, RouterView } from 'vue-router'
import AppSidebar from '../components/shell/AppSidebar.vue'
import Calendar from './Calendar.vue'
import { authenticatedFetch } from '../lib/api.js'
vi.mock('../lib/sessions.js',()=>({listSessions:vi.fn(async()=>[])}))
vi.mock('../lib/appointments.js',()=>({listScheduledAppointments:vi.fn(async()=>[])}))
vi.mock('../lib/clients.js',()=>({listClients:vi.fn(async()=>[])}))
vi.mock('../lib/api.js',()=>({authenticatedFetch:vi.fn()}))
describe('Calendar navigation from the actual sidebar',()=>{
 it('opens the Calendar, even with a malformed Google event end time',async()=>{
   const today=new Date()
   today.setHours(12,0,0,0)
   authenticatedFetch.mockImplementation(async url=>({ok:true,json:async()=>url.includes('/status')?{connected:true}:{events:[
      {id:'valid-start',summary:'Sample appointment',start:today.toISOString(),end:'invalid'},
      {id:'invalid-start',summary:'Ignore invalid start',start:'invalid'}
    ]}}))
   const router=createRouter({history:createMemoryHistory(),routes:[
     {path:'/overview',component:{template:'<div>Today</div>'}},
     {path:'/calendar',name:'Calendar',component:Calendar}
   ]})
   await router.push('/overview')
   const root=defineComponent({components:{AppSidebar,RouterView},template:'<AppSidebar :account-identity="{}" /><RouterView />'})
   const wrapper=mount(root,{global:{plugins:[router]},attachTo:document.body})
   try {
     await wrapper.get('a[href="/calendar"]').trigger('click')
     await flushPromises()
     expect(router.currentRoute.value.path).toBe('/calendar')
     expect(wrapper.get('[data-testid="calendar-layout"]').exists()).toBe(true)
     await wrapper.findAll('button').find(b=>b.text().trim()==='day').trigger('click')
     await flushPromises()
     await nextTick()
     expect(wrapper.get('[data-testid="calendar-canvas"]').text()).toContain('Sample appointment')
     expect(wrapper.text()).not.toContain('Ignore invalid start')
     expect(wrapper.get('[data-testid="calendar-canvas"]').text()).toContain('End time unavailable')
   } finally { wrapper.unmount() }
 })
})
