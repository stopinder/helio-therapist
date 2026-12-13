import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {Packer} from 'docx'
import {unzipSync,strFromU8} from 'fflate'
import {practiceLogo} from '../api/_lib/practiceLogo.js'
import {pageFor} from '../src/lib/documentPage.js'
import {logoDimensions} from '../src/lib/letterhead.js'
import {wordDocument} from '../src/lib/wordDocument.js'
import {buildDocumentPdf} from '../api/_lib/documentPdf.js'
import {reusable} from '../src/lib/templateFields.js'

function db(path,data){
  return {
    from:()=>({select:()=>({eq:()=>({single:async()=>({data:{practice_logo_path:path}})})})}),
    storage:{from:bucket=>({download:async key=>{
      assert.equal(bucket,'practice-branding')
      assert.equal(key,'user/logo')
      return {data:new Blob([data])}
    }})}
  }
}
async function example(format){
  const bytes=await sharp({create:{width:800,height:200,channels:3,background:'#154745'}}).toFormat(format).toBuffer()
  return practiceLogo(db('user/logo',bytes),'user')
}
test('uses only the current user’s logo and handles an empty profile',async()=>{
  await assert.rejects(practiceLogo(db('other/logo'),'user'),{status:422})
  assert.equal(await practiceLogo(db(null),'user'),null)
  await assert.rejects(practiceLogo(db('user/logo','corrupt'),'user'),{status:422})
})
test('PNG, JPEG and WebP retain their proportions at every size',async()=>{
  for(const format of ['jpeg','webp','png']){
    const logo=await example(format)
    assert.equal((await sharp(Buffer.from(logo.png,'base64')).metadata()).format,'png')
    assert.deepEqual(logoDimensions(logo,'small'),{width:80,height:20})
    assert.deepEqual(logoDimensions(logo,'large'),{width:152,height:38})
    assert.deepEqual(logoDimensions({width:200,height:200},'medium'),{width:56,height:56})
  }
})
test('templates retain visibility and size without copying logo data',async()=>{
  const profile={logo:await example('png')}
  const page=pageFor({profile})
  assert.equal(page.showLogo,true)
  const saved=reusable({page:{...page,showLogo:false,logoSize:'small'},body:'Sample'}).page
  assert.ok(!JSON.stringify(saved).includes(profile.logo.png))
  const next=pageFor({profile,saved})
  assert.equal(next.showLogo,false)
  assert.equal(next.logoSize,'small')
})
test('Word and PDF include one logo for a multi-page document and none when hidden',async()=>{
  const logo=await example('webp')
  for(const showLogo of [true,false]){
    const content={page:{version:1,header:'Sample practice',showLogo},body:'Sample',richContent:{type:'doc',content:[
      {type:'paragraph',content:[{type:'text',text:'First'}]},{type:'pageBreak'},{type:'paragraph',content:[{type:'text',text:'Second'}]}
    ]}}
    const doc=unzipSync(await Packer.toBuffer(wordDocument(content,logo)))
    const xml=strFromU8(doc['word/document.xml'])
    assert.equal(xml.match(/<w:drawing>/g)?.length||0,Number(showLogo))
    assert.ok(xml.includes('Sample practice'))
    const pdf=(await buildDocumentPdf({content},logo)).toString('latin1')
    assert.equal((pdf.match(/\/Subtype \/Image\b/g)||[]).length,Number(showLogo))
  }
})
