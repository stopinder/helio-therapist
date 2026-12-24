import {readFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'

import {getSupabaseClient} from './api/_lib/supabase.js'
import {reviewResponses,collectPracticeSources} from './api/_lib/practice-reflection.js'
import {wholeSession} from './api/_lib/practice-feedback.js'
const root=new URL('./api/_lib/',import.meta.url)
const load=async file=>readFile(new URL(file,root),'utf8')
const diagnosticCopy=code=>import('data:text/javascript;base64,'+Buffer.from(code.replace(/from '(\.[^']+)'/g,(_,p)=>"from '"+new URL(p,root).href+"'")).toString('base64'))
async function trace(db,j,report){
  const copy=await diagnosticCopy((await load('practice-reflection.js')).replace('...analyseSession(matches[0].original_transcript,roles,clean(client.data.display_name),resolution.individual,identities)','args:[matches[0].original_transcript,roles,clean(client.data.display_name),resolution.individual,identities]'))
  const {sources:[{args}]}=await copy.collectPracticeSources(db,j.owner,j.client,j.sessions,true)
  const code=await load('practice-feedback.js')
  const filters=code.slice(code.indexOf('triples(safe,args[3]).filter(t=>')+32,code.indexOf('  )).map(t=>{')).trim().split('\n').map(l=>l.trim().replace(/ &&$/,''))
  const start=code.indexOf('  const pool=substantialExchanges')
  const helpers=await diagnosticCopy(code.slice(0,start)+'  return {turns,safe,parsed:parse(args[0]),runs:contextualRuns(args[0],args[1],args[3],args[4]),trips:triples(safe,args[3])}}\nexport {tokens,detail,personalDisclosure,roleFor}\nexport const checks=['+filters.map(l=>'t=>'+l).join(',')+']')
  const {turns,safe,parsed,runs,trips}=helpers.analyseSession(...args)
  const counts={},excluded={},seen=new Set()
  const count=k=>counts[k]=(counts[k]||0)+1
  const exclude=(k,t)=>{count(k);(excluded[k]??=[]).push(t.line)}
  const nums=v=>v.filter(Boolean).length
  Object.assign(report,{captions:parsed.length,unparsed:parsed.length-nums(parsed),unmapped:parsed.filter(t=>t&&!helpers.roleFor(t.key,args[1])).length,runs:nums(runs),turns:nums(turns),safe:nums(safe),triples:trips.length,counts,excluded})
  const labels=['admin','replyFragment','therapistFragment','mixed','unfinished']
  const kept=[]
  for(const [i,t] of turns.entries()){
    if(!t||t.role!=='T')continue
    count('therapist')
    if(!safe[i]||!safe[i-1]||!safe[i+1]){exclude('gap',t);continue}
    if(safe[i-1].role!=='C'||safe[i+1].role!=='C'){exclude('adjacency',t);continue}
    const e=trips.find(x=>x.line===t.line)
    if(!e){exclude(helpers.personalDisclosure.test(t.value)?'disclosure':JSON.stringify({line:t.line,time:t.time,before:safe[i-1].value,response:t.value,after:safe[i+1].value}).length>1550?'length':'identity',t);continue}
    const fail=helpers.checks.findIndex(f=>!f(e))
    if(fail>=0){exclude(labels[fail],t);continue}
    const [a,b,c]=[e.before,e.response,e.after].map(helpers.tokens)
    const key=b.join(' ')+'|'+c.join(' ')
    const reason=a.length<3?'shortBefore':b.length<3?'shortMove':c.length<5?'shortReply':!helpers.detail(e.after).length?'thin':/\b(?:we are|they are|you are|i am|and|because|which|or|the|to)[.,…–—-]*\s*$/i.test(e.response)?'ending':seen.has(key)?'duplicate':null
    if(reason){exclude(reason,t);continue}
    seen.add(key);kept.push(t.line)
  }
  report.kept=kept
  report.times=Object.fromEntries(turns.filter(t=>t?.role==='T').map(t=>[t.line,t.time]))
}

async function main(){
  const db=getSupabaseClient(),jobs=()=>db.from('practice_diag_481')
  const {data:j}=await jobs().update({state:'running'}).eq('id',1).eq('state','queued').gt('expires',new Date().toISOString()).select('*').maybeSingle()
  if(!j)return
  const report={samples:[]},save=async state=>{const {error}=await jobs().update({output:report,state}).eq('id',1);if(error)throw Error()}
  try{
    const read=async()=> (await collectPracticeSources(db,j.owner,j.client,j.sessions,true)).sources[0]
    const src=await read()
    const unchanged=async()=>{if(JSON.stringify(src)!==JSON.stringify(await read()))throw Error()}
    report.pool=src.exchanges.map(x=>x.line)
    try{await trace(db,j,report)}catch(e){report.traceError=e.name}
    const noConflicts={completion:{choices:[{message:{content:'{"conflicts":[]}'}}]}}
    try{
      await wholeSession(src,async()=>({...noConflicts,readSection:async()=>noConflicts,writePractice:async req=>{
        const body=JSON.parse(req.messages[1].content)
        report.turnsPassed=body.dialogue.filter(Boolean).length
        report.options=body.exchanges.map(x=>x.intervention)
        report.schema=req.responseFormat.json_schema.schema.properties.moments.items.properties.line.enum
        throw new Error('stop')
      }}),j.owner,'',unchanged)
    }catch(e){if(e.message!=='stop')throw e}
    await save('done')
  }catch(e){report.error=String(e.code||e.status||e.name).slice(0,40);await save('failed')}
}
if(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='private-diagnostic-481'&&process.env.VERCEL_GIT_COMMIT_MESSAGE?.startsWith('Run internal trace')){
  console.warn=console.error=console.debug=console.log=console.info=()=>{}
  try{await main()}catch{process.exitCode=1}
}