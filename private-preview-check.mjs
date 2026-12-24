if(process.env.VERCEL_ENV==='preview' && process.env.VERCEL_GIT_COMMIT_REF==='reflective-curiosity-preview' && process.env.VERCEL_GIT_COMMIT_MESSAGE?.startsWith('Run private preview checks')){
  const quiet=()=>{}
  console.log=console.info=console.warn=console.error=console.debug=quiet
  try{
    const {getSupabaseClient}=await import('./api/_lib/supabase.js')
    const {reviewResponses}=await import('./api/_lib/practice-reflection.js')
    const {runTextAI,AI_FEATURES}=await import('./api/_lib/ai-execution.js')
    const db=getSupabaseClient()
    const jobs=()=>db.from('practice_job_480')
    for(let run=1;run<=5;run++){
    const {data:job}=await jobs().update({state:'running',nonce:null}).eq('run',run).eq('state','queued')
    .gt('expires',new Date().toISOString()).select('owner,client,sessions').maybeSingle()
  if(!job)continue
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

    }
  }catch{process.exitCode=1}
}