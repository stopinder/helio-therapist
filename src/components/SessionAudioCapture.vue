<script setup>
import { ref, shallowRef, computed, onBeforeUnmount, onMounted, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { authenticatedFetch } from '../lib/api.js'
import { MAX_SESSION_SECONDS, MAX_SESSION_BYTES, SEGMENT_SECONDS, audioClock, readAudioDataUrl, segmentCount, hasSpeech, transcribeSessionSegments } from '../lib/sessionAudioCapture.js'

const emit=defineEmits(['close','use-transcript'])
const consent=ref(false), recording=ref(false), busy=ref(false), starting=ref(false), paused=ref(false), finalizing=ref(false)
const source=shallowRef(null), decoded=shallowRef(null), parts=ref([]), elapsed=ref(0), error=ref(''), reviewed=ref(false)
let recorder,stream,timer,stopTimer,chunks=[],size=0,startedAt=0,activeMilliseconds=0,disposed=false,controller,requestTimer
const playbackUrl=ref('')
watch(source, (value)=>{if(playbackUrl.value)URL.revokeObjectURL(playbackUrl.value);playbackUrl.value=value?URL.createObjectURL(value):''})
const isUploadedFile=computed(()=>source.value instanceof File)
const dirty=computed(()=>starting.value||recording.value||busy.value||!!source.value)
const total=computed(()=>decoded.value?segmentCount(decoded.value):0)
const complete=computed(()=>total.value>0&&parts.value.length===total.value)
const usable=computed(()=>complete.value&&hasSpeech(parts.value))
const draft=computed(()=>parts.value.map((p,i)=>'['+audioClock(i*SEGMENT_SECONDS)+'] '+(p||'[No speech transcribed; check audio]')).join('\n\n'))
const stopTracks=()=>{stream?.getTracks().forEach(t=>t.stop());stream=null}
function finishRecording(){
  clearInterval(timer);clearTimeout(stopTimer);stopTracks();recording.value=false;paused.value=false;finalizing.value=false
  if(!disposed){
    source.value=size?new Blob(chunks,{type:recorder?.mimeType||'audio/webm'}):null
    if(!size)error.value='No audio was captured. Check the microphone and try again.'
    else if(size>MAX_SESSION_BYTES)error.value='Recording exceeded the file limit. Save it locally and choose a shorter recording.'
  }
  chunks=[];size=0
}
function stop(){
  if(!recorder||finalizing.value||!recording.value)return
  finalizing.value=true
  try{if(recorder.state!=='inactive')recorder.stop()}catch{error.value='Recording stopped unexpectedly. Review the saved audio.'}
  // A browser or interrupted device may never deliver its final stop event.
  if(finalizing.value)stopTimer=setTimeout(()=>{if(!disposed)error.value='The recorder did not finish normally. Review the available audio for missing material.';finishRecording()},5000)
}
function updateElapsed(){
  elapsed.value=Math.floor((activeMilliseconds+(paused.value?0:Date.now()-startedAt))/1000)
  if(elapsed.value>=MAX_SESSION_SECONDS)stop()
}
function pause(){
  if(!recording.value||finalizing.value||paused.value)return
  try{recorder.pause();activeMilliseconds+=Date.now()-startedAt;paused.value=true;updateElapsed()}
  catch{error.value='Pause failed. Stop recording if you no longer wish to capture audio.'}
}
function resume(){
  if(!recording.value||finalizing.value||!paused.value)return
  try{recorder.resume();startedAt=Date.now();paused.value=false}
  catch{error.value='Recording could not resume. Stop and review the available audio.'}
}
async function start(){
  if(!consent.value||dirty.value)return
  error.value='';starting.value=true
  try{
    if(!navigator.mediaDevices?.getUserMedia||!globalThis.MediaRecorder)throw Error('Microphone capture is unavailable here. Choose a consented audio file instead.')
    stream=await navigator.mediaDevices.getUserMedia({audio:true})
    if(disposed){stopTracks();return}
    if(!consent.value){stopTracks();return}
    chunks=[];size=0;elapsed.value=0;activeMilliseconds=0;paused.value=false;finalizing.value=false
    recorder=new MediaRecorder(stream,{audioBitsPerSecond:64000})
    const activeRecorder=recorder
    recorder.ondataavailable=e=>{if(!disposed&&recorder===activeRecorder&&recording.value&&e.data.size){chunks.push(e.data);size+=e.data.size;if(size>=MAX_SESSION_BYTES)stop()}}
    recorder.onstop=()=>{if(recorder===activeRecorder&&(recording.value||finalizing.value))finishRecording()}
    recorder.onerror=()=>{error.value='Recording interrupted. Check the captured audio before using it.';stop()}
    stream.getAudioTracks().forEach(t=>{t.addEventListener('ended',()=>{error.value='Microphone disconnected. Check the captured audio.';stop()},{once:true});t.addEventListener('mute',()=>{if(recording.value)error.value='Microphone audio was interrupted. Review the recording for gaps.'})})
    recorder.start(1000);recording.value=true;startedAt=Date.now()
    timer=setInterval(updateElapsed,500)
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
  if(!consent.value||!source.value||busy.value||recording.value||finalizing.value||complete.value)return
  busy.value=true;error.value='';reviewed.value=false;controller=new AbortController()
  try{
    if(!decoded.value){
      const Context=globalThis.AudioContext||globalThis.webkitAudioContext
      if(!Context)throw Error('This browser cannot decode audio.')
      if(source.value.size>MAX_SESSION_BYTES)throw Error('Choose a smaller audio file.')
      const context=new Context({sampleRate:16000})
      try{const buffer=await context.decodeAudioData(await source.value.arrayBuffer());if(!buffer.duration||buffer.duration>MAX_SESSION_SECONDS)throw Error('Choose audio no longer than 90 minutes.');if(disposed||controller.signal.aborted)return;decoded.value=buffer}
      finally{await context.close().catch(()=>{})}
    }
    await transcribeSessionSegments(decoded.value,{
      start:parts.value.length,signal:controller.signal,
      send:async(blob,index,signal)=>{
        const audio=await readAudioDataUrl(blob)
        if(signal.aborted)throw Error('Transcription paused.')
        const request=new AbortController()
        const abort=()=>request.abort()
        signal.addEventListener('abort',abort,{once:true})
        requestTimer=setTimeout(abort,120000)
        try{
          const response=await authenticatedFetch('/api/ai/transcribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({audio}),signal:request.signal,preserveLocalWork:true})
          const payload=await response.json().catch(()=>({}))
          if(!response.ok||!payload.success)throw Error(payload.error?.message||'Transcription stopped. Resume from the last completed segment.')
          return payload.text
        }catch(e){if(request.signal.aborted&&!signal.aborted)throw Error('Transcription timed out. Resume from the last completed segment. A retry may use additional allowance.');throw e}
        finally{clearTimeout(requestTimer);signal.removeEventListener('abort',abort)}
      },
      onPart:(text,index)=>{if(!disposed&&index===parts.value.length)parts.value.push(text)}
    })
    if(!disposed&&complete.value&&!usable.value)error.value='No speech was transcribed. Review the audio; an empty transcript cannot be imported.'
  }catch(e){if(!disposed&&!controller.signal.aborted)error.value=e.message||'Audio could not be processed.'}
  finally{busy.value=false}
}
function pauseTranscription(){controller?.abort();error.value='Transcription paused. Completed segments are retained in this tab. A retry may use additional allowance.'}
function saveDraft(){
  if(!parts.value.length)return
  const url=URL.createObjectURL(new Blob([draft.value],{type:'text/plain;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download='unverified-transcript-draft.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function saveAudio(){
  if(!source.value)return
  const type=source.value.type
  const ext=type.includes('mp4')?'m4a':type.includes('ogg')?'ogg':type.includes('wav')?'wav':type.includes('mpeg')?'mp3':'webm'
  const url=URL.createObjectURL(source.value),a=document.createElement('a');a.href=url;a.download='session-audio.'+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
}
function confirmDiscard(){return !dirty.value||window.confirm('Discard audio and transcript progress from this tab?')}
function close(){if(!busy.value&&!starting.value&&!finalizing.value&&confirmDiscard())emit('close')}
function useDraft(){if(usable.value&&reviewed.value&&!busy.value){const text=draft.value;source.value=null;decoded.value=null;emit('use-transcript',text)}}
function beforeUnload(e){if(dirty.value){e.preventDefault();e.returnValue=''}}
onMounted(()=>window.addEventListener('beforeunload',beforeUnload))
onBeforeRouteLeave(()=>confirmDiscard())
onBeforeUnmount(()=>{disposed=true;controller?.abort();clearInterval(timer);clearTimeout(stopTimer);clearTimeout(requestTimer);if(recorder&&recorder.state!=='inactive')try{recorder.stop()}catch{};stopTracks();window.removeEventListener('beforeunload',beforeUnload);chunks=[];source.value=null;decoded.value=null;if(playbackUrl.value)URL.revokeObjectURL(playbackUrl.value)})
</script>
<template>
  <section class="mt-stack-md rounded-panel border border-border-muted bg-surface p-stack-lg space-y-4 ph-no-capture" aria-label="Session audio capture">
    <div class="flex flex-wrap justify-between gap-2"><h2 class="text-body font-semibold">Session audio</h2><button class="button-secondary" type="button" :disabled="busy || starting || finalizing" @click="close">Close</button></div>
    <p class="text-body-sm text-ink-secondary">Record an in-person encounter through your microphone, or choose existing audio. This does not capture another application's remote audio. Keep this tab open and your device awake. Audio stays in this tab until you explicitly send it for transcription; it can be lost when the tab closes.</p>
    <label class="flex items-start gap-3"><input type="checkbox" v-model="consent" :disabled="recording || starting || busy || !!source" class="mt-1 shrink-0" /><span>I have informed all participants, obtained permission to record and use AI transcription, and checked my practice's processing arrangements.</span></label>
    <div class="flex flex-wrap gap-3 items-center">
      <button v-if="!recording" class="button-primary" type="button" :disabled="!consent || !!source || busy || starting" @click="start">{{ starting ? 'Connecting microphone…' : 'Start recording' }}</button>
      <template v-else><button class="button-primary" type="button" :disabled="finalizing" @click="stop">{{ finalizing ? 'Finishing recording…' : 'Stop recording' }}</button><button class="button-secondary" type="button" :disabled="finalizing" @click="paused ? resume() : pause()">{{ paused ? 'Resume recording' : 'Pause recording' }}</button></template>
      <span v-if="recording" role="status" class="font-semibold text-state-danger">{{ finalizing ? 'Finishing…' : paused ? 'Paused' : '● Recording' }} · {{ audioClock(elapsed) }}</span>
      <label v-if="!source && !recording" class="text-body-sm">Or choose audio <input class="block max-w-full mt-1" :disabled="!consent || starting" type="file" accept="audio/*,.m4a,.mp3,.wav,.webm,.ogg" @change="selectFile" /></label>
    </div>
    <p class="text-caption text-ink-muted">Up to 90 minutes / 100 MB. Transcription uses your existing dictation allowance and rate limits; long sessions may require multiple processing windows. Save a local copy before processing important audio. No automatic upload or analysis.</p>
    <div v-if="source" class="flex flex-wrap items-center gap-3">
      <audio v-if="playbackUrl" :src="playbackUrl" controls preload="metadata" class="w-full" aria-label="Review selected audio"></audio>
      <button class="button-primary" type="button" :disabled="busy || complete" @click="transcribe">{{ busy ? 'Transcribing…' : complete ? 'Transcription complete' : parts.length ? 'Resume transcription' : 'Send audio for transcription' }}</button>
      <button v-if="busy" class="button-secondary" type="button" @click="pauseTranscription">Pause transcription</button>
      <button v-if="!isUploadedFile" class="button-secondary" type="button" @click="saveAudio">Save audio locally</button>
      <span v-if="total" role="status">{{ parts.length }} of {{ total }} segments completed</span>
      <p class="text-caption text-ink-muted">Audio segments are sent to the transcription provider through Helios. Local downloads contain confidential audio; protect or delete them according to your practice policy.</p>
    </div>
    <p v-if="error" role="alert" class="text-state-danger text-body-sm">{{ error }}</p>
    <div v-if="parts.length" class="space-y-3">
      <label for="session-audio-draft" class="font-semibold">Unverified transcript draft</label>
      <textarea id="session-audio-draft" :value="draft" readonly class="control-field min-h-48 ph-no-capture"></textarea>
      <p class="text-caption text-ink-muted">Segment times are approximate. Speakers are not identified. Check for omissions, transitions and accuracy; edit and confirm speakers in the next step before assigning a record.</p>
      <button class="button-secondary" type="button" @click="saveDraft">Save draft locally</button>
      <label v-if="usable" class="flex items-start gap-3"><input type="checkbox" v-model="reviewed" class="mt-1" /><span>I have reviewed the transcript and will verify speaker attribution before use.</span></label>
      <button v-if="usable" class="button-primary" :disabled="!reviewed" type="button" @click="useDraft">Continue to transcript import</button>
    </div>
  </section>
</template>
<style scoped>
button,input[type="file"] {min-height:44px}
@media(max-width:640px){button{max-width:100%;white-space:normal}}
</style>
