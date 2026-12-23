<template>
  <section class="rounded-control border border-border p-3 text-body-sm space-y-2" aria-label="Speaker identification">
    <p v-if="error" role="alert" class="text-state-danger">{{error}}</p>
    <p v-if="!state && !error" role="status">Checking speakers…</p>
    <details v-if="state && !compact" class="text-caption">
      <summary class="cursor-pointer text-action-link">Session type · {{state.sessionType || 'Automatic'}}</summary>
      <select aria-label="Session type" class="rounded-control bg-surface border p-2" :disabled="busy" :value="state.sessionType||''" @change="setType($event.target.value)">
        <option value="">Automatic</option><option value="individual">Individual</option>
        <option value="couples">Couples</option><option value="group">Group</option>
      </select>
    </details>
    <template v-if="state && compact && state.canChoose && !manual">
      <strong>Was it just you and one client?</strong>
      <p class="text-caption">Helios identified {{therapistName}} as the therapist. Other unassigned voices will be treated as the client for this session.</p>
      <div class="flex flex-wrap gap-3">
        <button type="button" class="button-primary" :disabled="busy" @click="setType('individual')">Yes, continue</button>
        <button type="button" class="text-action-link" :disabled="busy" @click="setType('couples')">Couples</button>
        <button type="button" class="text-action-link" :disabled="busy" @click="setType('group')">Group</button>
        <button type="button" class="text-action-link" :disabled="busy" @click="manual=true">Check speakers</button>
      </div>
    </template>
    <template v-else-if="state && compact && proposal && !manual">
      <strong>{{proposal.role==='Client'?'Is this the client speaking?':'Is this you speaking?'}}</strong>
      <blockquote class="border-l-2 border-border pl-3">“{{proposal.speaker.sample}}”</blockquote>
      <p v-if="!proposal.pair" class="text-caption">With {{ proposal.other.label }} as {{proposal.role==='Client'?'therapist':'client'}}. Save these roles for this transcript<span v-if="proposal.skipped"> and exclude {{proposal.skipped}} unidentified {{proposal.skipped===1?'voice':'voices'}}</span>?</p>
      <div class="flex flex-wrap gap-3">
        <button type="button" class="button-primary" :disabled="busy" @click="acceptProposal(false)">{{proposal.pair?"Yes, that’s me":"Yes, continue"}}</button>
        <button v-if="proposal.pair" type="button" class="button-secondary" :disabled="busy" @click="acceptProposal(true)">No, that’s the client</button>
        <button type="button" class="text-action-link" :disabled="busy" @click="manual=true">Edit speakers</button>
      </div>
    </template>
    <template v-else-if="state && compact && state.speakers.length">
      <strong>Who’s speaking?</strong>
      <p class="text-caption">Choose yourself and the client. Unselected voices will be saved as excluded for this transcript.</p>
      <div v-for="s in state.speakers" :key="s.label" class="flex flex-wrap items-center gap-2">
        <details v-if="s.sample" class="flex-1 min-w-0 break-words">
          <summary class="cursor-pointer">{{s.label}}</summary>
          <p class="text-caption">{{s.sample}}</p>
        </details>
        <span v-else class="flex-1 min-w-0 break-words">{{s.label}}</span>
        <div role="group" :aria-label="s.label" class="flex gap-1">
          <button v-for="role in ['Therapist','Client']" :key="role" type="button"
            class="rounded-control border px-3 py-2"
            :class="s.role===role ? 'border-current font-semibold text-action-link' : 'border-border bg-surface'"
            :aria-pressed="s.role===role" :disabled="busy"
            @click="s.role=s.role===role?'':role">{{s.role===role?'✓ ':''}}{{role==='Therapist'?'Me':'Client'}}</button>
        </div>
      </div>
      <button type="button" class="button-primary" :disabled="busy || !both" @click="save">{{busy?'Working…':'Save and review my responses'}}</button>
    </template>
    <template v-else-if="state && automatic && !editing">
      <p>Individual session · Speaker roles inferred</p>
      <button type="button" class="text-action-link" @click="editing=true">Edit speakers</button>
    </template>
    <template v-else-if="state">
      <div class="flex flex-wrap items-center justify-between gap-2">
        <strong>{{ pending.length ? pending.length+' speaker '+(pending.length===1?'label needs':'labels need')+' confirmation' : state.speakers.length ? 'Speakers identified' : 'No speaker labels found' }}</strong>
        <button v-if="known.length && !editing" type="button" class="text-action-link" @click="editing=true">Edit speakers</button>
      </div>
      <p v-if="known.length && !editing" class="text-caption text-ink-secondary break-words">{{ known.map(s=>s.label+' · '+s.role).join(' / ') }}</p>
      <template v-if="pending.length || editing">
        <p>Match only the people you recognise. Several labels may belong to one person. Exclude uncertain labels from feedback.</p>
        <div v-if="pending.some(s=>!s.role)" class="text-caption">
          <button type="button" class="text-action-link underline" :disabled="busy" @click="suggest">Suggest roles from excerpts with AI</button>
          <p>Optional · Sends short excerpts for suggestions and uses one advanced AI action. Check each suggestion before saving.</p>
        </div>
        <label v-for="s in editing ? state.speakers : pending" :key="s.label" class="flex flex-wrap items-center gap-2 border-t border-border-muted py-2">
          <span class="flex-1 min-w-0 break-words">
            <strong>{{s.label}}</strong> · {{s.count}} entries
            <span v-if="s.ai || s.suggestion && !s.verified" class="block text-caption text-action-link">{{s.ai?'AI suggestion':'Name match'}} · Check before saving</span>
            <span v-if="s.sample" class="block text-caption text-ink-secondary">{{s.time}} {{s.sample}}</span>
          </span>
          <select v-model="s.role" class="rounded-control border border-border bg-surface p-2" :disabled="busy">
            <option disabled value="">Select role</option>
            <option value="Therapist">Me (therapist)</option>
            <option value="Client">Client</option>
            <option value="Exclude">Exclude</option>
          </select>
        </label>
        <p class="text-caption">Confirmed roles are saved for this transcript. Verified Zoom account IDs can identify returning speakers with this client. The original stays unchanged.</p>
        <p v-if="request && !both" class="text-caption">Feedback requires at least one therapist and one client.</p>
        <button type="button" class="button-secondary" :disabled="busy || !state.speakers.every(s=>s.role) || (!!request && !both)" @click="save">{{busy?'Working…':'Confirm and save speakers'}}</button>
        <button v-if="editing" type="button" class="text-action-link ml-3" :disabled="busy" @click="cancel">Cancel</button>
      </template>
    </template>
  </section>
