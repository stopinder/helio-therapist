import {labelSources} from '../_lib/transcript-roles.js'
import { readCompletedResourceEvidence, resourceEvidenceInstruction, resourceEvidenceManifest } from '../_lib/completed-resource-evidence.js';
import { readMessageSources, messageManifest } from '../_lib/client-messages.js';
import { normalizeSummaryLens } from '../../src/lib/summaryLenses.js';
import { buildAcrossSessionComparison, ACROSS_SESSION_REVIEW_VERSION } from '../_lib/across-session-review.js';
import { effectiveSummaryOptions, resourceAppendix, summaryTherapistDirections, wantsSummaryExercise, summaryInstructionRequirements } from '../../src/lib/summaryAuthoring.js';
import { SUMMARY_POLICY_VERSION } from '../_lib/summary-authoring-policy.js';
import { reviewSummaryDraft } from '../_lib/summary-quality-review.js';
import { verifySummaryResource } from '../_lib/summary-resource-check.js';
import { SUMMARY_OUTCOME_RULES, summaryOutcomeResponseFormat, validateSummaryOutcome } from '../_lib/summary-outcome.js';
import { verifiedPrimaryConflict, hardBoundary, cautiousSources, repeatsConfirmedPrimaryEvidence } from '../_lib/summary-draft-policy.js';
import { assertSourceAvailable, assertSourcesUnchanged, flagSourceReview } from '../_lib/source-review.js';
import { requireAuthenticatedUser } from '../_lib/supabase.js';
import { AI_FEATURES, runTextAI } from '../_lib/ai-execution.js';
import { randomUUID } from 'node:crypto';
import {
  clientAcrossSessionReviewSystemPrompt,
  CLIENT_SESSION_SUMMARY_LENSES,
  clientSessionSummarySystemPrompt,
  renderClientSessionSummary
} from '../_lib/ai-client-session-summary.js';

const SUMMARY_WINDOWS = new Set(['current', 'recent']);
const PROMPT_VERSION = SUMMARY_POLICY_VERSION + '/encounter';

function sourceHasMaterial(source) {
  return Boolean(source?.original_transcript || source?.zoom_generated_summary);
}

const PREVIOUS_TRANSCRIPT_EXCERPT_CHARS = 12000;

function boundedTranscriptExcerpt(value, maxChars = PREVIOUS_TRANSCRIPT_EXCERPT_CHARS) {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text || text.length <= maxChars) return text;
  const marker = '\n...[middle omitted for continuity evidence]...\n';
  const side = Math.max(1, Math.floor((maxChars - marker.length) / 2));
  return `${text.slice(0, side)}${marker}${text.slice(-side)}`;
}

function useFullTranscriptOnly(request,blocks){
  const block=blocks[0];
  if(blocks.length!==1 || !block?.transcript?.trim() || !block.zoom_note?.trim())return false;
  const input=JSON.parse(request.messages[1].content);
  input.sourceBlocks=[{...block,zoom_note:''}];
  const content=JSON.stringify(input);
  const messages=[request.messages[0],{role:'user',content}];
  if(JSON.stringify({messages,responseFormat:request.responseFormat}).length>120000)return false;
  request.messages=messages;
  return true;
}

export function sourceBlock(source, { isCurrent = false, suppressZoomNote = false } = {}) {
  const zoomSummary = suppressZoomNote ? '' : (typeof source?.zoom_generated_summary === 'string' ? source.zoom_generated_summary.trim() : '');
  const transcript = typeof source?.original_transcript === 'string' ? source.original_transcript.trim() : '';
  const transcriptForPrompt = isCurrent ? transcript : (!zoomSummary ? boundedTranscriptExcerpt(transcript) : '');
  return { id:source.id, occurredAt:source.occurredAt, role:isCurrent?'current':'continuity',
    transcript:transcriptForPrompt, zoom_note:zoomSummary,
    therapistSourceClarification:source.source_review?.state==='confirmed'?source.source_review.context:'',
    confirmedPrimaryPassages:source.source_review?.state==='confirmed' && Array.isArray(source.source_review.evidence)
      ? source.source_review.evidence.filter(item=>item?.verified===true&&item.sourceId===source.id&&['transcript','session_capture'].includes(item.sourceType))
        .map(({sourceId,sourceType,quote,startLine,endLine})=>({sourceId,sourceType,quote,startLine,endLine})) : [] };

}

