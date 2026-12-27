export const MAX_SESSION_SECONDS = 90 * 60
export const MAX_SESSION_BYTES = 100 * 1024 * 1024
export const SEGMENT_SECONDS = 85
export const TARGET_RATE = 16000
// PCM16 mono; each request stays below the existing three-MB limit.
export function encodeSessionSegment(buffer, index) {
  const start = index * SEGMENT_SECONDS * buffer.sampleRate
  const end = Math.min(buffer.length, start + SEGMENT_SECONDS * buffer.sampleRate)
  if (start >= end) throw Error('No audio in this segment.')
  const count = Math.ceil((end - start) * TARGET_RATE / buffer.sampleRate)
  const bytes = new ArrayBuffer(44 + count * 2)
  const view = new DataView(bytes)
  const str = (offset, value) => [...value].forEach((c,i) => view.setUint8(offset+i,c.charCodeAt(0)))
  str(0,'RIFF'); view.setUint32(4,bytes.byteLength-8,true); str(8,'WAVE'); str(12,'fmt ')
  view.setUint32(16,16,true); view.setUint16(20,1,true);view.setUint16(22,1,true)
  view.setUint32(24,TARGET_RATE,true);view.setUint32(28,TARGET_RATE*2,true)
  view.setUint16(32,2,true);view.setUint16(34,16,true);str(36,'data');view.setUint32(40,count*2,true)
  const channels = Array.from({length:buffer.numberOfChannels},(_,c)=>buffer.getChannelData(c))
  for(let i=0;i<count;i++){
    const source = Math.min(end-1,start+i*buffer.sampleRate/TARGET_RATE)
    const a=Math.floor(source), b=Math.min(end-1,a+1), mix=source-a
    const sample=channels.reduce((sum,c)=>sum+c[a]*(1-mix)+c[b]*mix,0)/channels.length
    view.setInt16(44+i*2,Math.round(Math.max(-1,Math.min(1,sample))*32767),true)
  }
  return new Blob([bytes],{type:'audio/wav'})
}
export function audioClock(seconds) {
  const sec = Math.max(0,Math.floor(seconds))
  return String(Math.floor(sec/60)).padStart(2,'0')+':'+String(sec%60).padStart(2,'0')
}
export const readAudioDataUrl = blob => new Promise((resolve,reject)=>{
  const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('Unable to read audio segment.'));reader.readAsDataURL(blob)
})

export function segmentCount(buffer) {
  return Math.ceil(buffer.length / (buffer.sampleRate * SEGMENT_SECONDS))
}
export function hasSpeech(parts) {
  return parts.some(part=>typeof part==='string' && part.trim().length>0)
}
// Progress is committed only after an acknowledged successful response.
// Explicit resume starts at the first unacknowledged segment, never at zero.
export async function transcribeSessionSegments(buffer, {start=0,send,onPart,signal}) {
  const count=segmentCount(buffer)
  for(let index=start;index<count;index++){
    if(signal?.aborted)return
    const blob=encodeSessionSegment(buffer,index)
    const result=await send(blob,index,signal)
    if(signal?.aborted)return
    if(typeof result!=='string')throw Error('Transcription returned an invalid response. Resume when ready.')
    onPart(result.trim(),index)
  }
}
