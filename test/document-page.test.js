import test from 'node:test'
import assert from 'node:assert/strict'
import { pageFor } from '../src/lib/documentPage.js'
import { documentChoices } from '../src/lib/documentTemplates.js'
import { buildDocumentPdf } from '../api/_lib/documentPdf.js'
test('the filing name is independent from printable content',async()=>{
  for(const kind of ['gp','attendance','referral','correspondence','other']){
    const page=pageFor({kind,title:'Internal title',client:'Hidden client',profile:{practiceName:'Sample practice'}})
    assert.equal(page.header,'Sample practice')
    assert.equal(page.heading,'')
    assert.equal(page.details,'')
    const result=await buildDocumentPdf({title:'Internal title',content:{page,body:'Dear colleague'}})
    assert.equal(result.includes(Buffer.from('Internal title')),false)
  }
})
test('reports have structure and intentionally removed headings stay removed',()=>{
  const page=pageFor({kind:'progress',title:'Report',client:'Alex'})
  assert.equal(page.heading,'Report')
  assert.equal(page.details,'Alex')
  page.heading=''
  const template=documentChoices([{scope:'practice',title:'Internal',content:{isTemplate:true,page}}]).at(-1)
  assert.equal(pageFor({saved:template.page,title:'Internal'}).heading,'')
  assert.match(documentChoices().find(c=>c.key==='attendance').body,/I confirm/)
})
