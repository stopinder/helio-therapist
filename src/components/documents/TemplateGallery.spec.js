import {it,expect} from 'vitest'
import {mount} from '@vue/test-utils'
import {strToU8,zipSync} from 'fflate'
import TemplateGallery from './TemplateGallery.vue'
import {populate,reusable} from '../../lib/templateFields.js'
import {importTemplate} from '../../lib/importTemplate.js'
import {writeFooter} from '../../lib/therapistFooter.js'

it('reuses marked fields across clients without changing the source or copying details',()=>{
  const richContent={type:'doc',content:[{type:'paragraph',content:[
    {type:'text',text:'Dear '},{type:'text',text:'Sam',marks:[{type:'bold'}]},{type:'text',text:' Lee, welcome'}
  ]}]}
  const source={body:'Dear Sam Lee, welcome',richContent,page:{heading:'Sam Lee',details:'Personal',footer:'[registration number]'}}
  const saved=reusable(source,{display_name:'Sam Lee'})
  expect(JSON.stringify(saved)).not.toMatch(/Sam|Lee|Personal/)
  const next=populate(saved,{display_name:'Jo Li'},{footer:writeFooter({credentials:'MA',number:'004',body:'Council',extra:''})})
  expect(next.body).toBe('Dear Jo Li, welcome')
  expect(next.page).toMatchObject({heading:'Jo Li',footer:'004'})
  expect(next.richContent.content[0].content[1]).toEqual({type:'text',text:'Jo Li',marks:[{type:'bold'}]})
  expect(source.body).toContain('Sam Lee')
  expect(saved.body).toContain('[client name]')
})
it('keeps missing fields visible and respects legacy letters',()=>{
  expect(populate({body:'[name] [Name] [client email] [dates]'},{display_name:'Jo'},{fullName:'Alex'}).body).toBe('Jo Alex [client email] [dates]')
})
it('extracts DOCX paragraphs with split runs, excluding markup',async()=>{
  const bytes=zipSync({'word/document.xml':strToU8('<w:document xmlns:w="urn:word"><w:p><w:r><w:t>Dear </w:t></w:r><w:r><w:t>[client name]</w:t></w:r></w:p><w:p><w:t>A &amp; B</w:t></w:p></w:document>')})
  expect(await importTemplate({name:'letter.docx',arrayBuffer:async()=>bytes.buffer})).toBe('Dear [client name]\n\nA & B')
  await expect(importTemplate({name:'legacy.doc'})).rejects.toThrow('docx')
  await expect(importTemplate({name:'large.pdf',size:12000000})).rejects.toThrow('10 MB')
})
it('searches and filters personal templates and renders preview text safely',async()=>{
  const w=mount(TemplateGallery,{props:{items:[{key:'a',label:'Letter',body:'<script>test'},{key:'b',label:'Report',custom:true}]}})
  expect(w.find('script').exists()).toBe(false)
  await w.get('input').setValue('letter')
  expect(w.findAll('.card')).toHaveLength(1)
  await w.get('input').setValue('')
  await w.get('button').trigger('click')
  expect(w.get('.card').text()).toContain('Report')
})
