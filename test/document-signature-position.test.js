import test from 'node:test'
import assert from 'node:assert/strict'
import { signatureSections, setDocumentSignature } from '../src/lib/signaturePosition.js'
import { reusable } from '../src/lib/templateFields.js'

const text = value => ({type:'text', text:value, marks:[{type:'bold'}]})
const para = (...content) => ({type:'paragraph', content})
const ink = [[[0,0],[10,20]]]

test('positions the signature inside formatted text without mutating the source', () => {
  const blocks = [para(text('BeforeAfter')), {type:'pageBreak'}, para(text('Address'))]
  const [before, after] = signatureSections(blocks, 7)
  assert.deepEqual(before, [para(text('Before'))])
  assert.deepEqual(after, [para(text('After')), ...blocks.slice(1)])
  assert.equal(blocks[0].content[0].text, 'BeforeAfter')
})

test('places ink on a blank line and respects page breaks, hard breaks and UTF-16 offsets', () => {
  const blocks = [para(text('✍️'), {type:'hardBreak'}, text('X')), {type:'pageBreak'}, para(), para(text('Name'))]
  assert.deepEqual(signatureSections(blocks, 8), [blocks.slice(0,2), blocks.slice(3)])
  assert.deepEqual(signatureSections(blocks, 1), [[], blocks])
  assert.deepEqual(signatureSections(blocks, 14), [blocks, []])
  assert.deepEqual(signatureSections(blocks, undefined), [blocks, []])
})

test('retains the correct numbering after signing between list items', () => {
  const item = name => ({type:'listItem', content:[para(text(name))]})
  const list = {type:'orderedList',attrs:{start:3},content:[item('A'),item('B')]}
  const [before, after] = signatureSections([list], 4)
  assert.deepEqual(before[0].content, [item('A')])
  assert.equal(after[0].attrs.start, 4)
  assert.deepEqual(after[0].content, [item('B')])
})

test('signing persists a document snapshot, while removal and template copies exclude the position and ink', () => {
  const form = {body:'Name',page:{}}
  const content = {type:'doc',content:[para(text('Name'))]}
  const editor = {signatureSnapshot:()=>({content,position:1})}
  setDocumentSignature(form,editor,ink)
  assert.equal(form.signaturePosition,1)
  assert.deepEqual(form.richContent,content)
  assert.deepEqual(form.signature,ink)
  const template = reusable(form)
  assert.equal(template.signature,undefined)
  assert.equal(template.signaturePosition,undefined)
  setDocumentSignature(form,editor,null)
  assert.equal(form.signature,null)
  assert.equal(form.signaturePosition,null)
})