import { liveResponse, fields, strings } from '../_lib/live-response.js'
export default async function handler(req, raw) {
  const { res, delta } = liveResponse(req, raw)
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ success: false, error: { code: 'METHOD_NOT_ALLOWED', message: 'Method not allowed' } });
  }

  try {
    const { supabase, user } = await requireAuthenticatedUser(req);
    const {
      clientId,
      sessionId,
      transcriptId,
      sourceVersion,
      lens: requestedLens = 'integrative',
      window = 'current',
      excludeEarlierZoomNotes = false,
      therapistGuidance = '',
      refinementRequest = '',
      previousDraft = ''
    } = req.body || {};

    const lens = normalizeSummaryLens(requestedLens);
    if (
      !clientId ||
      !sessionId ||
      !CLIENT_SESSION_SUMMARY_LENSES.includes(lens) ||
      !SUMMARY_WINDOWS.has(window) ||
      (sourceVersion !== undefined && (typeof sourceVersion !== 'string' || !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(sourceVersion) || !transcriptId)) ||
      typeof excludeEarlierZoomNotes !== 'boolean' ||
      typeof therapistGuidance !== 'string' ||
      therapistGuidance.length > 6000 ||
      typeof refinementRequest !== 'string' ||
      refinementRequest.length > 1800 ||
      typeof previousDraft !== 'string' ||
      previousDraft.length > 10000 ||
      (refinementRequest.trim().length > 0 && !previousDraft.trim())
    ) {
      return res.status(400).json({
        success: false,
        error: { code: 'INVALID_REQUEST', message: 'Choose a valid client, session, summary approach and evidence scope.' }
      });
    }

    const summaryOptions = effectiveSummaryOptions(req.body?.summaryOptions ?? {}, therapistGuidance, refinementRequest);
    const instructionRequirements=summaryInstructionRequirements(therapistGuidance, refinementRequest, summaryOptions);
    const { data: session, error: sessionError } = await supabase
      .from('sessions')
      .select('id, client_id, user_id, occurred_at, clients(id, user_id, display_name)')
      .eq('id', sessionId)
      .eq('client_id', clientId)
      .eq('user_id', user.id)
      .maybeSingle();

    if (sessionError) throw sessionError;
    if (!session) {
      return res.status(404).json({
        success: false,
        error: { code: 'SESSION_NOT_FOUND', message: 'Session not found or access denied.' }
      });
    }

    let sourceSessions = [{ id: session.id, occurred_at: session.occurred_at }];
    if (window === 'recent') {
      const { data: recentSessions, error: recentSessionsError } = await supabase
        .from('sessions')
        .select('id, occurred_at')
        .eq('client_id', clientId)
        .eq('user_id', user.id)
        .lte('occurred_at', session.occurred_at)
        .order('occurred_at', { ascending: false })
        .limit(8);
      if (recentSessionsError) throw recentSessionsError;
      sourceSessions = [{id:session.id,occurred_at:session.occurred_at},...(recentSessions||[]).filter(item=>String(item.id)!==String(sessionId))];
    }

    const sourceSessionIds = sourceSessions.map(item => String(item.id));
    let transcriptQuery = supabase
      .from('zoom_transcripts')
      .select('id, original_transcript, zoom_generated_summary, source, session_ref, received_at, source_version, source_review, client_id')
      .eq('therapist_user_id', user.id)
      .eq('client_id', clientId)
      .is('deleted_at', null)
      .in('session_ref', sourceSessionIds)
      .order('received_at', { ascending: false });

    const { data: transcriptRows, error: transcriptError } = await transcriptQuery;
    if (transcriptError) throw transcriptError;

    const transcriptsBySession = new Map();
    for (const row of transcriptRows || []) {
      const ref = String(row.session_ref || '');
      if (!ref || !sourceSessionIds.includes(ref) || !sourceHasMaterial(row)) continue;
      if (ref === String(sessionId) && transcriptId && String(row.id) !== String(transcriptId)) continue;
      if (!transcriptsBySession.has(ref)) transcriptsBySession.set(ref, row);
    }

    await labelSources(supabase,user.id,[...transcriptsBySession.values()])
    const sources = [];
    for (const sourceSession of sourceSessions) {
      const ref = String(sourceSession.id);
      const row = transcriptsBySession.get(ref);
      if (!row) continue;
      sources.push({
        id: `session:${ref}`,
        sessionId: ref,
        transcriptId: row.id,
        occurredAt: sourceSession.occurred_at,
        source: row.source,
        original_transcript: row.original_transcript,
        zoom_generated_summary: row.zoom_generated_summary,
        source_version:row.source_version,source_review:row.source_review,row
      });
      if (sources.length >= (window === 'recent' ? 3 : 1)) break;
    }

    if (!sources.length || String(sources[0].sessionId) !== String(sessionId)) {
      return res.status(409).json({
        success: false,
        error: { code: 'NO_SOURCE_MATERIAL', message: 'No session transcript or Zoom summary is available yet.' }
      });
    }

    // Flagged earlier sessions must not block a separate current-session draft.
    // Exclusion means none of their content enters the model or source manifest.
    const omittedEarlierSources=[];
    const selectedSources=sources.filter((source,index)=>{
      if(index===0)return true;
      if(['needs_review','separated'].includes(source.source_review?.state) ||
         (excludeEarlierZoomNotes && !source.original_transcript?.trim())){
        omittedEarlierSources.push(source.id);
        return false;
      }
      return true;
    });
    if(req.body?.messagePeriodOnly===true)return res.status(200).json({success:true,data:{sessions:selectedSources.map(({sessionId,occurredAt})=>({sessionId,occurredAt}))}});
    // An across-session review must have more than the anchor encounter.
    // Report missing usable continuity before consuming an AI action.
    if(window==='recent'&&selectedSources.length<2)return res.status(409).json({
      success:false,error:{code:'INSUFFICIENT_CONTINUITY',message:'An across-session review needs at least two usable encounters. Prepare a session summary, or add and review an earlier transcript.'}
    });
    for(const source of selectedSources)assertSourceAvailable(source.row);
    if(sourceVersion !== undefined && selectedSources[0].source_version !== sourceVersion) {
      console.info('[Session Summary diagnostic]',{code:'SS_DISPLAYED_VERSION_CHANGED'});
      return res.status(409).json({success:false,error:{code:'SOURCE_CHANGED',diagnosticCode:'SS_DISPLAYED_VERSION_CHANGED',
        message:'The attached source changed since it was displayed. Reload the source before generating. Your saved review and existing draft have not been replaced.'}});
    }
    const generationId = randomUUID();
    const generatedAt = new Date().toISOString();
    const resourceVerification = await verifySummaryResource(summaryOptions.resource);
    const guidance = [wantsSummaryExercise(summaryOptions) ? 'Therapist requests an optional future exercise for consideration, not an intervention performed or agreed in session.' : '', therapistGuidance.trim(), refinementRequest.trim() ? 'Therapist-authorised editorial request (NOT evidence of an intervention conducted or agreed): ' + refinementRequest.trim() : ''].filter(Boolean).join('\n\n');
    const clientMessages = await readMessageSources(supabase,user.id,clientId,req.body?.messageIds);
    const completedResources = await readCompletedResourceEvidence(supabase,user.id,clientId,req.body?.resourceAssignmentIds);
    const validSourceIds = new Set(selectedSources.map(source => source.id));
    for (const source of [...clientMessages, ...completedResources]) validSourceIds.add(source.id);
    if (guidance) validSourceIds.add('therapist:guidance');
    const systemPrompt = (window === 'current' ? clientSessionSummarySystemPrompt(lens,summaryOptions) : clientAcrossSessionReviewSystemPrompt(lens,summaryOptions))
      .replace('Return JSON only with exactly two fields:','For a ready outcome, supply these clinical fields:')
      + '\nEvidence window: ' + window + '\n' + SUMMARY_OUTCOME_RULES
      + (completedResources.length ? '\n' + resourceEvidenceInstruction : '');

    const sourceBlocks=selectedSources.map((source,index)=>sourceBlock(source,{isCurrent:index===0,suppressZoomNote:excludeEarlierZoomNotes&&index>0}));
    // Fixed codes, booleans and outcome enums only. No IDs, content or hashes.
    const diagnostics={displayedSourcePinned:!!transcriptId,displayedVersionPinned:sourceVersion!==undefined,
      initialTranscriptIncluded:!!sourceBlocks[0].transcript,initialZoomNoteIncluded:!!sourceBlocks[0].zoom_note,
      initial:'not_started',initialRepairAttempted:false,retry:'not_attempted',retryRepairAttempted:false,
      retryTranscriptIncluded:false,retryZoomNoteExcluded:false,quality:'not_attempted'};
    const outcomeCode=value=>!value?'invalid_output':value.outcome==='needs_review'
      ? hardBoundary(value.review)?'primary_or_insufficient_review':'unverified_or_secondary_review':value.outcome;
    const diagnose=code=>{console.info('[Session Summary diagnostic]',{code,...diagnostics});return {diagnosticCode:code};};
    const therapistDirections = summaryTherapistDirections(therapistGuidance, refinementRequest);
    const userInput=JSON.stringify({task:window==='recent'?'Prepare an across-session review of how therapy is developing across the selected encounters.':'Prepare this encounter only.',
      ...(window === 'recent' ? { comparisonFrame: buildAcrossSessionComparison(selectedSources) } : {}),
      assignedClient:{id:clientId,name:session.clients?.display_name||''},sessionId,clientMessages,completedResources,sourceBlocks,therapistDirections,therapistGuidance:guidance,editorialPreferences:{audience:summaryOptions.audience,addition:summaryOptions.addition},
      editorialRefinement:refinementRequest.trim() ? {approvedInstruction:refinementRequest.trim(),previousDraftForComparisonOnly:previousDraft.slice(0,10000),boundary:'Neither the previous draft nor an exercise instruction is evidence of events, completed interventions or agreed homework.'} : null});

    const request = {
      standardSummary: window === 'current' && !refinementRequest.trim(),
      feature: AI_FEATURES.CLIENT_SESSION_SUMMARY,
      userId: user.id,
      promptVersion: window === 'current' ? PROMPT_VERSION : ACROSS_SESSION_REVIEW_VERSION,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userInput }
      ],
      responseFormat: summaryOutcomeResponseFormat(validSourceIds),
      temperature: 0.3,
      maxTokens: 6000,
      timeout: 60000
    };
    const runInitial=()=>runTextAI(delta ? {...request, onText: strings(fields.summary, delta)} : request);
    let transcriptOnly=false;
    const initial=await runInitial().catch(error=>{
      if(error.code!=='FREE_AI_INPUT_TOO_LARGE' || !request.standardSummary ||
         !useFullTranscriptOnly(request,sourceBlocks))throw error;
      transcriptOnly=true;
      diagnostics.initialZoomNoteIncluded=false;
      return runInitial();
    });
    let {completion,model}=initial;
    let response=completion;
    let finishReason=response.choices?.[0]?.finish_reason||null;
    const evidenceSources=selectedSources.map((source,index)=>({id:source.id,transcriptId:source.transcriptId,
      transcript:source.original_transcript||'',zoom_note:transcriptOnly || (excludeEarlierZoomNotes&&index>0)?'':(source.zoom_generated_summary||'')}));
    let structured=validateSummaryOutcome(response.choices?.[0]?.message?.content,validSourceIds,evidenceSources);
    if(!structured && finishReason==='stop'){
      diagnostics.initialRepairAttempted=true;
      // One bounded repair pass. The source/claim validator remains unchanged for ready drafts.
      console.warn('[Session Summary] Output failed source/structure validation; one repair attempt');
      try{
        const repaired=await runTextAI({
          ...request,
          messages:[...request.messages,
            {role:'assistant',content:String(response.choices?.[0]?.message?.content||'').slice(0,22000)},
            {role:'user',content:'The previous structured result did not pass strict source/format validation. Recheck the source and return a corrected result in the same schema. For a ready summary, every non-empty section must have verbatim claims with supplied source IDs. If the recording genuinely requires source review, return needs_review with precise verbatim passages from the supplied source. Do not invent evidence, omit uncertainty, or change a review outcome merely to pass validation.'}
          ]
        });
        response=repaired.completion;
        finishReason=response.choices?.[0]?.finish_reason||null;
        structured=validateSummaryOutcome(response.choices?.[0]?.message?.content,validSourceIds,evidenceSources);
      }catch(repairError){console.warn('[Session Summary] Repair attempt unavailable',repairError.code||repairError.name)}
    }
    diagnostics.initial=finishReason==='length'?'truncated':outcomeCode(structured);
    if(!structured){
      // Never log patient source text or generated content.
      console.warn('[Session Summary] Structured response rejected after validation', {finishReason,outputTokens:Number(response.usage?.completion_tokens||0)});
      return res.status(502).json({success:false,error:{
        ...diagnose('SS_INITIAL_INVALID'),
        code:finishReason==='length'?'AI_RESPONSE_TRUNCATED':'AI_RESPONSE_UNVERIFIED',
        message:finishReason==='length'
          ? 'The generated session summary was too long to complete. Your previous draft is unchanged.'
          : 'The generated summary could not be verified against its sources. No draft was saved. Retry or review the original transcript.'
      }});
    }

    if(structured.outcome==='generation_failed')return res.status(502).json({success:false,error:{code:'INVALID_AI_RESPONSE',message:'No usable summary was produced. Your previous draft is unchanged.'}});
    let usedSources=selectedSources;
    const reviewCautions=transcriptOnly?['The full transcript was used without the secondary Zoom summary to fit the request limit.']:[];
    const repeatedEvidence = structured.outcome === 'needs_review' &&
      repeatsConfirmedPrimaryEvidence(selectedSources, structured.review);
    if (structured.outcome === 'needs_review' && (!hardBoundary(structured.review) || repeatedEvidence)) {
      const remaining=cautiousSources(selectedSources,structured.review);
      if(remaining.length){
        // A secondary note is not authoritative. Try once more using only
        // remaining original transcripts and undisputed current material.
        const ids=new Set(remaining.map(item=>item.id));
        for (const source of [...clientMessages, ...completedResources]) ids.add(source.id);
        if(guidance)ids.add('therapist:guidance');
        const retryInstructions = repeatedEvidence
          ? 'The therapist already reviewed the passages that prompted the first response and confirmed the encounter. Use the remaining sources to draft only if the evidence supports it. Cite precise passages for any new contradiction.'
          : !remaining[0].original_transcript?.trim()
            ? 'The therapist confirmed the assigned encounter. The current encounter has an imported Zoom note only. Attribute details to that note, keep unsupported sections empty, and raise a new concern only when supported by precise passages. Do not attribute note wording directly to the client.'
            : 'The original transcript is present in the current source block; the secondary Zoom note has been excluded. Use that transcript as primary evidence. Respect the saved source clarification and exact confirmedPrimaryPassages, which are review context, not new clinical facts. Ordinary topic changes, transcription uncertainty or multiple speakers alone do not establish mixed encounters. Draft only what the transcript supports, leaving unsupported sections empty. A genuinely new contradictory primary passage still requires needs_review with a precise verbatim transcript quote. Do not request an original transcript that is already supplied.';
        try{
          const retryBlocks=remaining.map((source,index)=>sourceBlock(source,{isCurrent:index===0,suppressZoomNote:!!source.original_transcript?.trim()}));
          diagnostics.retryTranscriptIncluded=!!retryBlocks[0].transcript;
          diagnostics.retryZoomNoteExcluded=!!retryBlocks[0].transcript&&!retryBlocks[0].zoom_note;
          const retryRequest={...request,promptVersion:request.promptVersion+'/source-retry',responseFormat:summaryOutcomeResponseFormat(ids),messages:[
            {role:'system',content:systemPrompt+'\n'+retryInstructions},
            {role:'user',content:JSON.stringify({task:'Prepare a cautious editable draft from this client’s remaining evidence only.',...(window === 'recent' ? {comparisonFrame:buildAcrossSessionComparison(remaining)} : {}),assignedClient:{id:clientId,name:session.clients?.display_name||''},sessionId,clientMessages,completedResources,therapistDirections,sourceBlocks:retryBlocks,therapistGuidance:guidance})}
          ]};
          let attempt=await runTextAI(retryRequest);
          const evidence=remaining.map(source=>({id:source.id,transcriptId:source.transcriptId,transcript:source.original_transcript||'',zoom_note:source.original_transcript?.trim()?'':(source.zoom_generated_summary||'')}));
          let checked=validateSummaryOutcome(attempt.completion.choices?.[0]?.message?.content,ids,evidence);
          if(!checked && attempt.completion.choices?.[0]?.finish_reason==='stop') {
            diagnostics.retry='repair_attempted';
            diagnostics.retryRepairAttempted=true;
            attempt=await runTextAI({...retryRequest,promptVersion:request.promptVersion+'/source-retry-repair',messages:[...retryRequest.messages,
              {role:'assistant',content:String(attempt.completion.choices?.[0]?.message?.content||'').slice(0,22000)},
              {role:'user',content:'The result failed the strict output contract. Repair its JSON sections and grounded claims using only the same supplied evidence. Do not invent or weaken evidence. A genuinely new contradictory primary passage still requires needs_review with precise verbatim quotes.'}]});
            checked=validateSummaryOutcome(attempt.completion.choices?.[0]?.message?.content,ids,evidence);
          }
          diagnostics.retry=attempt.completion.choices?.[0]?.finish_reason==='length'?'truncated':outcomeCode(checked);
          if(diagnostics.retry==='truncated')checked=null;
          if(checked?.outcome==='ready'){
            structured=checked;usedSources=remaining;completion=attempt.completion;model=attempt.model;
            reviewCautions.push(repeatedEvidence
              ? 'Drafted from the remaining evidence after the therapist confirmed the reviewed encounter. Review this editable draft before approval.'
              : !remaining[0].original_transcript?.trim()
                ? 'This encounter uses a therapist-confirmed imported Zoom note. Review its accuracy before approving the draft.'
                : 'A conflicting Zoom-generated note was excluded. Confirm the client identity and review this editable draft before approval.');
          }else if(checked?.outcome==='needs_review'){
            structured=checked;usedSources=remaining;
          }
        }catch{diagnostics.retry='unavailable';}
      }
    }
    let qualityReview={policyVersion:SUMMARY_POLICY_VERSION,kind:'mechanical_editorial_checks',revisionAttempted:false,warnings:[]};
    if(structured.outcome==='ready') {
      const qualityIds=new Set(usedSources.map(source=>source.id));
      for (const source of [...clientMessages, ...completedResources]) qualityIds.add(source.id);
      if(guidance)qualityIds.add('therapist:guidance');
      const qualityInput=JSON.parse(userInput);
      if (window === 'recent') qualityInput.comparisonFrame = buildAcrossSessionComparison(usedSources);
      qualityInput.sourceBlocks=usedSources.map((source,index)=>sourceBlock(source,{isCurrent:index===0,suppressZoomNote:(reviewCautions.length>0&&!!source.original_transcript?.trim())||(excludeEarlierZoomNotes&&index>0)}));
      // Verify transcript quotes against the original text so saved line offsets
      // remain identical even when prompt serialization trims outer whitespace.
      const qualityEvidence=qualityInput.sourceBlocks.map((block,index)=>({id:block.id,transcriptId:usedSources[index].transcriptId,
        transcript:block.transcript?(usedSources[index].original_transcript||''):'',zoom_note:block.zoom_note}));
      let reviewed;
      try {
        reviewed=await reviewSummaryDraft({request:{...request,responseFormat:summaryOutcomeResponseFormat(qualityIds),messages:[{role:'system',content:systemPrompt},{role:'user',content:JSON.stringify(qualityInput)}]},completion,model,structured,validSourceIds:qualityIds,evidenceSources:qualityEvidence,reviewedSources:usedSources,summaryOptions,instructionRequirements,lens});
      } catch(error) {
        diagnostics.quality='blocked';
        error.diagnosticCode=diagnose('SS_EDITORIAL_BLOCKED').diagnosticCode;
        throw error;
      }
      structured=reviewed.structured;completion=reviewed.completion;model=reviewed.model;qualityReview=reviewed.qualityReview;
      diagnostics.quality=qualityReview.sourceReviewDecision||outcomeCode(structured);
    }
    await assertSourcesUnchanged(supabase,user.id,usedSources.map(source=>source.row));
    if(structured.outcome==='needs_review'){
      if (repeatsConfirmedPrimaryEvidence(usedSources, structured.review)) {
        return res.status(502).json({success:false,error:{
          code:'AI_RESPONSE_UNVERIFIED',
          ...diagnose('SS_CONFIRMED_PASSAGES_REPEATED'),
          message:'Your source review is saved. Helios could not verify a new summary from this material. Your earlier draft is unchanged.'
        }});
      }
      if (window === 'current' && selectedSources[0].source_review?.state === 'confirmed' && !hardBoundary(structured.review)) {
        return res.status(502).json({success:false,error:{
          code:'AI_RESPONSE_UNVERIFIED',
          ...diagnose(diagnostics.retry==='unavailable'?'SS_RETRY_UNAVAILABLE':diagnostics.retry==='invalid_output'?'SS_RETRY_INVALID':diagnostics.retry==='truncated'?'SS_RETRY_TRUNCATED':diagnostics.retry==='generation_failed'?'SS_RETRY_GENERATION_FAILED':diagnostics.quality==='unresolved_boundary'?'SS_EDITORIAL_REVIEW_UNVERIFIED':'SS_RETRY_REVIEW_UNVERIFIED'),
          message:selectedSources[0].original_transcript?.trim()
            ? 'Your source review is saved and the original transcript is attached. Helios could not verify a draft from that transcript. Your existing draft is unchanged. Retry generation; if it still fails, contact support with the diagnostic code or document the encounter in the Clinical Record tab.'
            : 'Your source review is saved. This encounter has an imported Zoom note but no original transcript. Helios could not verify a draft from that note. Your existing draft is unchanged. Add the original transcript if available, retry, or document the encounter in the Clinical Record tab.'
        }});
      }
      const reviews=[];
      diagnose('SS_SOURCE_REVIEW_REQUIRED');
      if(verifiedPrimaryConflict(structured.review)){
        for(const source of usedSources.filter(item=>structured.review.evidence.some(e=>e.sourceId===item.id&&e.verified&&['transcript','session_capture'].includes(e.sourceType)))){
          reviews.push(await flagSourceReview(supabase,user.id,source.row,{...structured.review,evidence:structured.review.evidence.filter(e=>e.sourceId===source.id&&e.verified&&['transcript','session_capture'].includes(e.sourceType))}));
        }
      }else{
        // Unverified model quotations and secondary-only notes cannot lock sources.
        for(const source of usedSources)reviews.push({transcriptId:source.transcriptId,sessionId:source.sessionId,sourceVersion:source.source_version,state:'unreviewed'});
      }
      const message = verifiedPrimaryConflict(structured.review)
        ? structured.review.message
        : window === 'recent'
          ? 'Review the assigned source or try drafting from this encounter alone.'
          : 'Review the assigned encounter before preparing a summary.';
      return res.status(200).json({success:true,data:{outcome:'needs_review',review:{...structured.review,sources:reviews,message}}});
    }
    const body = renderClientSessionSummary(structured.sections, lens, window === 'current' ? 'session_summary' : 'across_session_review') + resourceAppendix(summaryOptions.resource,resourceVerification);
    diagnose('SS_READY');
    const sourceManifest = usedSources.map(source => ({
      id: source.id,
      sessionId: source.sessionId,
      transcriptId: source.transcriptId,
      kind: 'zoom_transcript',
      sourceVersion:source.source_version,
      source: source.source,
      occurredAt: source.occurredAt,
      hasTranscript: Boolean(source.original_transcript),
      hasZoomSummary: Boolean(source.zoom_generated_summary) && !(reviewCautions.length>0 && !!source.original_transcript?.trim()) && !(excludeEarlierZoomNotes && source.sessionId!==String(sessionId)),
      ...(reviewCautions.length && source.original_transcript?.trim()?{excludedZoomNote:true}:{})
    }));
    sourceManifest.push(...messageManifest(clientMessages), ...resourceEvidenceManifest(completedResources));
    if (guidance) {
      sourceManifest.push({ id: 'therapist:guidance', kind: 'therapist_guidance' });
    }

    return res.status(200).json({
      success: true,
      data: {
        outcome:'ready',
        generationId,
        generatedAt,
        draft: { body, sections: structured.sections },
        claims: structured.claims,
        sources: sourceManifest,
        lens,
        window,
        reviewCautions:[...reviewCautions,...(omittedEarlierSources.length?['Earlier flagged or note-only continuity sources were excluded.']:[]),...(excludeEarlierZoomNotes&&window==='recent'?['Earlier Zoom notes excluded by therapist choice.']:[])],
        sessionCount: usedSources.length,
        promptVersion: window === 'current' ? PROMPT_VERSION : ACROSS_SESSION_REVIEW_VERSION,
        summaryOptions, resourceSelection:summaryOptions.resource?{...summaryOptions.resource,verification:resourceVerification}:null, qualityReview,
        model,
        usage: {
          inputTokens: Number(completion.usage?.prompt_tokens || 0),
          outputTokens: Number(completion.usage?.completion_tokens || 0),
          totalTokens: Number(completion.usage?.total_tokens || 0)
        }
      }
    });
  } catch (error) {
    if(['INVALID_MESSAGES','INVALID_SUMMARY_OPTIONS','RESOURCE_NOT_VERIFIED','SUMMARY_ADDITION_NOT_VERIFIED'].includes(error.code))return res.status(error.status||422).json({success:false,error:{code:error.code,message:error.message,...(error.diagnosticCode?{diagnosticCode:error.diagnosticCode}:{})}});
    if(error.code==='SOURCE_REVIEW_REQUIRED')return res.status(200).json({success:true,data:{outcome:'needs_review',review:{message:error.message,sources:error.review?[error.review]:[]}}});
    if(error.code==='SOURCE_CHANGED')return res.status(409).json({success:false,error:{code:error.code,message:'The source changed during generation. Reload before retrying. Your previous draft is unchanged.'}});
    if(error.code==='FREE_AI_INPUT_TOO_LARGE')return res.status(413).json({success:false,error:{
      code:error.code,message:'This request exceeds the AI size limit. Remove optional material or write or dictate your record. Your transcript is unchanged.'
    }});
    console.error('[Session Summary] Error:', error.code||error.name);

    if (error.name === 'APITimeoutError' || error.status === 408 || error.code === 'ETIMEDOUT') {
      return res.status(504).json({
        success: false,
        error: {
          code: 'TIMEOUT',
          message: 'Session summary generation is temporarily unavailable.'
        }
      });
    }

    const status = error.status || 500;
    return res.status(status).json({
      success: false,
      error: {
        code: error.code || 'INTERNAL_SERVER_ERROR',
        message: 'Session summary generation is temporarily unavailable.'
      }
    });
  }
}


