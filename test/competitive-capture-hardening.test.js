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
