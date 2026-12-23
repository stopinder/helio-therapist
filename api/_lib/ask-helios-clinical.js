import {labelSources} from './transcript-roles.js'
import { SUMMARY_LENS_IDS } from '../../src/lib/summaryLenses.js';
import { clientSessionSummaryLensRule } from './ai-client-session-summary.js';

export const ASK_HELIOS_CLINICAL_PROMPT_VERSION = 'ask-helios-clinical/2.4.0';
export const ASK_HELIOS_CLINICAL_WINDOWS = Object.freeze(['current','last_three','last_five','history']);
export const ASK_HELIOS_CLINICAL_LENSES = SUMMARY_LENS_IDS;

const MAX_CONTEXT_CHARS = 2800;
const SAFE_CARE_KINDS = new Set(['current_focus','shared_understanding','trying','change_noticed','learning','themes','interventions','outcomes']);

function clean(value, max = 1000) {
  const text = String(value ?? '').replace(/\s+/g, ' ').trim();
  return text.length > max ? text.slice(0, Math.max(0, max - 1)) + '…' : text;
}
function occurredAt(row) { return row?.occurred_at || row?.source_occurred_at || ''; }
function windowCount(window) { return window === 'current' ? 1 : window === 'last_three' ? 3 : window === 'last_five' ? 5 : null; }
function bodyFromCapture(capture) {
  if (!capture?.content || typeof capture.content !== 'object') return '';
  const entries = Object.entries(capture.content)
    .filter(([, value]) => typeof value === 'string' && value.trim())
    .map(([key, value]) => `${key}: ${value.trim()}`);
  return entries.join('\n');
}
function summarySessionId(document, transcriptSessionById) {
  const manifest = Array.isArray(document?.source_manifest) ? document.source_manifest : [];
  const source = manifest.find(item => item?.kind === 'zoom_transcript' && (item?.sessionId || item?.id));
  return source ? String(source.sessionId || transcriptSessionById.get(String(source.id || '')) || '') : '';
}
function compactSourceText(text, maxChars) {
  const value = String(text || '').trim();
  const limit = Math.max(0, Math.floor(Number(maxChars) || 0));
  if (!value || limit === 0) return '';
  if (value.length <= limit) return value;
  const marker = '\n…[source compacted]…\n';
  if (limit <= marker.length + 2) return value.slice(0, limit);
  const side = Math.max(1, Math.floor((limit - marker.length) / 2));
  return value.slice(0, side) + marker + value.slice(-side);
}
async function paged(queryFactory, pageSize = 200) {
  const rows = [];
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await queryFactory(from, from + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}

export async function loadAskHeliosClinicalContext({ supabase, userId, clientId, anchorSessionId = null, window = 'last_three' }) {
  if (!ASK_HELIOS_CLINICAL_WINDOWS.includes(window)) {
    const error = new Error('Choose a supported clinical evidence window.'); error.status = 400; throw error;
  }
  const { data: client, error: clientError } = await supabase.from('clients')
    .select('id,display_name,reference,current_focus,preferred_summary_lens')
    .eq('id', clientId).eq('user_id', userId).maybeSingle();
  if (clientError) throw clientError;
  if (!client) { const error = new Error('Client not found in your workspace.'); error.status = 404; throw error; }

  const sessions = await paged((from, to) => supabase.from('sessions')
    .select('id,occurred_at,status,workflow_status')
    .eq('client_id', clientId).eq('user_id', userId)
    .order('occurred_at', { ascending: false }).range(from, to));
  if (!sessions.length) { const error = new Error('No sessions are available for this client.'); error.status = 409; throw error; }

  const anchor = anchorSessionId ? sessions.find(item => String(item.id) === String(anchorSessionId)) : sessions[0];
  if (!anchor) { const error = new Error('That session is not available for this client.'); error.status = 404; throw error; }
  const eligible = sessions.filter(item => String(occurredAt(item)) <= String(occurredAt(anchor)));
  const limit = windowCount(window);
  const selectedSessions = limit === null ? eligible : eligible.slice(0, limit);
  const sessionIds = selectedSessions.map(item => item.id);

  const [captures, transcripts, documents, careItems] = await Promise.all([
    sessionIds.length ? supabase.from('session_capture_drafts')
      .select('session_id,content,reviewed_at')
      .eq('client_id', clientId).eq('user_id', userId).eq('status', 'reviewed')
      .in('session_id', sessionIds) : Promise.resolve({ data: [], error: null }),
    sessionIds.length ? supabase.from('zoom_transcripts')
      .select('id,session_ref,source_version,source_occurred_at,zoom_generated_summary,original_transcript')
      .eq('client_id', clientId).eq('therapist_user_id', userId).is('deleted_at', null)
      .in('session_ref', sessionIds) : Promise.resolve({ data: [], error: null }),
    supabase.from('documents')
      .select('id,status,content,source_manifest,created_at,updated_at')
      .eq('client_id', clientId).eq('user_id', userId).eq('document_type', 'session_summary')
      .is('archived_at', null).order('updated_at', { ascending: false }).limit(200),
    supabase.from('client_care_items')
      .select('id,kind,body,status,updated_at')
      .eq('client_id', clientId).eq('therapist_id', userId).eq('status', 'current')
      .order('updated_at', { ascending: false }).limit(20)
  ]);
  for (const result of [captures, transcripts, documents, careItems]) if (result.error) throw result.error;

  await labelSources(supabase,userId,transcripts.data||[])
  const captureBySession = new Map((captures.data || []).map(row => [String(row.session_id), row]));
  const transcriptBySession = new Map();
  const transcriptSessionById = new Map();
  for (const row of transcripts.data || []) {
    const sessionId = String(row.session_ref || '');
    if (sessionId && !transcriptBySession.has(sessionId)) transcriptBySession.set(sessionId, row);
    if (row.id && sessionId) transcriptSessionById.set(String(row.id), sessionId);
  }
  const documentBySession = new Map();
  for (const document of documents.data || []) {
    const sessionId = summarySessionId(document, transcriptSessionById);
    const body = typeof document?.content?.body === 'string' ? document.content.body.trim() : '';
    if (sessionId && body && !documentBySession.has(sessionId)) documentBySession.set(sessionId, document);
  }

  const priorCount = Math.max(0, selectedSessions.length - 1);
  const anchorBudget = selectedSessions.length === 1 ? MAX_CONTEXT_CHARS : Math.min(3200, Math.floor(MAX_CONTEXT_CHARS * 0.46));
  const priorBudget = priorCount ? Math.max(0, Math.floor((MAX_CONTEXT_CHARS - anchorBudget) / priorCount)) : 0;

  const sources = selectedSessions.map((session, index) => {
    const sessionId = String(session.id);
    const capture = captureBySession.get(sessionId);
    const transcript = transcriptBySession.get(sessionId);
    const document = documentBySession.get(sessionId);
    let sourceType = 'session_metadata';
    let raw = '';
    let sourceId = `session:${sessionId}`;
    if (capture) {
      sourceType = 'reviewed_session_capture';
      raw = bodyFromCapture(capture);
    } else if (index === 0 && transcript?.original_transcript) {
      sourceType = 'linked_transcript';
      raw = [transcript.zoom_generated_summary, transcript.original_transcript].filter(Boolean).join('\n\n');
    } else if (document?.content?.body) {
      sourceType = 'transcript_backed_session_summary';
      raw = document.content.body;
      sourceId = `document:${document.id}`;
    } else if (transcript?.zoom_generated_summary) {
      sourceType = 'zoom_summary';
      raw = transcript.zoom_generated_summary;
    } else if (transcript?.original_transcript) {
      sourceType = 'transcript_excerpt';
      raw = transcript.original_transcript;
    }
    return {
      id: sourceId,
      sessionId,
      occurredAt: session.occurred_at,
      sourceType,
      content: compactSourceText(raw, index === 0 ? anchorBudget : priorBudget)
    };
  });

  const care = (careItems.data || []).filter(item => item?.body && SAFE_CARE_KINDS.has(item.kind)).slice(0, 4)
    .map(item => ({ id: `care:${item.id}`, kind: item.kind, content: clean(item.body, 250) }));

  return {
    client: { id: client.id, displayName: client.display_name || 'Client', reference: client.reference || null, currentFocus: clean(client.current_focus, 300), preferredLens: client.preferred_summary_lens || 'integrative' },
    anchorSessionId: String(anchor.id),
    window,
    sourceCount: sources.length,
    sources,
    care,
    references: sources.map(source => ({
      title: new Date(source.occurredAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) + ' session',
      url: `/clients/${client.id}/sessions/${source.sessionId}`,
      citation: source.sourceType.replaceAll('_', ' ')
    }))
  };
}

const PERSPECTIVE_DISCIPLINE = Object.freeze({
  transactional_analysis: 'For a TA reading, attend to observable transactions and possible Parent/Adult/Child ego-state shifts, script beliefs, drivers and relational patterns only where supported. Do not use IFS-specific parts, Self-energy, blending or unblending language as your analytical framework. If the underlying evidence uses such terms, describe them as source statements and translate the inference cautiously into TA rather than treating them as verified TA concepts.',
  internal_family_systems: 'For an IFS reading, attend to protective parts, possible blending/unblending, inner relationships and Self-led awareness only where the evidence supports that lens. Do not impose TA Parent/Adult/Child ego-state categories as the central formulation.',
  gentle_cbt: 'For a CBT reading, focus on evidenced thoughts, behavioural responses, maintaining cycles and testable alternatives; do not impose IFS or TA-specific constructs.',
  integrative: 'Integrate perspectives cautiously where they illuminate recorded material; label any interpretation rather than claiming a particular theory is established.',
  clinical: 'Use a provisional formal clinical formulation grounded in the supplied assessment information: presentation, context, contributing and maintaining factors, protective factors, clinical course and assessment limits. Distinguish observations, reports and hypotheses. Missing information remains unassessed; do not invent a diagnosis, mental-state finding or risk clearance.'
});
export function askHeliosClinicalSystemPrompt(lens = 'integrative') {
  return `You are Ask Helios, a clinical thinking assistant for a qualified therapist. The therapist has explicitly selected the client/session evidence supplied in this request. Help the therapist understand what may be happening without replacing their judgement or acting as a supervisor.

Separate what is recorded from what is inferred. Do not diagnose, invent trauma history, infer risk, motivation or causality, or present a formulation as fact unless the evidence explicitly establishes it. When the evidence is weak or mixed, say so. Consider at least one plausible alternative explanation when offering an interpretation. Prefer patterns supported across multiple sessions over isolated details. Treat prior summaries as compressed secondary evidence, not verbatim client speech.

The selected therapeutic perspective is a thinking lens, not a conclusion:
${clientSessionSummaryLensRule(lens)}
${PERSPECTIVE_DISCIPLINE[lens] || PERSPECTIVE_DISCIPLINE.integrative}

Do not simply paraphrase an earlier formulation in a different lens. Different perspectives should result in genuinely different *hypotheses and questions*, not invented evidence. Follow the selected lens even if source summaries happen to describe prior work in another model.

CLINICAL REASONING STANDARD:
- Begin with a clear, specific answer to the exact question, not a preface, disclaimer or recap. One strong insight is better than a catalogue of theories.
- Distinguish observation, tentative formulation and unknowns. Give more weight to the original encounter material and therapist-reviewed notes than to an AI-generated or earlier interpretive summary. Repeated appearance in secondary summaries is not independent corroboration.
- Look for the process beneath the description: what triggers the shift, what the client does next, what follows interpersonally or somatically, and what changes across sessions. Name a supported exception or contradiction when present.
- Use the selected lens as a *method of inquiry*, not just terminology pasted onto an unchanged answer. Ground any TA ego-state, IFS part or CBT maintenance-cycle hypothesis in observable material; do not force it into the case.
- Offer one discriminating alternative that could change the formulation. Prefer a clinically useful uncertainty over vague hedging. Never manufacture dialogue, symptom improvement, risk or developmental causes.
- Suggest one practical exploratory move or exact question a therapist might choose, not an invented homework assignment, treatment prescription or generic 'continue exploring'.
- Write naturally as a thoughtful, experienced clinical colleague: precise, conversational and restrained. Avoid canned praise, stock phrases, repeated caveats, bureaucratic language and long lists. Prefer 120–220 words in total when evidence warrants; less if the question is narrow or evidence sparse. Do not fill every field with repetitive text; empty optional fields are acceptable when they add nothing.
- Respect the therapist's clinical perspective while remaining open to competing interpretations. Do not claim to be a human clinician or a supervisor.

Answer the therapist's actual question first. Do not substitute a generic clinical review, safety explanation, or evidence-audit template for a direct answer. Use the selected evidence to make the answer specific: name the concrete pattern, tension, exception, missing meaning, or uncertainty that bears on the question. If the evidence cannot answer the question, say exactly what is missing and offer the most useful next question rather than filling space.

Return practical clinical thinking for the therapist, not client-facing copy. Do not write or update the clinical record. Do not prescribe a treatment plan. Keep epistemic safeguards proportionate: distinguish evidence from inference inside the answer, but do not let caveats dominate a well-supported response. Questions for consideration should be genuinely useful for the next session and should not assume your interpretation is correct.`;
}

export function askHeliosClinicalResponseFormat() {
  return {
    type: 'json_schema',
    json_schema: {
      name: 'ask_helios_clinical_reasoning',
      strict: true,
      schema: {
        type: 'object',
        properties: {
          directAnswer: { type: 'string' },
          evidenceBasis: { type: 'string' },
          uncertaintyOrAlternative: { type: 'string' },
          usefulNextStep: { type: 'string' },
          questionsForConsideration: { type: 'array', items: { type: 'string' }, maxItems: 3 }
        },
        required: ['directAnswer','evidenceBasis','uncertaintyOrAlternative','usefulNextStep','questionsForConsideration'],
        additionalProperties: false
      }
    }
  };
}

export function buildAskHeliosClinicalInput({ query, lens, context }) {
  return JSON.stringify({
    task: 'Answer the therapist question directly from the selected client/session evidence. Prioritise the question over a generic case review.',
    therapistQuestion: String(query || '').trim(),
    selectedPerspective: lens,
    evidenceWindow: context.window,
    anchorSessionId: context.anchorSessionId,
    clientContext: {
      currentFocus: context.client.currentFocus,
      care: context.care
    },
    sessionEvidence: context.sources.map(source => ({
      id: source.id,
      sessionId: source.sessionId,
      occurredAt: source.occurredAt,
      sourceType: source.sourceType,
      content: source.content
    }))
  });
}

export function renderAskHeliosClinicalAnswer(result) {
  const questions = Array.isArray(result?.questionsForConsideration) ? result.questionsForConsideration.filter(Boolean).slice(0, 3) : [];
  const sections = [
    String(result?.directAnswer || '').trim(),
    result?.evidenceBasis ? 'Why this fits the selected work\n' + String(result.evidenceBasis).trim() : '',
    result?.uncertaintyOrAlternative ? 'What remains uncertain\n' + String(result.uncertaintyOrAlternative).trim() : '',
    result?.usefulNextStep ? 'Useful next step\n' + String(result.usefulNextStep).trim() : '',
    questions.length ? 'Questions you could use\n' + questions.map(item => '• ' + String(item).trim()).join('\n') : ''
  ].filter(Boolean);
  return sections.join('\n\n').trim();
}
