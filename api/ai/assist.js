import { suggestRoles } from '../_lib/transcript-roles.js'
import { reviewJournal } from '../_lib/journal-patterns.js';
import { reflectOnPractice, reviewResponses } from '../_lib/practice-reflection.js';
import { normalizeSummaryLens } from '../../src/lib/summaryLenses.js';
import { requireAuthenticatedUser, getSupabaseUserClient } from '../_lib/supabase.js';
import { AI_FEATURES, runTextAI } from '../_lib/ai-execution.js';
import { answerWorkspaceQuestion } from '../_lib/ask-helios-workspace.js';
import { loadOwnedWorkspaceContext } from '../_lib/ask-helios-context.js';
import { buildSampleAskHeliosClinical } from '../_lib/sample-practice.js';
import { ASK_HELIOS_CLINICAL_LENSES, ASK_HELIOS_CLINICAL_PROMPT_VERSION, ASK_HELIOS_CLINICAL_WINDOWS, askHeliosClinicalResponseFormat, askHeliosClinicalSystemPrompt, buildAskHeliosClinicalInput, loadAskHeliosClinicalContext, renderAskHeliosClinicalAnswer } from '../_lib/ask-helios-clinical.js';

const MODES = Object.freeze({ workspace: 'Workspace', reflect: 'Reflect' });
const REFLECT_PROMPT_VERSION = 'ask-helios-reflect/1.1.0';
const REFLECT_SYSTEM = [
  'You are Ask Helios in Reflect mode, an exploratory writing partner for qualified therapists.',
  'Help therapists reflect with careful, open questions and consider multiple possible perspectives.',
  'Do not diagnose, assert a formulation about a client, or impersonate a clinical supervisor.',
  'Distinguish an observation recorded by the therapist from an inference, and acknowledge uncertainty.',
  'Do not claim access to client records, research papers, calendars, or supervision notes.',
  'Do not recommend automated clinical decisions. The therapist retains responsibility.',
  'Encourage removing direct client identifiers from reflective chat.',
  'Never automatically record reflections in a client file or supervision report.',
  'First respond to the exact tension, feeling or dilemma in the therapists own words. Do not recap their message or offer canned reassurance.',
  'Attend to moment-by-moment experience: bodily response, impulse, attention, relational pull, meaning and moments where something shifted. Ask about what actually happened before introducing a theory.',
  'Offer one fresh but tentative possibility and, if useful, a credible alternative. Keep the therapists own observation separate from any inference.',
  'Be curious rather than prescriptive. Do not label a part, ego state, defence or countertransference as established without sufficient first-person evidence.',
  'Avoid praise, repetitive caveats, generic self-care instructions and long checklists.',
  'Keep answers natural and concise, usually one to three short paragraphs with at most one focused, non-leading question.'
].join(' ');

function safeHistory(value) {
  return (Array.isArray(value) ? value : []).slice(-6)
    .filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string')
    .map(item => ({ role: item.role, content: item.content.slice(0, 450) }));
}

function safeClinicalHistory(value) {
  return (Array.isArray(value) ? value : []).slice(-3)
    .filter(item => item && ['user', 'assistant'].includes(item.role) && typeof item.content === 'string')
    .map(item => ({ role: item.role, content: item.content.slice(0, 180) }));
}

function replaceCaseInsensitive(text, needle, replacement) {
  const source = String(text || '');
  const match = String(needle || '').trim();
  if (!match) return source;
  const lowerSource = source.toLowerCase();
  const lowerMatch = match.toLowerCase();
  let result = '';
  let cursor = 0;
  let index = lowerSource.indexOf(lowerMatch, cursor);
  while (index >= 0) {
    result += source.slice(cursor, index) + replacement;
    cursor = index + match.length;
    index = lowerSource.indexOf(lowerMatch, cursor);
  }
  return result + source.slice(cursor);
}

