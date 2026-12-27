import {test} from 'node:test'
import assert from 'node:assert/strict'
import {encodeSessionSegment,SEGMENT_SECONDS,TARGET_RATE,audioClock} from '../src/lib/sessionAudioCapture.js'
import {buildPaymentReminder} from '../src/lib/paymentReminder.js'
import {formatActivityDuration} from '../src/lib/activityFeed.js'
test('full segment WAV is under server request limit with correct sample count',async()=>{
 const data=new Float32Array(SEGMENT_SECONDS*TARGET_RATE+16000).fill(.25)
 const buffer={length:data.length,sampleRate:TARGET_RATE,numberOfChannels:1,getChannelData:()=>data}
 const blob=encodeSessionSegment(buffer,0), view=new DataView(await blob.arrayBuffer())
 assert.equal(blob.type,'audio/wav');assert.ok(blob.size<3*1024*1024)
 assert.equal(view.getUint32(24,true),16000);assert.equal(view.getUint32(40,true),SEGMENT_SECONDS*TARGET_RATE*2)
 assert.equal(view.getInt16(44,true),8192)
 assert.equal(encodeSessionSegment(buffer,1).size,32044)
 assert.throws(()=>encodeSessionSegment(buffer,2));assert.equal(audioClock(3601),'60:01')
})
test('payment reminder needs positive outstanding balance and confirmed link',()=>{
 const row={amount:7500,currency:'gbp',status:'outstanding'}
 assert.match(buildPaymentReminder(row,true),/75/)
 assert.equal(buildPaymentReminder(row,false),null)
 assert.equal(buildPaymentReminder({...row,status:'paid'},true),null)
 assert.equal(buildPaymentReminder({...row,amount:0},true),null)
})
test('implausible session durations are not presented as verified encounter length',()=>{
 assert.equal(formatActivityDuration('2026-01-01T10:00:00Z','2026-01-01T10:50:00Z'),'50 min')
 assert.equal(formatActivityDuration('2026-01-01T10:00:00Z','2026-01-03T10:00:00Z'),'Duration unverified')
})

import {segmentCount,hasSpeech,transcribeSessionSegments} from '../src/lib/sessionAudioCapture.js'
test('50-minute fixture is split without dropped or duplicated samples; each payload fits Vercel limit',async()=>{
 const length=50*60*TARGET_RATE
 const samples=new Float32Array(length)
 // Mark first/last sample of each segment so continuity is directly checked.
 for(let i=0;i<length;i+=SEGMENT_SECONDS*TARGET_RATE){samples[i]=.5;samples[Math.min(length-1,i+SEGMENT_SECONDS*TARGET_RATE-1)]=-.5}
 const buffer={length,sampleRate:TARGET_RATE,numberOfChannels:1,getChannelData:()=>samples}
 let total=0, count=0
 await transcribeSessionSegments(buffer,{send:async(blob,index)=>{
   const view=new DataView(await blob.arrayBuffer());const frames=view.getUint32(40,true)/2
   assert.equal(view.getInt16(44,true),16384);assert.equal(view.getInt16(44+(frames-1)*2,true),-16383)
   assert.ok(Math.ceil(blob.size/3)*4+100<4.5*1024*1024)
   total+=frames;assert.equal(index,count++);return 'test'
 },onPart:()=>{}})
 assert.equal(total,length);assert.equal(count,36)
 assert.equal(segmentCount({length:90*60*TARGET_RATE,sampleRate:TARGET_RATE}),64)
})
test('rate limit and failed response preserve acknowledged segments; resume sends only remaining ones',async()=>{
 const samples=new Float32Array(SEGMENT_SECONDS*TARGET_RATE*2+10)
 const buffer={length:samples.length,sampleRate:TARGET_RATE,numberOfChannels:1,getChannelData:()=>samples}
 const parts=[], attempts=[]
 await assert.rejects(transcribeSessionSegments(buffer,{send:async(_,i)=>{attempts.push(i);if(i===1)throw Error('429');return 'first'},onPart:t=>parts.push(t)}),/429/)
 assert.deepEqual(parts,['first'])
 await transcribeSessionSegments(buffer,{start:parts.length,send:async(_,i)=>{attempts.push(i);return 'part '+i},onPart:t=>parts.push(t)})
 assert.deepEqual(attempts,[0,1,1,2]);assert.deepEqual(parts,['first','part 1','part 2'])
})
test('pause during an in-flight segment never commits a late response or sends the next request',async()=>{
 const samples=new Float32Array(SEGMENT_SECONDS*TARGET_RATE+10)
 const buffer={length:samples.length,sampleRate:TARGET_RATE,numberOfChannels:1,getChannelData:()=>samples}
 const controller=new AbortController(),parts=[],sent=[]
 await transcribeSessionSegments(buffer,{signal:controller.signal,send:async(_,i)=>{sent.push(i);controller.abort();return 'late'},onPart:t=>parts.push(t)})
 assert.deepEqual(sent,[0]);assert.deepEqual(parts,[])
 assert.equal(hasSpeech(['','  ']),false);assert.equal(hasSpeech(['','Fictional speech']),true)
})
