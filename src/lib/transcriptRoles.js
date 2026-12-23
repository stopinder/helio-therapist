import { supabase } from './supabase.js'
import { authenticatedFetch } from './api.js'
export async function getRoles(id){
  const {data,error}=await supabase.rpc('resolve_transcript_roles',{p_ids:[id]})
  if(error || !data?.[id])throw new Error('Review the assigned transcript or refresh this session.')
  const state=data[id]
  return {...state,id,sessionId:state.session,speakers:state.speakers.map(s=>({...s,role:s.verified||s.suggestion||''}))}
}
export async function confirmRoles(request){
  const {data,error}=await supabase.rpc('confirm_transcript_roles',{
    p_id:request.id,p_version:request.version,p_session:request.sessionId,p_revision:request.revision||null,
    p_roles:Object.fromEntries(request.speakers.map(s=>[s.label,s.role]))
  })
  if(error||!data)throw new Error('Could not confirm speakers. Refresh and check the transcript before retrying.')
  request.revision=data
  for(const s of request.speakers)s.verified=s.role
}
export async function suggestRoles(request){
  const response=await authenticatedFetch('/api/ai/assist',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({mode:'speaker_suggestions',consent:true,id:request.id,session:request.sessionId,version:request.version})})
  const result=await response.json()
  if(!response.ok||!result.success)throw new Error('Suggestions unavailable. You can still match speakers manually.')
  for(const s of request.speakers){
    if(s.verified||s.role||!Object.hasOwn(result.data,s.label))continue
    s.role=result.data[s.label]
    s.ai=true
  }
}
export async function setParticipation(request,kind){
  const {error}=await supabase.rpc('set_session_participation',{
    p_id:request.id,p_version:request.version,p_session:request.sessionId,
    p_kind:kind||null,p_previous:request.sessionType||null
  })
  if(error) throw new Error('Refresh this session before changing who attended.')
}
