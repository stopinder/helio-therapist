import {mount,flushPromises} from '@vue/test-utils'
import {describe,it,expect,vi} from 'vitest'
import {defineComponent,ref} from 'vue'
import ClientWriting from './ClientWriting.vue'
import MessageSelector from './MessageSelector.vue'
import {useMessageSelection} from '../../composables/useMessageSelection.js'
import {listClientMessages,reflectOnClientMessage} from '../../lib/clientMessages.js'
import {supabase} from '../../lib/supabase.js'

vi.mock('../../lib/clientMessages.js',()=>({listClientMessages:vi.fn(),reflectOnClientMessage:vi.fn()}))
vi.mock('../../lib/supabase.js',()=>({supabase:{from:vi.fn()}}))
describe('client writing workflow',()=>{
  it('saves an unlinked original and only requests reflections when opened deliberately',async()=>{
    const row={id:'m',received_on:'2026-11-20',private_note:'Keep private',body:'First line\n  second line',session_id:null,revision:1}
    listClientMessages.mockResolvedValue([])
    const insert=vi.fn(()=>({select:()=>({maybeSingle:async()=>({data:row})})}))
    supabase.from.mockReturnValue({insert})
    reflectOnClientMessage.mockResolvedValue([{quote:'First line',reflection:'Explore the opening.'}])
    const wrapper=mount(ClientWriting,{props:{clientId:'c',sessions:[]}})
    await flushPromises()
    await wrapper.get('button').trigger('click')
    await wrapper.get('input[type=date]').setValue(row.received_on)
    await wrapper.findAll('textarea')[0].setValue(row.body)
    await wrapper.findAll('textarea')[1].setValue(row.private_note)
    await wrapper.get('form').trigger('submit')
    await flushPromises()
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({body:row.body,private_note:row.private_note,session_id:null}))
    expect(reflectOnClientMessage).not.toHaveBeenCalled()
    await wrapper.findAll('button').find(b=>b.text()==='Reflect on this message').trigger('click')
    await flushPromises()
    expect(reflectOnClientMessage).toHaveBeenCalledWith('c','m')
    expect(wrapper.get('blockquote').text()).toBe('First line')
  })
  it('preselects linked messages, supports omission and offers unlinked writing within the window',async()=>{
    const messages=[
      {id:'m1',session_id:'s',received_on:'2026-11-03',preview:'Linked message'},
      {id:'m2',session_id:null,received_on:'2026-11-06',preview:'Between sessions'},
      {id:'m3',session_id:null,received_on:'2026-12-01',preview:'Later message'}]
    listClientMessages.mockResolvedValue(messages)
    const wrapper=mount(defineComponent({components:{MessageSelector},setup(){
      const client=ref('c')
      return useMessageSelection(()=>client.value,()=>'s',()=>null,()=>({sessions:['s'],start:'2026-11-01',end:'2026-11-10'}))
    },template:'<MessageSelector v-model="ids" :rows="available" :loading="busy" :error="error" />'}))
    await flushPromises()
    const boxes=wrapper.findAll('input');expect(boxes).toHaveLength(2)
    expect(boxes[0].element.checked).toBe(true)
    await boxes[0].setValue(false);await boxes[1].setValue(true)
    expect(wrapper.vm.ids).toEqual(['m2'])
  })
})
