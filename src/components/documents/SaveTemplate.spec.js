import {mount,flushPromises} from '@vue/test-utils'
import {expect,vi,it} from 'vitest'
import SaveTemplate from './SaveTemplate.vue'
import {createUnscopedDocumentDraft} from '../../lib/documents.js'
vi.mock('../../lib/documents.js',()=>({createUnscopedDocumentDraft:vi.fn()}))
it('reviews an independent copy without recipient, sources or record link and retains styling',async()=>{
  HTMLDialogElement.prototype.showModal=vi.fn()
  HTMLDialogElement.prototype.close=vi.fn()
  const form={body:'[Name]',page:{version:1,details:'Private',header:'Practice',heading:'',footer:''},clientId:'private',recipient:'Private',richContent:{type:'doc',content:[]}}
  const w=mount(SaveTemplate,{props:{form},global:{stubs:{RichDocumentEditor:true}}})
  await w.get('button').trigger('click')
  await w.get('input').setValue('My template')
  const save=w.get('.button-primary')
  expect(save.attributes('disabled')).toBeDefined()
  await w.get('[type=checkbox]').setValue(true)
  await w.get('textarea').setValue('New header')
  expect(save.attributes('disabled')).toBeDefined()
  await w.get('[type=checkbox]').setValue(true)
  await save.trigger('click')
  await flushPromises()
  expect(createUnscopedDocumentDraft).toHaveBeenCalledWith({scope:'practice',title:'My template',content:{isTemplate:true,body:'[Name]',page:{version:1,details:'',header:'New header',heading:'',footer:''},richContent:form.richContent}})
  expect(form.page.header).toBe('Practice')
})
