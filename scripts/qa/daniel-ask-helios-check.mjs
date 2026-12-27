// Explicit preview-only check. Fixed fictional sample, no client/account reads or allowance writes.
if (process.env.VERCEL_ENV !== 'preview' || !['codex/ask-helios-terra','codex/competitive-readiness','codex/competitive-capture-hardening'].includes(process.env.VERCEL_GIT_COMMIT_REF)) process.exit(0);
const { spawnSync } = await import('node:child_process');
const tests = spawnSync(process.execPath, ['--test', 'test/ai-execution.test.js', 'test/free-ai-budget.test.js', 'test/ask-helios-budget-allowance.test.js', 'test/ask-helios-clinical.test.js', 'test/ask-helios-prompt-quality.test.js', 'test/ask-helios-research-queries.test.js'], {stdio:'inherit'});
if (tests.status !== 0) throw new Error('Ask Helios regression tests failed');
if (!process.env.OPENAI_API_KEY) throw new Error('Ask Helios preview QA requires provider configuration');
const {default:OpenAI} = await import('openai');
const {daniel} = await import('./daniel-sessions.js');
const {AI_FEATURES,getTextModel,buildTokenLimitParams,buildTemperatureParams,buildAskHeliosReasoningParams,estimateTextCostUsd} = await import('../../api/_lib/ai-execution.js');
const {FREE_AI_MAX_OUTPUT_TOKENS,FREE_AI_MAX_INPUT_CHARS} = await import('../../api/_lib/ai-budget.js');
const {ASK_HELIOS_CLINICAL_PROMPT_VERSION,askHeliosClinicalSystemPrompt,askHeliosClinicalResponseFormat,buildAskHeliosClinicalInput,renderAskHeliosClinicalAnswer} = await import('../../api/_lib/ask-helios-clinical.js');
const ai = new OpenAI({timeout:60000,maxRetries:0});
const query = 'What may Daniel and I be maintaining together, and how has my participation changed? What alternative reading should I consider?';
const jobs=[];
for(const n of [3,5]){
  // Same evidence scope/order as the clinical loader: latest encounter, earlier reviewed summaries.
  const selected=daniel.slice(-n).reverse();
  const context={window:n===3?'last_three':'last_five',anchorSessionId:'synthetic-5',client:{currentFocus:'Understand the feeling of being in the way and social withdrawal.'},care:[],sources:selected.map((session,i)=>({
    id:'synthetic:'+session.number,sessionId:'synthetic-'+session.number,occurredAt:'2026-12-'+String(session.number*3).padStart(2,'0'),sourceType:i===0?'linked_transcript':'transcript_backed_session_summary',content:i===0?session.text:session.notes
  }))};
  const messages=[{role:'system',content:askHeliosClinicalSystemPrompt('integrative')},{role:'user',content:buildAskHeliosClinicalInput({query,lens:'integrative',context})}];
  const responseFormat=askHeliosClinicalResponseFormat();
  if(JSON.stringify({messages,responseFormat}).length>FREE_AI_MAX_INPUT_CHARS)throw Error('Synthetic case exceeds free input cap');
  for(const tier of ['baseline','Free','Professional']){
    jobs.push((async()=>{
      const model=tier==='baseline'?'gpt-4o':getTextModel(AI_FEATURES.ASK_HELIOS_RESEARCH,ASK_HELIOS_CLINICAL_PROMPT_VERSION,tier==='Free');
      const limit=tier==='Free'?Math.min(1800,FREE_AI_MAX_OUTPUT_TOKENS):1800;
      const start=Date.now();
      const completion=await ai.chat.completions.create({model,messages,response_format:responseFormat,store:false,
        ...buildAskHeliosReasoningParams(model),...buildTemperatureParams(model,0.25),...buildTokenLimitParams(model,limit)});
      const choice=completion.choices[0];
      if(choice.finish_reason!=='stop') throw Error('Incomplete clinical QA: '+tier+' '+n+' '+choice.finish_reason);
      if(tier!=='baseline'&&!completion.model.startsWith('gpt-5.6-terra'))throw Error('Unexpected provider model: '+completion.model);
      const data=JSON.parse(choice.message.content);
      if(!data.directAnswer||!data.evidenceBasis)throw Error('Missing clinical QA evidence');
      console.info('AskHeliosQA',JSON.stringify({tier,n,model:completion.model,limit,latencyMs:Date.now()-start,input:completion.usage?.prompt_tokens,output:completion.usage?.completion_tokens,cost:estimateTextCostUsd(model,completion.usage),answer:renderAskHeliosClinicalAnswer(data)}));
    })());
  }
}
await Promise.all(jobs);
console.info('AskHeliosQA clinical checks complete');
