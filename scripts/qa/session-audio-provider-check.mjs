// Preview only: synthetic non-clinical speech, no application account, database or allowance writes.
if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='codex/competitive-capture-hardening')process.exit(0)
import {gunzipSync} from 'node:zlib'
import {syntheticVoice} from './fixtures/synthetic-audio.js'
import {encodeSessionSegment} from '../../src/lib/sessionAudioCapture.js'
import * as mm from 'music-metadata'
import OpenAI,{toFile} from 'openai'
const pcm=gunzipSync(Buffer.from(syntheticVoice,'base64'))
const samples=Float32Array.from({length:pcm.length},(_,i)=>pcm.readInt8(i)/128)
const audio=encodeSessionSegment({length:samples.length,sampleRate:16000,numberOfChannels:1,getChannelData:()=>samples},0)
const bytes=Buffer.from(await audio.arrayBuffer())
const metadata=await mm.parseBuffer(bytes,{mimeType:'audio/wav'})
if(!metadata.format.duration||metadata.format.duration>120||bytes.length>3*1024*1024)throw Error('Session WAV failed server duration or size verification')
if(!process.env.OPENAI_API_KEY)throw Error('Provider test requires configured preview key')
const ai=new OpenAI({apiKey:process.env.OPENAI_API_KEY,timeout:90000,maxRetries:0})
const result=await ai.audio.transcriptions.create({model:'gpt-transcribe',file:await toFile(bytes,'test.wav',{type:'audio/wav'})})
console.info('Synthetic audio provider response:',JSON.stringify(String(result.text||'').slice(0,200)))
if(!/blue\s+note\s*book/i.test(result.text||'')||!/microphone\s+test/i.test(result.text||''))throw Error('Synthetic speech was not transcribed accurately')
console.info('Session audio provider QA passed: server WAV validation and synthetic speech recognised')
