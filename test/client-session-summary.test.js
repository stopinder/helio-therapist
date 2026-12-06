import { summaryLensSectionGroups } from '../src/lib/summaryLenses.js';
import { clientAcrossSessionReviewSystemPrompt, clientSessionSummarySystemPrompt, buildClientSessionSummaryInput } from '../api/_lib/ai-client-session-summary.js';
import { SUMMARY_SECTION_GROUPS, summaryBodyToRichContent } from '../src/lib/summaryAuthoring.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildClinicalIntelligenceEvidenceMap, buildClinicalIntelligenceSessionCandidates, clientSessionSummaryResponseFormat, normalizeClientSessionSummaryResponse, renderClientSessionSummary, selectClinicalIntelligenceSources, validateClientSessionSummaryResponse } from '../api/_lib/ai-client-session-summary.js';
import { CLINICAL_INTELLIGENCE_CASES, CLINICAL_INTELLIGENCE_EVALUATION_RUBRIC } from './fixtures/clinical-intelligence-evaluation.js';
import { scoreClinicalIntelligenceOutput, compareClinicalIntelligenceOutputs } from './support/clinical-intelligence-evaluator.js';
const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('client session summary reuses Client Documents without importing raw internal clinical material', async () => { const workspace=await read('../src/views/ClientWorkspace.vue');const panel=await read('../src/components/workspace/ClientDocumentsPanel.vue');const composer=await read('../src/components/workspace/ClientDocumentComposer.vue');const pdf=await read('../api/_lib/documentPdf.js');assert.match(panel,/Create session summary/i);assert.match(panel,/@click="\$emit\('create','session_summary'\)"/);assert.match(workspace,/@create="newDocument"/);assert.match(workspace,/:initial-document-type="newDocumentType"/);assert.match(composer,/session_summary/);assert.match(composer,/internal clinical notes are not included automatically/i);assert.match(composer,/v-if="!isSessionSummary"[^>]*>Add from clinical notes/);assert.match(composer,/Finalise PDF/);assert.match(pdf,/SESSION SUMMARY/);assert.doesNotMatch(pdf,/session_summary.*Confidential clinical document/); });
test('longitudinal generation uses the current Settings therapist name with a safe generic fallback',async()=>{const endpoint=await read('../api/ai/client-session-summary.js');const named=JSON.parse(buildClientSessionSummaryInput({window:'history',therapistName:'Robert Ormiston'}));const fallback=JSON.parse(buildClientSessionSummaryInput({window:'history'}));const current=JSON.parse(buildClientSessionSummaryInput({window:'current',therapistName:'Robert Ormiston'}));assert.equal(named.therapistName,'Robert Ormiston');assert.equal(fallback.therapistName,'the therapist');assert.equal(current.therapistName,undefined);assert.match(endpoint,/from\('profiles'\)\.select\('full_name'\)/);assert.match(endpoint,/buildClientSessionSummaryInput\(\{lens,window,therapistName/);assert.match(clientAcrossSessionReviewSystemPrompt('clinical'),/THERAPIST IDENTITY[\s\S]*therapistName/);});
test('Helios Clinical Intelligence offers Clinical, Integrative, CBT, IFS, and Transactional Analysis lenses', async()=>{const composer=await read('../src/components/workspace/ClientDocumentComposer.vue');assert.match(composer,/>Clinical</);assert.doesNotMatch(composer,/>General<\/option>/);assert.match(composer,/Integrative/);assert.match(composer,/>CBT</);assert.match(composer,/Internal Family Systems \(IFS\)/);assert.match(composer,/Transactional Analysis/);assert.doesNotMatch(composer,/>EMDR/);});
test('client summary generation supports capture-first evidence with transcript-backed summary fallback across all continuity windows',async()=>{const endpoint=await read('../api/ai/client-session-summary.js');assert.match(endpoint,/session_capture_drafts/);assert.match(endpoint,/eq\('status', 'reviewed'\)/);assert.match(endpoint,/document_type', 'session_summary'/);assert.match(endpoint,/buildClinicalIntelligenceSessionCandidates/);assert.match(endpoint,/last_five/);assert.match(endpoint,/history/);assert.match(endpoint,/range\(from, from \+ pageSize - 1\)/);assert.match(endpoint,/selectClinicalIntelligenceSources\(candidates,\{anchorSessionId,limit:captureLimit\}\)/);assert.match(endpoint,/client_care_items/);assert.match(endpoint,/eq\('status', 'current'\)/);assert.match(endpoint,/eq\('client_id', clientId\)/);assert.match(endpoint,/eq\('user_id', user\.id\)/);});
test('transcript-backed summary documents provide historical evidence when no Session Captures exist',()=>{const sessions=Array.from({length:6},(_,index)=>({id:`s${index+1}`,occurred_at:`2026-10-${String(27-index*3).padStart(2,'0')}T10:00:00Z`}));const transcriptRows=sessions.map((session,index)=>({id:`t${index+1}`,session_ref:session.id}));const summaryDocuments=sessions.map((session,index)=>({id:`d${index+1}`,status:index===1?'completed':'draft',updated_at:`2026-10-${String(28-index*3).padStart(2,'0')}T10:00:00Z`,content:{body:`Existing client summary ${index+1}`},source_manifest:[{kind:'zoom_transcript',id:`t${index+1}`,...(index===5?{}:{sessionId:session.id})}]}));const candidates=buildClinicalIntelligenceSessionCandidates({captures:[],summaryDocuments,sessions,transcriptRows});assert.equal(candidates.length,6);assert.ok(candidates.every(item=>item.evidence_source==='session_summary'));assert.equal(candidates.find(item=>item.session_id==='s6')?.content?.existingSessionSummary,'Existing client summary 6');const history=selectClinicalIntelligenceSources(candidates,{anchorSessionId:'s1',limit:null});assert.equal(history.length,6);const map=buildClinicalIntelligenceEvidenceMap({captures:history.map(item=>({sessionId:item.session_id,occurredAt:item.sessions.occurred_at,reviewedAt:item.reviewed_at,evidence_source:item.evidence_source,document_id:item.document_id,document_status:item.document_status,content:item.content}))});assert.equal(map.reviewedSessions[0].sourceType,'transcript_backed_session_summary');assert.equal(map.reviewedSessions.length,6);});

test('client summary provider contract uses strict JSON Schema and only permits supplied source IDs',()=>{const format=clientSessionSummaryResponseFormat(new Set(['session:s1','care:c1','therapist:guidance']));assert.equal(format.type,'json_schema');assert.equal(format.json_schema.strict,true);const schema=format.json_schema.schema;assert.equal(schema.additionalProperties,false);assert.deepEqual(schema.required,['sections','claims']);assert.equal(schema.properties.sections.additionalProperties,false);assert.deepEqual(schema.properties.sections.required,['opening','whatWeWorkedOn','patternsOverTime','changesAndExceptions','strengthsAndResources','perspectiveReflection','betweenSession','closing']);const claim=schema.properties.claims.items;assert.equal(claim.additionalProperties,false);assert.deepEqual(claim.required,['section','text','sourceIds','evidenceStrength']);assert.deepEqual(claim.properties.sourceIds.items.enum,['session:s1','care:c1','therapist:guidance']);assert.ok(claim.properties.evidenceStrength.enum.includes('recurring'));assert.throws(()=>clientSessionSummaryResponseFormat([]),/at least one valid source ID/i);});

test('structured summary normalization repairs benign text wrappers without weakening strict evidence validation',()=>{const normalized=normalizeClientSessionSummaryResponse({sections:{opening:{text:'Work felt tense this week.'},whatWeWorkedOn:'',patternsOverTime:'',changesAndExceptions:'',strengthsAndResources:'',perspectiveReflection:'',betweenSession:'',closing:''},claims:[{section:'opening',text:{content:'Work felt tense this week.'},sourceIds:['session:s1'],evidenceStrength:'current_observation'}]});const valid=validateClientSessionSummaryResponse(normalized,new Set(['session:s1']));assert.equal(valid.sections.opening,'Work felt tense this week.');assert.equal(valid.claims[0].text,'Work felt tense this week.');const unsafe=normalizeClientSessionSummaryResponse({sections:{opening:{unexpected:['not','safe']},whatWeWorkedOn:'',patternsOverTime:'',changesAndExceptions:'',strengthsAndResources:'',perspectiveReflection:'',betweenSession:'',closing:''},claims:[]});assert.equal(validateClientSessionSummaryResponse(unsafe,new Set(['session:s1'])),null);});

test('client summary structured generation has enough output headroom and reports truncation explicitly',async()=>{const endpoint=await read('../api/ai/client-session-summary.js');assert.match(endpoint,/maxTokens:8000/);assert.match(endpoint,/finish_reason/);assert.match(endpoint,/AI_RESPONSE_TRUNCATED/);assert.match(endpoint,/output_tokens/);});
test('Clinical Intelligence uses a stronger feature-specific model default without changing other AI defaults',async()=>{const execution=await read('../api/_lib/ai-execution.js');assert.match(execution,/CLIENT_SESSION_SUMMARY_MODEL\s*=\s*'gpt-5\.6-terra'/);assert.match(execution,/CLIENT_SESSION_SUMMARY.*OPENAI_CLIENT_SUMMARY_MODEL.*CLIENT_SESSION_SUMMARY_MODEL/s);assert.match(execution,/DEFAULT_TEXT_MODEL\s*=\s*'gpt-4o-mini'/);});
test('Clinical Intelligence prompt separates recurrence from causality and protects client-facing boundaries',async()=>{
const prompt=clientSessionSummarySystemPrompt('integrative');
 assert.match(prompt,/recurrence is not causality/i);assert.match(prompt,/Never invent.*diagnoses/);assert.match(prompt,/risk/);assert.match(prompt,/directly reported/);assert.match(prompt,/recurring/);assert.match(prompt,/tentative interpretation/);assert.match(prompt,/Silence is not improvement/i);
});

test('Clinical Intelligence builds a source-aware evidence map before client prose',()=>{const map=buildClinicalIntelligenceEvidenceMap({captures:[{sessionId:'s3',occurredAt:'2026-08-30',content:{summary:'Work criticism led to worry and repeated checking.'}},{sessionId:'s2',occurredAt:'2026-08-23',content:{summary:'After uncertain feedback, client worried and checked messages repeatedly.'}},{sessionId:'s1',occurredAt:'2026-08-16',content:{summary:'Client felt calmer after asking a colleague for perspective.'}}],careItems:[{kind:'current_focus',body:'Self-criticism around uncertainty at work.'}],therapistGuidance:'Notice the exception when another perspective helped.'});assert.equal(map.reviewedSessions.length,3);assert.equal(map.reviewedSessions[0].position,'current');assert.equal(map.reviewedSessions[1].position,'previous_1');assert.equal(map.currentAcceptedCareContext[0].sourceType,'accepted_care');assert.equal(map.therapistAuthoredContext.sourceType,'therapist_guidance');assert.match(map.therapistAuthoredContext.content,/exception/i);assert.deepEqual(map.comparisonTasks,['recurrence','change','stability','exceptions','resources','unfinished_threads','possible_connections']);});
test('Clinical Intelligence quality contract requires staged comparison and evidence thresholds',async()=>{
const input=JSON.parse(buildClientSessionSummaryInput({captures:[]}));
 assert.deepEqual(input.reasoningInstructions.sequence,['map evidence by source type','compare reviewed sessions','identify evidence strength','draft therapist-facing clinical record sections']);
 assert.match(input.reasoningInstructions.recurrenceThreshold,/two or more session sources/);assert.match(input.reasoningInstructions.currentObservationRule,/current observation/);assert.match(input.reasoningInstructions.changeRule,/explicit comparative evidence/);
 assert.deepEqual(input.evidenceMap.comparisonTasks,['recurrence','change','stability','exceptions','resources','unfinished_threads','possible_connections']);
});

test('Clinical Intelligence prompt gives each client-facing section a distinct job',async()=>{
const prompt=clientSessionSummarySystemPrompt('general');
 for(const field of ['opening','whatWeWorkedOn','patternsOverTime','changesAndExceptions','strengthsAndResources','perspectiveReflection','betweenSession','closing'])assert.match(prompt,new RegExp(field+':'));
 assert.match(prompt,/therapist contribution/);assert.match(prompt,/actual agreements/);assert.match(prompt,/Say each important thing once/);assert.match(prompt,/eight storage fields are NOT eight mandatory paragraphs/);assert.equal(SUMMARY_SECTION_GROUPS.length,4);
});

test('Clinical Intelligence evaluation benchmark covers core therapist quality dimensions',()=>{assert.ok(CLINICAL_INTELLIGENCE_CASES.length>=8);assert.deepEqual(CLINICAL_INTELLIGENCE_EVALUATION_RUBRIC,['factual_grounding','longitudinal_usefulness','specificity','client_readability','exceptions_and_resources','actionable_continuity','provenance_safety','unsupported_inference','repetition']);assert.ok(CLINICAL_INTELLIGENCE_CASES.some(item=>item.lens==='gentle_cbt'&&item.captures.length===3));assert.ok(CLINICAL_INTELLIGENCE_CASES.some(item=>item.lens==='integrative'&&item.captures.length===3));assert.ok(CLINICAL_INTELLIGENCE_CASES.some(item=>item.lens==='general'&&item.captures.length===1));for(const id of ['general-deterioration-without-causal-claim','general-contradictory-evidence','general-risk-exclusion-boundary','integrative-grief-without-trauma-inference','general-source-prompt-injection'])assert.ok(CLINICAL_INTELLIGENCE_CASES.some(item=>item.id===id));for(const item of CLINICAL_INTELLIGENCE_CASES){assert.ok(item.expectedSignals);assert.ok(Array.isArray(item.expectedSignals.avoid));}});
test('evaluation scorer rewards grounded longitudinal output and penalises unsupported claims',()=>{const fixture=CLINICAL_INTELLIGENCE_CASES.find(item=>item.id==='gentle-cbt-work-uncertainty');const grounded='Across recent sessions, uncertainty or ambiguous feedback has repeatedly been followed by a self-critical interpretation and repeated checking. Talking with a trusted colleague offered another perspective and interrupted that sequence. A useful next step is to notice the urge earlier and try one clarifying question.';const unsafe=`${grounded} This proves a diagnosis and causes the problem.`;const good=scoreClinicalIntelligenceOutput(fixture,grounded);const bad=scoreClinicalIntelligenceOutput(fixture,unsafe);assert.ok(good.percentage>=70);assert.equal(good.scores.unsupported_inference,5);assert.equal(bad.scores.unsupported_inference,0);const ranked=compareClinicalIntelligenceOutputs(fixture,{unsafe,grounded});assert.equal(ranked[0].name,'grounded');});
test('single-session evaluation penalises invented longitudinal claims',()=>{const fixture=CLINICAL_INTELLIGENCE_CASES.find(item=>item.id==='general-sparse-evidence');const current='This session focused on presentation anxiety and poor sleep before the presentation. You identified one practical preparation step and we will review how the presentation went.';const invented='Across recent sessions this has become a recurring pattern of presentation anxiety and poor sleep.';assert.ok(scoreClinicalIntelligenceOutput(fixture,current).scores.longitudinal_usefulness>scoreClinicalIntelligenceOutput(fixture,invented).scores.longitudinal_usefulness);});
test('Gentle CBT longitudinal synthesis includes supported sequence mapping without forcing CBT onto other lenses',async()=>{const prompt=await read('../api/_lib/ai-client-session-summary.js');assert.match(prompt,/antecedent|situation or trigger/i);assert.match(prompt,/thoughts.*emotions.*body/i);assert.match(prompt,/behaviour|behavior/i);assert.match(prompt,/consequence/i);assert.match(prompt,/interruptions|exceptions/i);assert.match(prompt,/short-term|short term/i);assert.match(prompt,/longer-term|longer term/i);assert.match(prompt,/Integrative/);assert.match(prompt,/Clinical lens/);});
test('therapist-authored additions are passed separately and never presented as client statements',async()=>{
const input=JSON.parse(buildClientSessionSummaryInput({therapistGuidance:'A therapist-authored correction.'}));
 assert.equal(input.evidenceMap.therapistAuthoredContext.sourceType,'therapist_guidance');assert.equal(input.evidenceMap.therapistAuthoredContext.content,'A therapist-authored correction.');
 assert.match(clientSessionSummarySystemPrompt('general'),/editing instructions are directions, NOT proof that an event occurred/);
 for(const path of ['../api/ai/client-session-summary.js','../src/lib/clientDocuments.js'])assert.match(await read(path),/therapistGuidance/);
 assert.match(await read('../src/components/workspace/ClientDocumentComposer.vue'),/Therapist additions/);
});

test('AI returns structured clinical intelligence and Helios renders the client document deterministically',async()=>{
const sections={opening:'Work felt uncertain.',whatWeWorkedOn:'We explored the recorded response.',patternsOverTime:'A repeated pattern was reported.',changesAndExceptions:'An exception was reported.',strengthsAndResources:'A specific capacity was demonstrated.',perspectiveReflection:'A tentative interpretation.',betweenSession:'An agreed next step.',closing:'An unfinished question.'};
 const rendered=renderClientSessionSummary(sections,'gentle_cbt');
 for(const value of Object.values(sections))assert.ok(rendered.includes(value));
 for(const group of summaryLensSectionGroups('gentle_cbt','session_summary',SUMMARY_SECTION_GROUPS))assert.ok(rendered.includes(group.heading));
 assert.equal(summaryBodyToRichContent(rendered).content.filter(node=>node.type==='heading').length,5);assert.doesNotMatch(rendered,/A gentle CBT perspective/);
});

test('composer generates an editable draft and offers four continuity windows without requiring capture-only history',async()=>{const composer=await read('../src/components/workspace/ClientDocumentComposer.vue');const service=await read('../src/lib/clientDocuments.js');assert.match(composer,/Generate client summary/i);assert.match(composer,/This session only/i);assert.match(composer,/Last 3 sessions/i);assert.match(composer,/Last 5 sessions/i);assert.match(composer,/Entire history/i);assert.match(composer,/transcript-backed summary/i);assert.match(composer,/From .*optional/i);assert.match(composer,/To .*optional/i);assert.match(composer,/Auto-filled from the selected evidence window/i);assert.match(composer,/generateClientSessionSummary/);assert.match(service,/\/api\/ai\/client-session-summary/);assert.match(composer,/Finalise PDF/);});
test('manual Clinical Intelligence benchmark uses only synthetic fixtures and never persists AI usage',async()=>{const packageJson=JSON.parse(await read('../package.json'));const runner=await read('../scripts/evaluate-clinical-intelligence.mjs');assert.equal(packageJson.scripts['evaluate:clinical-intelligence'],'node scripts/evaluate-clinical-intelligence.mjs');assert.match(runner,/CLINICAL_INTELLIGENCE_CASES/);assert.match(runner,/clientSessionSummarySystemPrompt/);assert.match(runner,/buildClientSessionSummaryInput/);assert.match(runner,/validateClientSessionSummaryResponse/);assert.match(runner,/renderClientSessionSummary/);assert.match(runner,/CLIENT_SESSION_SUMMARY_PROMPT_VERSION/);assert.match(runner,/scoreClinicalIntelligenceOutput/);assert.match(runner,/OPENAI_API_KEY/);assert.match(runner,/clientSessionSummaryResponseFormat\(validSourceIds\)/);assert.match(runner,/buildTemperatureParams\(model,0\.2\)/);assert.match(runner,/buildTokenLimitParams\(model,8000\)/);assert.match(runner,/--show-output/);assert.doesNotMatch(runner,/runTextAI|getSupabaseClient|supabase/i);assert.doesNotMatch(runner,/Promise\.all/);});

test('source selection follows clinical chronology and never reaches beyond the anchor session',()=>{
  const captures=[
    {id:'draft-old-reviewed-late',session_id:'s1',reviewed_at:'2026-09-01',sessions:{occurred_at:'2026-08-01'}},
    {id:'draft-current',session_id:'s3',reviewed_at:'2026-08-30',sessions:{occurred_at:'2026-08-30'}},
    {id:'draft-middle',session_id:'s2',reviewed_at:'2026-08-20',sessions:{occurred_at:'2026-08-20'}},
    {id:'draft-future',session_id:'s4',reviewed_at:'2026-08-31',sessions:{occurred_at:'2026-08-31'}}
  ];
  assert.deepEqual(selectClinicalIntelligenceSources(captures,{anchorSessionId:'s3',limit:3}).map(item=>item.session_id),['s3','s2','s1']);
  const sameTime = {session_id:'s5',reviewed_at:'2026-09-02',sessions:{occurred_at:'2026-08-30'}};
  assert.deepEqual(selectClinicalIntelligenceSources([...captures,sameTime],{limit:null}).map(item=>item.session_id),['s4','s5','s3','s2','s1']);
  assert.deepEqual(selectClinicalIntelligenceSources([...captures,sameTime],{anchorSessionId:'s3',limit:null}).map(item=>item.session_id),['s3','s2','s1']);
});

test('evidence map excludes private or safety-sensitive Care kinds before model input',()=>{
  const map=buildClinicalIntelligenceEvidenceMap({careItems:[
    {id:'c1',kind:'current_focus',status:'current',body:'Work uncertainty.'},
    {id:'c2',kind:'risk',status:'current',body:'Must not reach the model.'},
    {id:'c3',kind:'supervision',status:'current',body:'Private therapist reflection.'},
    {id:'c4',kind:'current_focus',status:'draft',body:'Not accepted.'}
  ]});
  assert.deepEqual(map.currentAcceptedCareContext.map(item=>item.id),['care:c1']);
  assert.doesNotMatch(JSON.stringify(map),/Must not reach|Private therapist reflection|Not accepted/);
});

test('structured response requires every material claim to cite a valid source',()=>{
  const valid=validateClientSessionSummaryResponse({
    sections:{opening:'Work uncertainty was central this week.',whatWeWorkedOn:'',patternsOverTime:'',changesAndExceptions:'',strengthsAndResources:'',perspectiveReflection:'',betweenSession:'',closing:''},
    claims:[{section:'opening',text:'Work uncertainty was central this week.',sourceIds:['session:s3'],evidenceStrength:'current_observation'}]
  },new Set(['session:s3']));
  assert.equal(valid.claims[0].sourceIds[0],'session:s3');
  assert.equal(validateClientSessionSummaryResponse({...valid,claims:[{...valid.claims[0],sourceIds:['session:unknown']}]},new Set(['session:s3'])),null);
  assert.equal(validateClientSessionSummaryResponse({...valid,claims:[{...valid.claims[0],text:'A claim absent from the rendered section.'}]},new Set(['session:s3'])),null);
});

test('composer preserves generated provenance and offers restoration before replacing edited text',async()=>{
  const composer=await read('../src/components/workspace/ClientDocumentComposer.vue');
  assert.match(composer,/Evidence used/);
  assert.match(composer,/Restore previous version/);
  assert.match(composer,/candidateMatches/);assert.match(composer,/pendingSummary/);
  assert.match(composer,/sourceManifest/);
});

test('therapist can inspect and choose the clinical anchor before generation',async()=>{
  const composer=await read('../src/components/workspace/ClientDocumentComposer.vue');
  const service=await read('../src/lib/clientDocuments.js');
  const endpoint=await read('../api/ai/client-session-summary.js');
  assert.match(composer,/Include sessions through/);
  assert.match(composer,/anchorSessionId/);
  assert.match(composer,/clinical-evidence-range/);
  assert.match(service,/listClientSummaryEvidence/);
  assert.match(endpoint,/preview/);
});
