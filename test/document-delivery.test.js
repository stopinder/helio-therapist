import test from 'node:test'
import assert from 'node:assert/strict'
import {Packer} from 'docx'
import {unzipSync,strFromU8} from 'fflate'
import {wordDocument} from '../src/lib/wordDocument.js'
import {validInk} from '../src/lib/signature.js'
import {buildDocumentPdf} from '../api/_lib/documentPdf.js'
import {reusable} from '../src/lib/templateFields.js'
import {displayAnswer,signedAnswers,validateStructuredAnswers} from '../src/lib/resourceForms.js'

test('Word exports editable content, page breaks and footer without filing data',async()=>{
  const richContent={type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'Example & test',marks:[{type:'bold'}]}]},{type:'pageBreak'}]}
  const files=unzipSync(await Packer.toBuffer(wordDocument({title:'PRIVATE TITLE',body:'old',richContent,page:{heading:'Heading',footer:'Credentials'}})))
  const xml=strFromU8(files['word/document.xml'])
  assert.match(xml,/Heading/)
  assert.match(xml,/Example &amp; test/)
  assert.match(xml,/<w:b\b/)
  assert.match(xml,/w:type="page"/)
  assert.doesNotMatch(xml,/PRIVATE TITLE/)
  assert.match(strFromU8(files['word/footer1.xml']),/Credentials/)
})
test('only bounded signature strokes are rendered and template copies exclude them',async()=>{
  const signature=[[[10,20],[60,30],[200,100]]]
  assert.equal(validInk(signature),true)
  for(const invalid of [[],[[[0,0],[481,0]]],Array(65).fill(signature[0]),'invalid'])assert.equal(validInk(invalid),false)
  const form={body:'Example',page:{version:1,footer:'',header:''},signature}
  assert.equal(reusable(form).signature,undefined)
  const bytes=await buildDocumentPdf({content:form})
  assert.equal(bytes.subarray(0,4).toString(),'%PDF')
})
test('client signs with a name and explicit agreement, with the time and version set by the server',()=>{
  const def={items:[{id:'sign',type:'signature',required:false}]}
  for(const sign of [undefined,'Alex',{name:' ',accepted:true},{name:'Alex',accepted:'yes'},{name:'Alex',accepted:false}]){
    assert.equal(validateStructuredAnswers(def,{sign}).valid,false)
  }
  const input={sign:{name:' Alex Example ',accepted:true,signedAt:'wrong',versionId:'wrong'}}
  assert.equal(validateStructuredAnswers(def,input).valid,true)
  const {sign}=signedAnswers(def,input,'2026-10-10T09:00:00Z','v3')
  assert.equal(sign.versionId,'v3')
  assert.equal(sign.name,'Alex Example')
  assert.equal(sign.signedAt,'2026-10-10T09:00:00Z')
  assert.match(displayAnswer(def.items[0],sign),/Alex Example/)
})
