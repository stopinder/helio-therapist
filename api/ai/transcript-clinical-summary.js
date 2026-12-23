import {speakerStates,verifiedRoles,roleTextForAI} from '../_lib/transcript-roles.js'
import { requireAuthenticatedUser } from '../_lib/supabase.js';
import { AI_FEATURES, runTextAI } from '../_lib/ai-execution.js';
import { sampleCaptureDraftForTranscript } from '../_lib/sample-practice.js';
import {
  applySpeakerIdentities,
  buildClinicalSummaryInput,
  buildClinicalSummaryMergeInput,
  clinicalSummaryMergeSystemPrompt,
  clinicalSummarySystemPrompt,
  CLINICAL_SUMMARY_PROMPT_VERSION,
  splitClinicalSummaryTranscript,
  validateClinicalSummaryResponse
} from '../_lib/ai-clinical-summary.js';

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
    const bodyKeys = Object.keys(req.body || {});
    if (bodyKeys.some(key => !['transcriptId', 'speakerIdentities', 'therapistGuidance', 'dismissedFields'].includes(key))) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_REQUEST', message: 'Invalid request body' } });
    }

    const { transcriptId, speakerIdentities = {}, therapistGuidance = '', dismissedFields = [] } = req.body;
    if (!transcriptId || typeof transcriptId !== 'string' || !/^[0-9a-f-]{36}$/i.test(transcriptId)) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_TRANSCRIPT_ID', message: 'Invalid transcript ID format' } });
    }
    const identities = Object.entries(speakerIdentities || {});
    const allowedIdentities = new Set(['Therapist', 'Client', 'Other participant']);
    if (!speakerIdentities || typeof speakerIdentities !== 'object' || Array.isArray(speakerIdentities) || identities.length > 20 || identities.some(([label, identity]) => !label.trim() || label.length > 80 || !allowedIdentities.has(identity))) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_SPEAKER_IDENTITIES', message: 'Confirm the speaker identities before preparing the session capture.' } });
    }
    if (typeof therapistGuidance !== 'string' || therapistGuidance.length > 20000 || !Array.isArray(dismissedFields) || dismissedFields.some(key => typeof key !== 'string')) {
      return res.status(400).json({ success: false, error: { code: 'INVALID_REVIEW_INPUT', message: 'The Session Capture review input is invalid.' } });
    }

    const { data: transcript, error: transcriptError } = await supabase
      .from('zoom_transcripts')
      .select('id, source_version, original_transcript, requested_lens, client_id, session_ref, review_choices_saved_at, source, zoom_note_id')
      .eq('id', transcriptId)
      .eq('therapist_user_id', user.id)
      .maybeSingle();
    if (transcriptError) throw transcriptError;
    if (!transcript) return res.status(404).json({ success: false, error: { code: 'TRANSCRIPT_NOT_FOUND', message: 'Transcript not found or access denied' } });
    if (!transcript.client_id || !transcript.session_ref) {
      return res.status(409).json({ success: false, error: { code: 'TRANSCRIPT_NOT_LINKED', message: 'Link this transcript to a client and session before preparing a draft.' } });
    }

    const { data: session, error: sessionError } = await supabase
      .from('sessions')
      .select('id, client_id, user_id, status, notes')
      .eq('id', transcript.session_ref)
      .eq('client_id', transcript.client_id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (sessionError) throw sessionError;
    if (!session) return res.status(409).json({ success: false, error: { code: 'SESSION_NOT_AVAILABLE', message: 'Link this transcript to a current session before preparing a draft.' } });
    if (session.status === 'completed') {
      return res.status(409).json({ success: false, error: { code: 'CLINICAL_RECORD_ALREADY_APPROVED', message: 'This session already has an approved Clinical Record.' } });
    }

    const { data: verifiedSampleClient, error: sampleClientError } = await supabase.rpc('is_sample_client', {
      p_user_id: user.id,
      p_client_id: transcript.client_id
    });
    if (sampleClientError) throw sampleClientError;
    const sampleDraft = sampleCaptureDraftForTranscript(transcript, { sampleVerified: verifiedSampleClient === true });
    if (sampleDraft) {
      const draft = { ...sampleDraft };
      if (therapistGuidance.trim()) {
        draft.sessionThemes = [draft.sessionThemes, `Therapist guidance for this synthetic review: ${therapistGuidance.trim().slice(0, 240)}`].filter(Boolean).join(' ');
      }
      for (const key of dismissedFields) if (Object.hasOwn(draft, key)) draft[key] = '';
      return res.status(200).json({
        success: true,
        data: {
          draft,
          promptVersion: 'sample-practice-session-capture-v1',
          sample: true,
          aiAllowanceUsed: false
        }
      });
    }

    const state=(await speakerStates(supabase,user.id,[transcript]))[transcript.id]
    const promptTranscript = roleTextForAI(transcript.original_transcript,{...speakerIdentities,...verifiedRoles(state)});
    const chunks = splitClinicalSummaryTranscript(promptTranscript);
    const onText = delta && strings(fields.capture.filter(key => !dismissedFields.includes(key)), delta);
    const partialDrafts = [];
    for (const chunk of chunks) {
      const { completion } = await runTextAI({
        feature: AI_FEATURES.TRANSCRIPT_CLINICAL_SUMMARY,
        userId: user.id,
        promptVersion: CLINICAL_SUMMARY_PROMPT_VERSION,
        messages: [
          { role: 'system', content: clinicalSummarySystemPrompt },
          { role: 'user', content: buildClinicalSummaryInput(chunk, { therapistGuidance, dismissedFields }) }
        ],
        responseFormat: { type: 'json_object' },
        onText: chunks.length === 1 ? onText : undefined,
        temperature: 0.2,
        maxTokens: 1400
      });
      const partialDraft = validateClinicalSummaryResponse(completion.choices?.[0]?.message?.content);
      if (!partialDraft) return res.status(502).json({ success: false, error: { code: 'INVALID_AI_RESPONSE', message: 'Session capture is temporarily unavailable.' } });
      partialDrafts.push(partialDraft);
    }

    let draft = partialDrafts[0];
    if (partialDrafts.length > 1) {
      const { completion } = await runTextAI({
        feature: AI_FEATURES.TRANSCRIPT_CLINICAL_SUMMARY,
        userId: user.id,
        promptVersion: CLINICAL_SUMMARY_PROMPT_VERSION,
        messages: [
          { role: 'system', content: clinicalSummaryMergeSystemPrompt },
          { role: 'user', content: buildClinicalSummaryMergeInput(partialDrafts) }
        ],
        responseFormat: { type: 'json_object' },
        onText,
        temperature: 0.1,
        maxTokens: 1800
      });
      draft = validateClinicalSummaryResponse(completion.choices?.[0]?.message?.content);
      if (!draft) return res.status(502).json({ success: false, error: { code: 'INVALID_AI_RESPONSE', message: 'Session capture is temporarily unavailable.' } });
    }

    for (const key of dismissedFields) if (Object.hasOwn(draft, key)) draft[key] = '';
    return res.status(200).json({ success: true, data: { draft, promptVersion: CLINICAL_SUMMARY_PROMPT_VERSION } });
  } catch (error) {
    if (error.code === 'TRANSCRIPT_TOO_SHORT') {
      return res.status(error.status || 422).json({ success: false, error: { code: error.code, message: error.message } });
    }
    if (error.name === 'OpenAIConnectionTimeoutError' || error.status === 504) {
      return res.status(504).json({ success: false, error: { code: 'GATEWAY_TIMEOUT', message: 'Clinical summary drafting is temporarily unavailable. Nothing has been saved.' } });
    }
    if (error.code === 'AI_PROVIDER_NOT_CONFIGURED') {
      return res.status(503).json({ success: false, error: { code: 'SERVICE_UNAVAILABLE', message: 'Clinical summary drafting is temporarily unavailable.' } });
    }
    console.error('[Transcript Clinical Summary] Error:', error.message);
    const status = error.status || 500;
    return res.status(status).json({ success: false, error: { code: status === 401 ? 'UNAUTHORIZED' : (error.code || 'INTERNAL_SERVER_ERROR'), message: status === 401 ? 'Please sign in again.' : 'Clinical summary drafting is temporarily unavailable. Nothing has been saved.' } });
  }
}

