import {getSupabaseClient} from './api/_lib/supabase.js'
import {reviewResponses} from './api/_lib/practice-reflection.js'
import {runTextAI,AI_FEATURES} from './api/_lib/ai-execution.js'
async function main(){
 const db=getSupabaseClient(),jobs=()=>db.from('practice_diag_483')
 for(let id=1;id<=3;id++){
 const {data:j}=await jobs().update({state:'running'}).eq('id',id).eq('state','queued').gt('expires',new Date().toISOString()).select('*').maybeSingle()
 if(!j)continue
 const output={}
 try{
 const generate=async options=>{
   const first=await runTextAI({...options,feature:AI_FEATURES.REFLECTION_ANALYSIS})
   return {...first,writePractice:async req=>{
     const input=JSON.parse(req.messages[1].content)
     output.turns=input.dialogue.filter(Boolean).length
     output.choices=input.exchanges.map(x=>x.intervention)
     output.partial=input.exchanges.filter(x=>x.visible).map(x=>x.intervention)
     const result=await first.writePractice(req)
     output.model=result.model
     return result
   }}
 }
 const a=await reviewResponses({db,userId:j.owner,clientId:j.client,sessionIds:j.sessions,challenge:'',choices:[],generate})
 output.reflection=a.pattern;output.question=a.question;output.alt=a.alternative
 output.moments=[...a.evidence,...a.moments].map(t=>[t.time,t.line,t.before.length+t.move.length+t.reply.length,t.observation])
 }catch(e){output.error=String(e.code||e.status||e.name).slice(0,40)}
 await jobs().update({state:output.error?'failed':'done',output}).eq('id',id)
 }
}
if(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='private-preview-483'&&process.env.VERCEL_GIT_COMMIT_MESSAGE?.startsWith('Run authorised preview evaluation')){
 console.warn=console.error=console.debug=console.log=console.info=()=>{}
 try{await main()}catch{process.exitCode=1}
}