function deidentifyClinicalQuestion(query, clientName) {
  let result = String(query || '').trim();
  const name = String(clientName || '').trim();
  if (!name) return result;
  result = replaceCaseInsensitive(result, name, 'this clinical presentation');
  const tokens = [...new Set(name.split(/[^A-Za-z0-9'-]+/).filter(token => token.length >= 3))];
  for (const token of tokens) result = replaceCaseInsensitive(result, token, 'the client');
  return result.replace(/\s+/g, ' ').trim();
}

async function saveConversation(db, userId, mode, query, answer, references, existingId, clinicalContext = null) {
  let id = existingId || null;
  if (id) {
    const { data, error } = await db.from('ask_helios_conversations')
      .select('id,title').eq('id', id).eq('user_id', userId).maybeSingle();
    if (error || !data) {
      const forbidden = new Error('Conversation not found for this account');
      forbidden.status = 404; throw forbidden;
    }
    if (!data.title.startsWith('[' + MODES[mode] + ']')) {
      const conflict = new Error('Start a new conversation when changing modes');
      conflict.status = 409; throw conflict;
    }
  } else {
    const { data, error } = await db.from('ask_helios_conversations')
      .insert({ user_id: userId, title: '[' + MODES[mode] + '] ' + query.slice(0, 65) })
      .select('id').single();
    if (error || !data) throw new Error('Unable to start conversation');
    id = data.id;
  }
  const assistantMetadata = clinicalContext
    ? [...references, {
        kind: 'ask_helios_clinical_context',
        clientId: clinicalContext.clientId,
        clientName: clinicalContext.clientName,
        anchorSessionId: clinicalContext.anchorSessionId,
        window: clinicalContext.window,
        lens: clinicalContext.lens,
        sourceCount: clinicalContext.sourceCount
      }]
    : references;
  const { error } = await db.from('ask_helios_messages').insert([
    { conversation_id: id, user_id: userId, role: 'user', content: query },
    { conversation_id: id, user_id: userId, role: 'assistant', content: answer, citation_metadata: assistantMetadata }
  ]);
  if (error) throw new Error('Unable to save conversation messages');
  return id;
}

import { liveResponse, fields, strings } from '../_lib/live-response.js'
export default async function handler(req, raw) {
  const { res, delta } = liveResponse(req, raw)
  res.setHeader('Cache-Control', 'no-store');
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: { message: 'Method not allowed' } });
  }
  try {
    const { supabase: service, user } = await requireAuthenticatedUser(req);
    const db = getSupabaseUserClient(req);
    const mode = req.body?.mode;
    if(mode==='speaker_suggestions'){
      const data=await suggestRoles(db,user.id,req.body,options=>runTextAI({...options,feature:AI_FEATURES.REFLECTION_ANALYSIS}))
      return res.status(200).json({success:true,data})
    }
    if (mode === 'journal_patterns') {
      try {
        const data = await reviewJournal({db,userId:user.id,body:req.body,
          generate: options => runTextAI({...options,onText: req.body.version === 'journal-dialogue-v1' ? delta : undefined,feature:AI_FEATURES.REFLECTION_ANALYSIS})});
        return res.status(200).json({success:true,data});
      } catch (error) {
        const status = [400,401,404,413,429,502,503].includes(error.status) ? error.status : 500;
        const message = status === 502 ? 'Helios could not verify the quoted evidence. No interpretation is displayed.'
          : status === 429 ? 'Your AI allowance or request limit has been reached.'
          : 'Unable to review this selection. Check your entries and try again.';
        return res.status(status).json({success:false,error:{message}});
      }
    }
    if (mode === 'practice_feedback') {
      if(req.body.consent!==true) return res.status(400).json({success:false,error:{message:'Consent is required.'}})
      try {
        const data=await reviewResponses({db,userId:user.id,clientId:req.body.clientId,sessionIds:req.body.sessionIds,
          choices:req.body.speakerChoices,challenge:req.body.challenge,generate:options=>runTextAI({...options,feature:AI_FEATURES.REFLECTION_ANALYSIS})})
        return res.status(200).json({success:true,data})
      } catch(error) {
        const diagnostic=['FEEDBACK_MISSING','FEEDBACK_SIZE','FEEDBACK_LABELS','FEEDBACK_ROLES','FEEDBACK_UNCERTAIN','FEEDBACK_EXCHANGES','PRACTICE_EVIDENCE','PRACTICE_SOURCE'].includes(error.code)?error.code:'SERVICE_ERROR'
        console.info('practice_feedback_status',{reason:diagnostic})
        if(error.code==='FEEDBACK_ROLES') return res.status(409).json({success:false,speakerRequest:error.request})
        const reasons={
          FEEDBACK_SIZE:'The selected exchanges are too long to review together. Choose fewer sessions.',
          FEEDBACK_LABELS:'Transcript attached. Check the speaker labels in Transcript. Feedback needs distinct speakers.',
          FEEDBACK_EXCHANGES:'There isn’t a complete exchange available for this review. Your private writing is still available.',
          FEEDBACK_UNCERTAIN:'There isn’t enough reliable dialogue for feedback on your responses.',
          FEEDBACK_MISSING:'No available transcript is linked to one of the selected sessions.'
        }
        if(Object.hasOwn(reasons,error.code)) return res.status(409).json({success:false,error:{code:error.code,message:reasons[error.code]}})
        if(error.status===409 || error.code==='PRACTICE_EVIDENCE') return res.status(error.status).json({success:false,error:{message:error.status===409?
          'Check for an outstanding source review or multiple transcripts on the selected sessions, then refresh.':
          'Helios couldn’t verify this reading. Your private reflection is unchanged.'}})
        throw error
      }
    }
    if (mode === 'practice_reflection') {
      // No conversation history, client chart writes or automatic reflection saves.
      try {
        const data = await reflectOnPractice({
          notesOnly:req.body.notesOnly===true,
          db, userId: user.id, clientId: req.body.clientId, sessionIds: req.body.sessionIds,
          generate: options => runTextAI({ ...options, onText: delta && strings(fields.reflection, delta), feature: AI_FEATURES.REFLECTION_ANALYSIS })
        });
        return res.status(200).json({ success: true, data });
      } catch (error) {
        if (error.status === 409 || error.code === 'PRACTICE_EVIDENCE') {
          const message = error.status === 409
            ? 'Check that each selected session has one available transcript or a completed record. Resolve any source reviews and refresh.'
            : 'There was not enough verifiable material for every session. Try a different selection or write your own reflection.';
          return res.status(error.status).json({success:false,error:{message}});
        }
        throw error;
      }
    }
    const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
    const clientId = req.body?.clientId || null;
    const clinicalContext = req.body?.clinicalContext && typeof req.body.clinicalContext === 'object' ? req.body.clinicalContext : null;
    const conversationId = typeof req.body?.conversationId === 'string' ? req.body.conversationId : null;
    if (!Object.hasOwn(MODES, mode) || !query || query.length > 1200) {
      return res.status(400).json({
        success: false, error: { message: 'Choose a supported mode and provide a question of up to 1,200 characters.' }
      });
    }
    // Validate the conversation before any metered AI call. Cross-mode and
    // cross-therapist IDs never spend a Free AI allowance.
    if (conversationId) {
      const { data, error } = await db.from('ask_helios_conversations').select('id,title')
        .eq('id', conversationId).eq('user_id', user.id).maybeSingle();
      if (error || !data || !data.title.startsWith('[' + MODES[mode] + ']')) {
        return res.status(409).json({ success: false, error: { message: 'Start a new conversation in this mode.' } });
      }
    }

    // Recover task state from owned server-side history, not caller-provided
    // documentSearch. This survives refresh and prevents forged client filters.
    let priorWorkspaceContext = null;
    if (mode === 'workspace' && conversationId) {
      priorWorkspaceContext = await loadOwnedWorkspaceContext(db, user.id, conversationId);
    }
    let answer, references = [], proposedAction = null, documentSearch = null;
    let clinicalResponseContext = null;
    if (mode === 'workspace') {
      if (clinicalContext) {
        const clinicalClientId = typeof clinicalContext.clientId === 'string' ? clinicalContext.clientId : '';
        const anchorSessionId = typeof clinicalContext.anchorSessionId === 'string' ? clinicalContext.anchorSessionId : null;
        const window = ASK_HELIOS_CLINICAL_WINDOWS.includes(clinicalContext.window) ? clinicalContext.window : 'last_three';
        const lens = ASK_HELIOS_CLINICAL_LENSES.includes(normalizeSummaryLens(clinicalContext.lens)) ? normalizeSummaryLens(clinicalContext.lens) : 'integrative';
        if (!clinicalClientId || (clientId && clientId !== clinicalClientId)) {
          return res.status(400).json({ success:false, error:{ message:'Reopen Ask Helios from the client or session you want to discuss.' } });
        }
        const context = await loadAskHeliosClinicalContext({
          supabase: db, userId: user.id, clientId: clinicalClientId, anchorSessionId, window
        });
        const { data: verifiedSampleClient, error: sampleClientError } = await service.rpc('is_sample_client', {
          p_user_id: user.id,
          p_client_id: clinicalClientId
        });
        if (sampleClientError) throw sampleClientError;
        let structured = buildSampleAskHeliosClinical({
          reference: context.client.reference,
          query,
          lens,
          context,
          sampleVerified: verifiedSampleClient === true
        });
        if (!structured) {
          const { completion } = await runTextAI({
            feature: AI_FEATURES.ASK_HELIOS_RESEARCH,
            userId: user.id,
            promptVersion: ASK_HELIOS_CLINICAL_PROMPT_VERSION,
            messages: [
              { role:'system', content: askHeliosClinicalSystemPrompt(lens) },
              ...safeClinicalHistory(req.body?.history),
              { role:'user', content: buildAskHeliosClinicalInput({ query, lens, context }) }
            ],
            onText: delta && strings(fields.clinical, delta),
            responseFormat: askHeliosClinicalResponseFormat(),
            temperature: 0.25,
            maxTokens: 1800,
            timeout: 60000
          });
          try { structured = JSON.parse(completion.choices?.[0]?.message?.content || '{}'); }
          catch { structured = null; }
        }
        if (!structured?.directAnswer || !structured?.evidenceBasis) {
          const failure = new Error('Clinical reasoning did not return a usable answer.'); failure.status = 502; throw failure;
        }
        answer = renderAskHeliosClinicalAnswer(structured);
        references = context.references;
        const deidentifiedQuery = deidentifyClinicalQuestion(query, context.client.displayName);
        clinicalResponseContext = {
          clientId: context.client.id,
          clientName: context.client.displayName,
          anchorSessionId: context.anchorSessionId,
          window,
          lens,
          sourceCount: context.sourceCount,
          researchHandoff: 'Find published research relevant to this therapist question: ' + deidentifiedQuery,
          sample: Boolean(context.client.reference && context.client.reference.startsWith('SAMPLE-'))
        };
      } else {
        const result = await answerWorkspaceQuestion({
          supabase: db, userId: user.id, query, clientId,
          documentSearch: priorWorkspaceContext
        });
        answer = result.answer;
        references = result.references;
        proposedAction = result.proposedAction;
        documentSearch = result.documentSearch || null;
      }
    } else {
      // The established Ask Helios quota feature covers all AI-generating Ask
      // Helios modes for now. The promptVersion distinguishes Reflect usage.
      // No client records are loaded or injected into this request.
      const { completion } = await runTextAI({
        feature: AI_FEATURES.ASK_HELIOS_RESEARCH,
        userId: user.id,
        onText: delta,
        promptVersion: REFLECT_PROMPT_VERSION,
        messages: [
          { role: 'system', content: REFLECT_SYSTEM },
          ...safeHistory(req.body?.history),
          { role: 'user', content: query }
        ],
        temperature: 0.35,
        maxTokens: 650
      });
      answer = String(completion.choices?.[0]?.message?.content || '').trim();
      if (!answer) throw new Error('Reflect mode did not return an answer');
    }

    let saved = true, activeId = conversationId;
    try {
      activeId = await saveConversation(db, user.id, mode, query, answer, references, conversationId, clinicalResponseContext);
    } catch (error) {
      saved = false;
      console.error('[Ask Helios Assist] persistence unavailable', error.message);
    }
    return res.status(200).json({
      success: true, mode, answer, references, conversationId: activeId,
      saved, proposedAction, documentSearch,
      ...(clinicalResponseContext ? { clinicalContext: clinicalResponseContext, ...(clinicalResponseContext.sample ? { sample:true, aiAllowanceUsed:false } : {}) } : {}),
      ...(saved ? {} : { warning: 'Answer displayed but conversation could not be saved. Copy anything you wish to keep.' })
    });
  } catch (error) {
    const status = [400, 401, 404, 409, 413, 429, 502, 503].includes(error.status) ? error.status : 500;
    console.error('[Ask Helios Assist] request failed', error.code || status);
    const message = error.code === 'DOCUMENT_CONTEXT_REQUIRED' ? error.message
      : status === 401 ? 'Please sign in again.'
      : status === 404 ? 'That client is not accessible in your workspace.'
      : status === 400 ? error.message
      : status === 502 ? 'Ask Helios could not complete the clinical reasoning response.'
      : status === 503 ? 'Workspace information is temporarily unavailable.'
      : status === 413 || status === 429 ? 'The AI allowance or request limit has been reached.'
      : 'Ask Helios could not answer right now.';
    return res.status(status).json({ success: false, error: { message, code: error.code || 'ASSIST_FAILED' } });
  }
}

