import {timingSafeEqual} from 'node:crypto'
import {getSupabaseClient} from '../_lib/supabase.js'
import {reviewResponses} from '../_lib/practice-reflection.js'
import {runTextAI,AI_FEATURES} from '../_lib/ai-execution.js'

export const config={maxDuration:180}
export default async function handler(req,res){
  res.setHeader('Cache-Control','private, no-store')
  const deny=()=>res.status(404).end()
  const run=req.body?.run
  const auth=req.headers.authorization
  if(process.env.VERCEL_ENV!=='preview'||process.env.VERCEL_GIT_COMMIT_REF!=='reflective-curiosity-preview'||req.method!=='POST'||![1,2,3,4,5].includes(run)||
    !/^Bearer [a-f0-9-]{36}$/.test(auth||''))return deny()
  const db=getSupabaseClient()
  const jobs=()=>db.from('practice_job_480')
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
    const answer=await reviewResponses({db,userId:job.owner,clientId:job.client,sessionIds:job.sessions,challenge:'',choices:[],generate})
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