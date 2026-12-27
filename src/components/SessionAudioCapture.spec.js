import {describe,it,expect,vi,beforeEach,afterEach} from 'vitest'
import {mount,flushPromises} from '@vue/test-utils'
import SessionAudioCapture from './SessionAudioCapture.vue'
import {authenticatedFetch} from '../lib/api.js'
vi.mock('vue-router',()=>({onBeforeRouteLeave:vi.fn()}))
vi.mock('../lib/api.js',()=>({authenticatedFetch:vi.fn()}))
vi.mock('../lib/sessionAudioCapture.js',async(importOriginal)=>({...await importOriginal(),readAudioDataUrl:async()=> 'data:audio/wav;base64,AAAA'}))
const button=(w,label)=>w.findAll('button').find(b=>b.text().includes(label))
let track,rec,wrapper,mediaDescriptor,createUrl,revokeUrl
class Recorder {
 constructor(){rec=this;this.state='inactive';this.mimeType='audio/webm'}
 start(){this.state='recording'}
 pause(){this.state='paused'}
 resume(){this.state='recording'}
 stop(){this.state='inactive';this.ondataavailable?.({data:new Blob(['mock-audio'],{type:'audio/webm'})});this.onstop?.()}
}
describe('consent-gated microphone workflow',()=>{
 beforeEach(()=>{
   track=new EventTarget();track.stop=vi.fn()
   mediaDescriptor=Object.getOwnPropertyDescriptor(navigator,'mediaDevices')
   Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{getUserMedia:vi.fn().mockResolvedValue({getTracks:()=>[track],getAudioTracks:()=>[track]})}})
   vi.stubGlobal('MediaRecorder',Recorder)
   createUrl=URL.createObjectURL;revokeUrl=URL.revokeObjectURL
   URL.createObjectURL=vi.fn(()=> 'blob:test-capture');URL.revokeObjectURL=vi.fn()
   vi.stubGlobal('AudioContext',class{async decodeAudioData(){const samples=new Float32Array(16000);return {duration:1,length:16000,sampleRate:16000,numberOfChannels:1,getChannelData:()=>samples}}async close(){}})
   authenticatedFetch.mockReset();wrapper=mount(SessionAudioCapture)
 })
 afterEach(()=>{
   wrapper.unmount();vi.unstubAllGlobals()
   if(mediaDescriptor)Object.defineProperty(navigator,'mediaDevices',mediaDescriptor);else delete navigator.mediaDevices
   URL.createObjectURL=createUrl;URL.revokeObjectURL=revokeUrl
 })
 it('requires consent, can pause/resume, stops tracks, and does not upload automatically',async()=>{
   expect(button(wrapper,'Start recording').element.disabled).toBe(true)
   await wrapper.get('input[type=checkbox]').setValue(true)
   await button(wrapper,'Start recording').trigger('click');await flushPromises()
   expect(navigator.mediaDevices.getUserMedia).toHaveBeenCalledTimes(1)
   await button(wrapper,'Pause recording').trigger('click');expect(rec.state).toBe('paused')
   await button(wrapper,'Resume recording').trigger('click');expect(rec.state).toBe('recording')
   await button(wrapper,'Stop recording').trigger('click');await flushPromises()
   expect(track.stop).toHaveBeenCalled();expect(authenticatedFetch).not.toHaveBeenCalled()
   expect(button(wrapper,'Send audio for transcription')).toBeTruthy()
 })
 it('retains the captured audio after rate limit, resumes, and requires review before import',async()=>{
   await wrapper.get('input[type=checkbox]').setValue(true)
   await button(wrapper,'Start recording').trigger('click');await flushPromises()
   await button(wrapper,'Stop recording').trigger('click');await flushPromises()
   authenticatedFetch.mockResolvedValueOnce({ok:false,json:async()=>({error:{message:'Rate limit'}})})
   await button(wrapper,'Send audio for transcription').trigger('click');await flushPromises()
   expect(wrapper.text()).toContain('Rate limit')
   authenticatedFetch.mockResolvedValueOnce({ok:true,json:async()=>({success:true,text:'blue notebook'})})
   await button(wrapper,'Send audio for transcription').trigger('click');await flushPromises()
   expect(wrapper.get('textarea').element.value).toContain('blue notebook')
   expect(button(wrapper,'Continue to transcript import').element.disabled).toBe(true)
   await wrapper.findAll('input[type=checkbox]').at(-1).setValue(true)
   await button(wrapper,'Continue to transcript import').trigger('click')
   expect(wrapper.emitted('use-transcript')[0][0]).toContain('blue notebook')
 })
 it('handles microphone denial without upload or stuck recording state',async()=>{
  navigator.mediaDevices.getUserMedia.mockRejectedValueOnce(Error('denied'))
  await wrapper.get('input[type=checkbox]').setValue(true)
  await button(wrapper,'Start recording').trigger('click');await flushPromises()
  expect(wrapper.text()).toContain('Microphone could not be started')
  expect(button(wrapper,'Start recording').element.disabled).toBe(false)
  expect(authenticatedFetch).not.toHaveBeenCalled()
 })
})
