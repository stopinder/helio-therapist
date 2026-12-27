<script setup>
import { ref, shallowRef, computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { authenticatedFetch } from '../lib/api.js'
import { MAX_SESSION_SECONDS, MAX_SESSION_BYTES, SEGMENT_SECONDS, encodeSessionSegment, audioClock, readAudioDataUrl } from '../lib/sessionAudioCapture.js'

const emit=defineEmits(['close','use-transcript'])
const consent=ref(false), recording=ref(false), busy=ref(false), starting=ref(false)
const source=shallowRef(null), decoded=shallowRef(null), parts=ref([]), elapsed=ref(0), error=ref(''), reviewed=ref(false)
let recorder,stream,timer,chunks=[],size=0,startedAt=0,disposed=false
const playbackUrl=ref('')
watch(source, (value)=>{if(playbackUrl.value)URL.revokeObjectURL(playbackUrl.value);playbackUrl.value=value?URL.createObjectURL(value):''})
const isUploadedFile=computed(()=>source.value instanceof File)
const dirty=computed(()=>starting.value||recording.value||busy.value||!!source.value)
const total=computed(()=>decoded.value?Math.ceil(decoded.value.duration/SEGMENT_SECONDS):0)
const complete=computed(()=>total.value>0&&parts.value.length===total.value)
const draft=computed(()=>parts.value.map((p,i)=>'['+audioClock(i*SEGMENT_SECONDS)+'] '+(p||'[No speech transcribed; check audio]')).join('\n\n'))
const stopTracks=()=>{stream?.getTracks().forEach(t=>t.stop());stream=null}
function stop(){if(recorder&&recorder.state!=='inactive')recorder.stop()}
async function start(){
  if(!consent.value||dirty.value)return
  error.value='';starting.value=true
  try{
    if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw Error('Microphone capture is unavailable here. Choose a consented audio file instead.')
    stream=await navigator.mediaDevices.getUserMedia({audio:true})
    if(disposed){stopTracks();return}
    if(!consent.value){stopTracks();return}
    chunks=[];size=0;elapsed.value=0
    recorder=new MediaRecorder(stream,{audioBitsPerSecond:64000})
    recorder.ondataavailable=e=>{if(!disposed&&e.data.size){chunks.push(e.data);size+=e.data.size;if(size>=MAX_SESSION_BYTES)stop()}}
    recorder.onstop=()=>{clearInterval(timer);stopTracks();recording.value=false;if(!disposed){source.value=size?new Blob(chunks,{type:recorder.mimeType}):null;if(size>MAX_SESSION_BYTES)error.value='Recording exceeded the file limit. Save it locally and select a shorter file.'}chunks=[]}
    recorder.onerror=()=>{error.value='Recording interrupted. Check the captured audio before using it.';stop()}
    stream.getAudioTracks().forEach(t=>t.addEventListener('ended',()=>{error.value='Microphone disconnected. Check the captured audio.';stop()},{once:true}))
    recorder.start(1000);recording.value=true;startedAt=Date.now()
    timer=setInterval(()=>{elapsed.value=Math.floor((Date.now()-startedAt)/1000);if(elapsed.value>=MAX_SESSION_SECONDS)stop()},500)
  }catch(e){stopTracks();error.value='Microphone could not be started. Check browser permission or choose an audio file.'}
  finally{starting.value=false}
}
function selectFile(e){
  const file=e.target.files?.[0];e.target.value=''
  if(!file||!consent.value||dirty.value)return
  if(!file.size||file.size>MAX_SESSION_BYTES){error.value='Choose a non-empty audio file up to 100 MB.';return}
  error.value='';source.value=file
}
async function transcribe(){
  if(!consent.value||!source.value||busy.value||recording.value)return
  busy.value=true;error.value='';reviewed.value=false
  try{
    if(!decoded.value){
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!Context)throw Error('This browser cannot decode audio.')
      if(source.value.size>MAX_SESSION_BYTES)throw Error('Choose a smaller audio file.')
      const context=new Context({sampleRate:16000})
      try{const buffer=await context.decodeAudioData(await source.value.arrayBuffer());if(!buffer.duration||buffer.duration>MAX_SESSION_SECONDS)throw Error('Choose audio no longer than 90 minutes.');if(disposed)return;decoded.value=buffer}
      finally{await context.close().catch(()=>{})}
    }
    while(!disposed&&consent.value&&parts.value.length<total.value){
      const blob=encodeSessionSegment(decoded.value,parts.value.length)
      const audio=await readAudioDataUrl(blob)
      if(disposed||!consent.value)return
      const response=await authenticatedFetch('/api/ai/transcribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({audio})})
      const payload=await response.json().catch(()=>({}))
      if(!response.ok||!payload.success)throw Error(payload.error?.message||'Transcription stopped. You can resume from the last completed segment.')
      if(disposed)return
      parts.value.push(String(payload.text||'').trim())
    }
  }catch(e){error.value=e.message||'Audio could not be processed.'}
  finally{busy.value=false}
}
function saveAudio(){
  if(!source.value)return
  const type=source.value.type
  const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':type.includes('wav')?'wav':type.includes('mpeg')?'mp3':'webm'
  const url=URL.createObjectURL(source.value),a=document.createElement('a');a.href=url;a.download='session-audio.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function confirmDiscard(){return !dirty.value||window.confirm('Discard audio and transcript progress from this tab?')}
function close(){if(!busy.value&&!starting.value&&confirmDiscard())emit('close')}
function useDraft(){if(complete.value&&reviewed.value&&!busy.value){const text=draft.value;source.value=null;decoded.value=null;emit('use-transcript',text)}}
function beforeUnload(e){if(dirty.value){e.preventDefault();e.returnValue=''}}
onMounted(()=>window.addEventListener('beforeunload',beforeUnload))
onBeforeRouteLeave(()=>confirmDiscard())
onBeforeUnmount(()=>{disposed=true;clearInterval(timer);stop();stopTracks();window.removeEventListener('beforeunload',beforeUnload);chunks=[];source.value=null;decoded.value=null;if(playbackUrl.value)URL.revokeObjectURL(playbackUrl.value)})
</script>
<template>
  <section class="mt-stack-md rounded-panel border border-border-muted bg-surface p-stack-lg space-y-4 ph-no-capture" aria-label="Session audio capture">
    <div class="flex flex-wrap justify-between gap-2"><h2 class="text-body font-semibold">Session audio · preview</h2><button class="button-secondary" type="button" :disabled="busy || starting" @click="close">Close</button></div>
    <p class="text-body-sm text-ink-secondary">Record an in-person encounter through your microphone, or choose existing audio. This does not capture another application's remote audio. Keep this tab open and your device awake. Audio stays in this tab until you explicitly send it for transcription; it can be lost when the tab closes.</p>
    <label class="flex items-start gap-3"><input type="checkbox" v-model="consent" :disabled="recording || starting || busy || !!source" class="mt-1 shrink-0" /><span>I have informed all participants, obtained permission to record and use AI transcription, and checked my practice's processing arrangements.</span></label>
    <div class="flex flex-wrap gap-3 items-center">
      <button v-if="!recording" class="button-primary" type="button" :disabled="!consent || !!source || busy || starting" @click="start">{{ starting ? 'Connecting microphone…' : 'Start recording' }}</button>
      <button v-else class="button-primary" type="button" @click="stop">Stop recording</button>
      <span v-if="recording" role="status" class="font-semibold text-state-danger">● Recording · {{ audioClock(elapsed) }}</span>
      <label v-if="!source && !recording" class="text-body-sm">Or choose audio <input class="block max-w-full mt-1" :disabled="!consent || starting" type="file" accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg" @change="selectFile" /></label>
    </div>
    <p class="text-caption text-ink-muted">Up to 90 minutes / 100 MB. Transcription uses your existing dictation allowance and rate limits; long sessions may require multiple processing windows. No automatic upload or analysis.</p>
    <div v-if="source" class="flex flex-wrap items-center gap-3">
      <audio v-if="playbackUrl" :src="playbackUrl" controls preload="metadata" class="w-full" aria-label="Review selected audio"></audio>
      <button class="button-primary" type="button" :disabled="busy || complete" @click="transcribe">{{ busy ? 'Transcribing…' : parts.length ? 'Resume transcription' : 'Send audio for transcription' }}</button>
      <button v-if="!isUploadedFile" class="button-secondary" type="button" @click="saveAudio">Save audio locally</button>
      <span v-if="total" role="status">{{ parts.length }} of {{ total }} segments completed</span>
      <p class="text-caption text-ink-muted">Audio segments are sent to the transcription provider through Helios. Local downloads contain confidential audio; protect or delete them according to your practice policy.</p>
    </div>
    <p v-if="error" role="alert" class="text-state-danger text-body-sm">{{ error }}</p>
    <div v-if="parts.length" class="space-y-3">
      <label for="session-audio-draft" class="font-semibold">Unverified transcript draft</label>
      <textarea id="session-audio-draft" :value="draft" readonly class="control-field min-h-48 ph-no-capture"></textarea>
      <p class="text-caption text-ink-muted">Segment times are approximate. Speakers are not identified. Check for omissions, transitions and accuracy; edit and confirm speakers in the next step before assigning a record.</p>
      <label v-if="complete" class="flex items-start gap-3"><input type="checkbox" v-model="reviewed" class="mt-1" /><span>I have reviewed the transcript and will verify speaker attribution before use.</span></label>
      <button v-if="complete" class="button-primary" :disabled="!reviewed" type="button" @click="useDraft">Continue to transcript import</button>
    </div>
  </section>
</template>
<style scoped>
button,input[type="file"] {min-height:44px}
@media(max-width:640px){button{max-width:100%;white-space:normal}}
</style>