</template>
<script setup>
import {computed,ref,onMounted} from 'vue'
import {sessionSpeakers} from '../lib/sessionSpeakers.js'
import {getRoles,confirmRoles,suggestRoles,setParticipation} from '../lib/transcriptRoles.js'
const props=defineProps({transcript:Object,request:Object,compact:Boolean})
const emit=defineEmits(['confirmed','ready'])
const state=ref(null),busy=ref(false),editing=ref(false),error=ref('')
const known=computed(()=>state.value?.speakers.filter(s=>s.verified)||[])
const pending=computed(()=>state.value?.speakers.filter(s=>!s.verified)||[])
const both=computed(()=>['Therapist','Client'].every(role=>state.value.speakers.some(s=>s.role===role)))
const manual=ref(false)
const therapistName=computed(()=>state.value?.speakers.find(s=>s.role==='Therapist')?.label)
const automatic=computed(()=>sessionSpeakers(state.value).individual && pending.value.length>0)
async function setType(kind){
  if(busy.value) return
  error.value=''
  busy.value=true
  try{
    await setParticipation(state.value,kind)
    state.value.sessionType=kind||null
    state.value.canChoose=false
    editing.value=false
    if(props.compact){
      if(kind==='individual')emit('confirmed',state.value)
      else manual.value=true
    }
  }catch(e){error.value=e.message}
  finally{busy.value=false}
}
const proposal=computed(()=>{
  if(!props.compact || !state.value || (state.value.sessionType && state.value.sessionType!=='individual')) return null
  const speakers=state.value.speakers
  if(state.value.sessionType==='individual' && speakers.length===2 && speakers.every(s=>!s.verified&&!s.role&&s.sample)){
    const [speaker,other]=speakers
    return {speaker,other,role:'Therapist',pair:true}
  }
  const assigned=speakers.filter(s=>['Therapist','Client'].includes(s.role))
  if(assigned.length!==1) return null
  const other=assigned[0]
  const role=other.role==='Therapist'?'Client':'Therapist'
  // Rank excerpts for the question only. Frequency never establishes identity.
  const possible=speakers.filter(s=>!s.role && !s.verified)
  const speaker=possible.filter(s=>s.sample && !/^unknown$/i.test(s.label))
    .sort((a,b)=>b.count-a.count)[0] || possible.find(s=>s.sample)
  return speaker ? {speaker,role,other,skipped:possible.length-1} : null
})
async function acceptProposal(reverse=false){
  const p=proposal.value
  if(!p || busy.value) return
  if(p.pair)p.other.role=reverse?'Therapist':'Client'
  p.speaker.role=reverse?'Client':p.role
  await save()
  if(error.value){p.speaker.role='';if(p.pair)p.other.role=''}
}
function cancel(){
  for(const s of known.value)s.role=s.verified
  editing.value=false
}
onMounted(async()=>{
  try{
    if(props.request){
      state.value={...props.request,speakers:props.request.speakers.map(s=>({...s}))}
      editing.value=!pending.value.length
    }else{
      const data=await getRoles(props.transcript.id)
      if(String(data.sessionId)!==String(props.transcript.sessionRef))throw new Error('Refresh the assigned session.')
      const samples=new Map()
      for(const line of String(props.transcript.text||'').split(/\r?\n/)){
        const m=line.match(/^\s*(?:\[([\d:.]+)\]\s*)?([^:\n]{1,80}):\s*(.+)$/)
        if(m && !samples.has(m[2].trim()))samples.set(m[2].trim(),{time:m[1],sample:m[3].slice(0,120)})
      }
      for(const s of data.speakers)Object.assign(s,samples.get(s.label)||{})
      const resolved=sessionSpeakers(data)
      if(resolved.individual) for(const s of data.speakers)if(!s.verified)s.role=resolved.roles[s.label]||''
      state.value=data
      if(!pending.value.length)emit('ready',data)
    }
  }catch(e){error.value=e.message}
})
async function suggest(){
  busy.value=true
  error.value=''
  try{await suggestRoles(state.value)}catch(e){error.value=e.message}finally{busy.value=false}
}
async function save(){
  busy.value=true
  error.value=''
  try{
    if(props.compact){
      const request={...state.value,speakers:state.value.speakers.map(s=>({...s,role:s.role||'Exclude'}))}
      await confirmRoles(request)
      state.value=request
    }else await confirmRoles(state.value)
    editing.value=false
    emit('ready',state.value)
    emit('confirmed',state.value)
  }catch(e){error.value=e.message}finally{busy.value=false}
}
</script>