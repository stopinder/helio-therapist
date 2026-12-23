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
  if(process.env.VERCEL_ENV!=='production'||req.method!=='POST'||![1,2,3].includes(run)||
    !/^Bearer [a-f0-9-]{36}$/.test(auth||''))return deny()
  const db=getSupabaseClient()
  const jobs=()=>db.from('practice_job_470')
  const {data:ticket}=await jobs().select('nonce').eq('run',run).eq('state','queued').maybeSingle()
  if(!ticket?.nonce||!timingSafeEqual(Buffer.from(auth.slice(7)),Buffer.from(ticket.nonce)))return deny()
  const {data:job}=await jobs().update({state:'running',nonce:null}).eq('run',run).eq('state','queued')
    .gt('expires',new Date().toISOString()).select('owner,client,session').maybeSingle()
  if(!job)return deny()
  let calls=0,diagnostic=null
  try{
    const answer=await reviewResponses({db,userId:job.owner,clientId:job.client,sessionIds:[job.session],
      challenge:'',choices:[],generate:async options=>{
        calls++
        const ai=await runTextAI({...options,feature:AI_FEATURES.REFLECTION_ANALYSIS})
        const draft=ai.reviewMoments
        ai.reviewMoments=async request=>{
          const response=await draft(request)
          try{
            const choice=response.completion.choices[0]
            const body=JSON.parse(choice.message.content)
            const lines=JSON.parse(request.messages[1].content).items.map(t=>t.line)
            diagnostic={finish:choice.finish_reason,fields:Object.keys(body).filter(k=>/^[a-zA-Z_]{1,30}$/.test(k)),
              matches:Array.isArray(body.moments)?body.moments.map(m=>({known:lines.includes(m.line),clear:m.rolesClear===true})):[],
              unverifiedDraft:Array.isArray(body.reflection)?body.reflection.map(t=>t.text).filter(x=>typeof x==='string').slice(0,7):[]}
          }catch{diagnostic={parsed:false}}
          return response
        }
        return ai
      }})
    const output={pattern:answer.pattern,question:answer.question,overview:!!answer.overview,
      alternative:answer.alternative,tryInstead:answer.tryInstead,
      observations:[...answer.evidence,...answer.moments].map(t=>({time:t.time,observation:t.observation}))}
    const {error}=await jobs().update({state:'done',calls,output}).eq('run',run)
    if(error)throw new Error()
  }catch(e){
    const reason=/^[A-Z_]{3,48}$/.test(e?.code||'')?e.code:'REVIEW_FAILED'
    await jobs().update({state:'failed',calls,reason,output:diagnostic}).eq('run',run)
  }
  return res.status(204).end()
}