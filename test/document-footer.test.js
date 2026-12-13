import test from 'node:test'
import assert from 'node:assert/strict'
import {readFooter,writeFooter,therapistFooter} from '../src/lib/therapistFooter.js'
import {pageFor} from '../src/lib/documentPage.js'
import {buildDocumentPdf} from '../api/_lib/documentPdf.js'
const fields={credentials:'MA',body:'Example Council',number:'00412',extra:'Contact the practice'}
const profile={fullName:'Sample Therapist',professionalTitle:'Psychotherapist',address:'Sample Road',footer:writeFooter(fields)}
test('profile footers preserve free text and leading zeros',()=>{
  assert.equal(therapistFooter({footer:'Previous footer'}),'Previous footer')
  assert.deepEqual(readFooter(profile.footer),fields)
  assert.equal(therapistFooter(profile),'Sample Therapist · MA · Psychotherapist\nExample Council · Registration no. 00412\nSample Road\nContact the practice')
})
test('linked drafts follow profile edits and manual overrides stay local',()=>{
  const saved=pageFor({profile})
  assert.match(pageFor({saved,profile:{...profile,fullName:'New name'}}).footer,/New name/)
  assert.equal(pageFor({saved:{...saved,linkedFooter:false,footer:''},profile}).footer,'')
  assert.equal(pageFor({saved:{version:1,footer:'Existing'},profile}).footer,'Existing')
})
test('multi-line credentials on two pages do not create an extra page',async()=>{
  const page=pageFor({profile})
  const para={type:'paragraph',content:[{type:'text',text:'Fictional example'}]}
  const pdf=await buildDocumentPdf({content:{page,richContent:{type:'doc',content:[para,{type:'pageBreak'},para]}}})
  assert.equal(pdf.toString('latin1').match(/\/Type\s*\/Page\b/g).length,2)
})
