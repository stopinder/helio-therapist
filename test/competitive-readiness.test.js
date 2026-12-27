import {test} from 'node:test'
import assert from 'node:assert/strict'
import {audioNoteMime,transcribeAudioNote} from '../src/lib/audioNoteImport.js'
import {buildAppointmentReminder} from '../src/lib/appointmentReminder.js'
test('audio import requires affirmative consent and rejects unknown formats before any upload',async()=>{
  const send=()=>assert.fail('must not send')
  await assert.rejects(transcribeAudioNote({name:'note.m4a',type:'audio/mp4',size:10},{consent:false,send}),/Confirm/)
  await assert.rejects(transcribeAudioNote({name:'note.wav',type:'audio/wav',size:10},{consent:true,send}),/Choose/)
  assert.equal(audioNoteMime({name:'note.m4a',type:'audio/x-m4a'}),'audio/mp4')
})
test('audio import sends existing transcription endpoint and returns editable text',async()=>{
  const file=new Blob(['test'],{type:'audio/webm'})
  const result=await transcribeAudioNote(file,{consent:true,readDataUrl:async()=> 'data:audio/webm;base64,dGVzdA==',send:async(url,options)=>{
    assert.equal(url,'/api/ai/transcribe')
    assert.deepEqual(JSON.parse(options.body),{audio:'data:audio/webm;base64,dGVzdA=='})
    return {ok:true,json:async()=>({success:true,text:'Review this note.'})}
  }})
  assert.equal(result,'Review this note.')
})
test('appointment reminder contains only time, no contact or meeting link and rejects past appointments',()=>{
  const text=buildAppointmentReminder('2027-01-03T10:00:00Z','Europe/London',0)
  assert.match(text,/3 January 2027/)
  assert.match(text,/10:00/)
  assert.doesNotMatch(text,/https?:|@/)
  assert.equal(buildAppointmentReminder('2020-01-01T10:00:00Z','Europe/London',Date.now()),null)
})
