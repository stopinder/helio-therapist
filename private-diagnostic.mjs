import OpenAI from 'openai'
import {getSupabaseClient} from './api/_lib/supabase.js'
import {collectPracticeSources,reviewResponses} from './api/_lib/practice-reflection.js'
import {wholeSession} from './api/_lib/practice-feedback.js'
import {runTextAI,AI_FEATURES} from './api/_lib/ai-execution.js'
async function main(){
 const db=getSupabaseClient(),jobs=()=>db.from('practice_diag_482')
 const {data:j}=await jobs().update({state:'running'}).eq('id',1).eq('state','queued').gt('expires',new Date().toISOString()).select('*').maybeSingle()
 if(!j)return
 const report={samples:[]},save=async state=>{const {error}=await jobs().update({output:report,state}).eq('id',1);if(error)throw Error()}
 try{
 const read=async()=> (await collectPracticeSources(db,j.owner,j.client,j.sessions,true)).sources[0]
 const src=await read()
 const unchanged=async()=>{if(JSON.stringify(src)!==JSON.stringify(await read()))throw Error()}
 const scans=[]
 let frozen
 const raw=x=>x.completion.choices[0].message.content
 const generate=async options=>{
   const first=await runTextAI({...options,feature:AI_FEATURES.REFLECTION_ANALYSIS})
   scans.push(first)
   return {...first,readSection:async req=>{
     const i=scans.length;scans.push(null);return scans[i]=await first.readSection(req)
   },writePractice:async req=>{
     frozen=JSON.stringify(req)
     const input=JSON.parse(req.messages[1].content)
     report.input={turns:input.dialogue.filter(Boolean).length,choices:input.exchanges,enum:req.responseFormat.json_schema.schema.properties.moments.items.properties.line.enum,conflicts:scans.map(x=>JSON.parse(raw(x)).conflicts),before:src.exchanges.map(t=>{const i=src.dialogue.findIndex(r=>r?.[0]===t.line);return [src.dialogue[i-1]?.[0],t.line,src.dialogue[i+1]?.[0]]})}
     await save('writing')
     const result=await first.writePractice(req)
     report.samples.push({model:result.completion.model,raw:raw(result)})
     return result
   }}
 }
 const compare=(s,a)=>{const d=JSON.parse(s.raw);s.lines=[...a.evidence,...a.moments].map(t=>t.line);s.intact=d.reflection===a.pattern&&d.question===a.question&&d.moments.length===s.lines.length&&d.moments.every(m=>[...a.evidence,...a.moments].some(t=>t.line===m.line&&t.observation===m.observation))}
 const answer=await reviewResponses({db,userId:j.owner,clientId:j.client,sessionIds:j.sessions,challenge:'',choices:[],generate})
 compare(report.samples[0],answer)
 await save('paired')
 const openai=new OpenAI({timeout:110000,maxRetries:0})
 for(const model of ['gpt-5.6-terra','gpt-4.1','gpt-5.6-terra','gpt-4.1','gpt-5.6-terra']){
   await unchanged()
   const s={model};report.samples.push(s)
   try{
     let i=1
     const result=await wholeSession(src,async()=>({...scans[0],readSection:async()=>scans[i++],writePractice:async req=>{
       if(frozen!==JSON.stringify(req))throw Error()
       s.identical=true
       const completion=await openai.chat.completions.create({model,messages:req.messages,response_format:req.responseFormat,store:false,...(model==='gpt-4.1'?{temperature:0.35,max_tokens:1700}:{max_completion_tokens:8000,reasoning_effort:'medium'})})
       s.raw=raw({completion});s.model=completion.model;s.finish=completion.choices[0].finish_reason
       return {completion}
     }}),j.owner,'',unchanged)
     await unchanged()
     compare(s,result)
   }catch(e){s.error=String(e.code||e.status||e.name).slice(0,40);s.param=e.param}
   await save('paired')
   if(s.error==='model_not_found')break
 }
 await save('done')
 }catch(e){report.error=String(e.code||e.status||e.name).slice(0,40);await save('failed')}
}
if(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='private-diagnostic-481'&&process.env.VERCEL_GIT_COMMIT_MESSAGE?.startsWith('Run authorised paired review')){
 console.warn=console.error=console.debug=console.log=console.info=()=>{}
 try{await main()}catch{process.exitCode=1}
}