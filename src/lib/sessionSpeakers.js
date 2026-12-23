// Only for the current review. Never promote inferred roles to verified mappings.
const fragment=/^(?:unknown(?: speaker)?|(?:speaker|participant|spk)[\s_-]*\d+|\d+)$/i
export function sessionSpeakers(state, saved={}) {
  const roles=Object.fromEntries(Object.entries(saved))
  const speakers=state?.speakers || []
  for(const s of speakers) if(s.verified) Object.defineProperty(roles,s.label,{value:s.verified,enumerable:true,configurable:true})
  for(const role of ['Therapist','Client']){
    const matches=speakers.filter(s=>!s.verified && s.suggestion===role && s.label.trim().length>1 && !fragment.test(s.label))
    if(matches.length===1 && !Object.values(roles).includes(role)){
      const key=matches[0].label
      if(!Object.hasOwn(roles,key) && key!=='__proto__') roles[key]=role
    }
  }
  const therapists=speakers.filter(s=>roles[s.label]==='Therapist')
  const remaining=speakers.filter(s=>!Object.hasOwn(roles,s.label))
  const namedClients=speakers.filter(s=>roles[s.label]==='Client' && !fragment.test(s.label))
  const distinctNamedTherapists=therapists.filter(s=>!fragment.test(s.label))
  const compatible=therapists.length>0 && distinctNamedTherapists.length<=1 &&
    namedClients.length<=1 && !(state?.participantCount>2) &&
    remaining.every(s=>fragment.test(s.label)) &&
    !speakers.some(s=>roles[s.label]==='Other participant')
  const individual=compatible && (state?.sessionType==='individual' ||
    (!state?.sessionType && state?.participantCount===2 && speakers.length===2))
  if(individual) for(const s of remaining) roles[s.label]='Client'
  return {roles,individual,canChoose:compatible && !state?.sessionType && remaining.length>0}
}
