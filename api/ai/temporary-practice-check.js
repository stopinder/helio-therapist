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
  if(process.env.VERCEL_ENV!=='production'||req.method!=='POST'||run!==1||
    !/^Bearer [a-f0-9-]{36}$/.test(auth||''))return deny()
  const db=getSupabaseClient()
  const jobs=()=>db.from('practice_diag_483')
  const {data:ticket}=await jobs().select('output').eq('id',run).eq('state','verify_v22').maybeSingle()
  if(!ticket?.output?.nonce||!timingSafeEqual(Buffer.from(auth.slice(7)),Buffer.from(ticket.output.nonce)))return deny()
  const {data:job}=await jobs().update({state:'running',output:null}).eq('id',run).eq('state','verify_v22')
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
      observations:[...answer.evidence,...answer.moments].map(t=>({time:t.time,line:t.line,changedClient:!!t.differentLabels,observation:t.observation,chars:t.before.length+t.move.length+t.reply.length}))}
    const {error}=await jobs().update({state:'verified',output}).eq('id',run)
    if(error)throw new Error()
  }catch(e){
    const reason=/^[A-Z_]{3,48}$/.test(e?.code||'')?e.code:'REVIEW_FAILED'
    await jobs().update({state:'failed',output:{reason}}).eq('id',run)
  }
  return res.status(204).end()
}