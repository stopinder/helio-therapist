import {timingSafeEqual} from 'node:crypto'
import {getSupabaseClient} from '../_lib/supabase.js'
import {analyseSession,wholeSession} from '../_lib/practice-feedback.js'
import {reviewResponses} from '../_lib/practice-reflection.js'
import {runTextAI,AI_FEATURES} from '../_lib/ai-execution.js'

export const config={maxDuration:180}
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const deny=()=>res.status(404).end()
  const run=req.body?.run
  const auth=req.headers.authorization
  if(process.env.VERCEL_ENV!=='production'||req.method!=='POST'||![1,2,3,4,5,6,7,8,9].includes(run)||
    !/^Bearer [a-f0-9-]{36}$/.test(auth||''))return deny()
  const db=getSupabaseClient()
  const jobs=()=>db.from('practice_job_474')
  const {data:ticket}=await jobs().select('nonce').eq('run',run).eq('state','queued').maybeSingle()
  if(!ticket?.nonce||!timingSafeEqual(Buffer.from(auth.slice(7)),Buffer.from(ticket.nonce)))return deny()
  const {data:job}=await jobs().update({state:'running',nonce:null}).eq('run',run).eq('state','queued')
    .gt('expires',new Date().toISOString()).select('owner,client,sessions').maybeSingle()
  if(!job)return deny()
  let calls=0
  try{
    const generate=async options=>{
      calls++
      return runTextAI({...options,feature:AI_FEATURES.REFLECTION_ANALYSIS})
    }
    let answer
    if(run===9){
      // Fictional couple. No client data or sample records are changed.
      const raw=[
        'Alex: When I get home I need a few quiet minutes before talking.',
        'Therapist: What happens when you ask for those quiet minutes?',
        'Alex: I never actually ask. I usually disappear into the kitchen.',
        'Therapist: Sam, what do you make of the kitchen door closing?',
        'Sam: I assume I have done something wrong and start asking questions.',
        'Therapist: What would you like Alex to know about those questions?',
        'Sam: I want to know when we will talk again, not every detail of the day.',
        'Therapist: Alex, what was it like to hear that request for a time?',
        'Alex: A time sounds possible but I worry about promising more than I can give.',
        'Therapist: Could we stay with that worry for a moment?',
        'Alex: I want room to change my mind without losing contact.'
      ].join('\n')
      const roles={Therapist:'Therapist',Alex:'Client',Sam:'Client'}
      answer=await wholeSession({...analyseSession(raw,roles,'',false,roles),sessionType:'couples'},generate,job.owner,'',async()=>{})
    }else{
      answer=await reviewResponses({db,userId:job.owner,clientId:job.client,sessionIds:job.sessions,challenge:'',choices:[],generate})
    }
    const output={pattern:answer.pattern,question:answer.question,overview:!!answer.overview,
      alternative:answer.alternative,tryInstead:answer.tryInstead,
      observations:[...answer.evidence,...answer.moments].map(t=>({time:t.time,line:t.line,changedClient:!!t.differentLabels,observation:t.observation}))}
    const {error}=await jobs().update({state:'done',calls,output}).eq('run',run)
    if(error)throw new Error()
  }catch(e){
    const reason=/^[A-Z_]{3,48}$/.test(e?.code||'')?e.code:'REVIEW_FAILED'
    await jobs().update({state:'failed',calls,reason}).eq('run',run)
  }
  return res.status(204).end()
}