import { liveRequest } from './liveResponse.js'
import { assertUsableSummaryResult, isUnusableSummary } from './summarySafety.js';
import { supabase } from './supabase.js';
import { formatClinicalRecordForDocument } from './clinicalRecordFormat.js';
const DOCUMENT_FIELDS='id,client_id,client_ref,client_name,title,document_type,report_date,status,content,source_manifest,purpose,recipient,period_start,period_end,version,finalized_at,storage_path,original_filename,mime_type,size_bytes,created_at,updated_at';
function requireSupabase(){if(!supabase)throw new Error('Supabase is not configured');return supabase;}
async function requireUser(client){const {data,error}=await client.auth.getUser();if(error)throw error;if(!data?.user)throw new Error('Please sign in again');return data.user;}
async function authHeaders(){const client=requireSupabase();const {data,error}=await client.auth.getSession();if(error)throw error;const token=data?.session?.access_token;if(!token)throw new Error('Please sign in again');return {Authorization:`Bearer ${token}`,'Content-Type':'application/json'};}
async function apiError(response,fallback){let message=fallback;try{const payload=await response.json();message=payload?.error?.message||payload?.error||message;if(payload?.error?.code) {const error=new Error(message);error.status=response.status;error.code=payload.error.code;if(/^SS_[A-Z_]+$/.test(payload.error.diagnosticCode||''))error.diagnosticCode=payload.error.diagnosticCode;throw error;}}catch(e){if(e.code)throw e;}const error=new Error(message);error.status=response.status;if(response.status===409)error.code='DOCUMENT_CONFLICT';throw error;}
// A regeneration must replace the evidence manifest for that document, not retain
// session IDs from older generations (which would silently widen its scope).
function mergeSourceManifest(document,changes){return changes.sourceManifest===undefined?document.sourceManifest:Array.isArray(changes.sourceManifest)?[...changes.sourceManifest]:[];}
export function summaryDocumentKind(document){
  if(document?.content?.clientCopy || !document || !['session_summary','across_session_review'].includes(document.documentType))return null;
  if(document.documentType==='across_session_review')return 'across';
  const generation=document.content?.summaryGeneration||document.content?.clinicalIntelligence?.generation||{};
  return (generation.window&&generation.window!=='current')||Number(generation.sessionCount)>1?'across':'session';
}
export function summaryAnchorId(document){
  const generation=document.content?.summaryGeneration||document.content?.clinicalIntelligence?.generation||{};
  return String(generation.anchorSessionId||document.sourceManifest?.find(source=>source.kind==='ai_generation')?.anchorSessionId||document.sourceManifest?.find(source=>source.sessionId)?.sessionId||'');
}
export function pendingSessionReview(session, documents) {
  if (session.reviewTranscriptId) {
    return {
      label: 'Transcript source needs review.',
      query: { view: 'summary', transcriptId: session.reviewTranscriptId, reviewSource: '1' }
    };
  }
  // Documents are loaded newest first, matching the Session Workspace lookup.
  for (const kind of ['session', 'across']) {
    const document = documents.find(doc =>
      summaryDocumentKind(doc) === kind && summaryAnchorId(doc) === String(session.id));
    const generation = document?.content?.summaryGeneration;
    // Return to the therapist's edited draft rather than the original AI text.
    if(kind==='session' && generation?.id && session.notes){
      let link
      try { link=JSON.parse(session.notes)?.generatedFrom } catch { /* Older free text */ }
      if(link?.sourceId===document.id && link.generationId===generation.id){
        if(session.status==='completed')continue
        return {label:'Finish session note',query:{view:'clinical'}}
      }
    }
    if (document?.status === 'draft' && document.content?.body &&
        generation?.reviewRequired === true && !generation.reviewedAt &&
        !isUnusableSummary(document.content)) {
      return {
        label: kind === 'session' ? 'Session summary needs review.' : 'Across-session review needs approval.',
        query: { view: 'summary', summaryKind: kind }
      };
    }
  }
  return null;
}
export function assertSummaryIdentity(documentType,content){
  if(!['session_summary','across_session_review'].includes(documentType))return;
  const generation=content?.summaryGeneration||content?.clinicalIntelligence?.generation||{};
  if(!generation.window)return;
  if(content?.clientCopy===true && documentType==='session_summary')return;
  const multi=generation.window!=='current'||Number(generation.sessionCount)>1;
  if((documentType==='across_session_review')!==multi)throw new Error('Document scope differs from its saved generation. Create the other document separately.');
}
export function presentClientDocument(row){if(!row)return null;return{id:row.id,clientId:row.client_id,clientRef:row.client_ref,clientName:row.client_name,title:row.title,documentType:row.document_type,reportDate:row.report_date,status:row.status,content:row.content||{},sourceManifest:Array.isArray(row.source_manifest)?row.source_manifest:[],purpose:row.purpose||'',recipient:row.recipient||'',periodStart:row.period_start,periodEnd:row.period_end,version:row.version||1,finalizedAt:row.finalized_at,storagePath:row.storage_path,originalFilename:row.original_filename,mimeType:row.mime_type,sizeBytes:row.size_bytes,createdAt:row.created_at,updatedAt:row.updated_at};}
export async function listClientDocuments(clientId){const client=requireSupabase();await requireUser(client);const {data,error}=await client.from('documents').select(DOCUMENT_FIELDS).eq('client_id',clientId).order('updated_at',{ascending:false});if(error)throw error;return(data||[]).map(presentClientDocument);}
export async function findSessionSummary({clientId,sessionId}){const documents=await listClientDocuments(clientId);return documents.find(doc=>summaryDocumentKind(doc)==='session'&&summaryAnchorId(doc)===String(sessionId))||documents.find(doc=>doc.documentType==='session_summary'&&summaryDocumentKind(doc)==='session'&&!summaryAnchorId(doc)&&doc.sourceManifest?.some(s=>String(s.sessionId)===String(sessionId)))||null;}
export async function findAcrossSessionReview({clientId,sessionId}){const documents=await listClientDocuments(clientId);return documents.find(doc=>summaryDocumentKind(doc)==='across'&&summaryAnchorId(doc)===String(sessionId))||null;}
export async function getClientDocument({clientId,documentId}){const client=requireSupabase();await requireUser(client);const {data,error}=await client.from('documents').select(DOCUMENT_FIELDS).eq('id',documentId).eq('client_id',clientId).single();if(error)throw error;return presentClientDocument(data);}
export async function createClientDocumentDraft({client,title,documentType='clinical_summary',purpose='',recipient='',periodStart=null,periodEnd=null,content={},sourceManifest=[]}){assertSummaryIdentity(documentType,content);const db=requireSupabase();const user=await requireUser(db);const {data,error}=await db.from('documents').insert({user_id:user.id,client_id:client.id,client_ref:client.id,client_name:client.display_name,title:title.trim(),document_type:documentType,status:'draft',purpose,recipient,period_start:periodStart||null,period_end:periodEnd||null,content,source_manifest:sourceManifest}).select(DOCUMENT_FIELDS).single();if(error)throw error;return presentClientDocument(data);}
export async function saveClientDocumentDraft(document,changes){
  if(changes.documentType&&changes.documentType!==document.documentType&&summaryDocumentKind(document))throw new Error('Create a separate document instead of changing the scope of a saved summary.');
  const type=changes.documentType||document.documentType;
  // Legacy multi-session summaries keep their original type until deliberately
  // migrated; new generations must never change between single/multi scopes.
  const existingKind=summaryDocumentKind(document);
  const nextGeneration=changes.content?.summaryGeneration||changes.content?.clinicalIntelligence?.generation;
  if(existingKind&&nextGeneration?.window){
    const nextKind=nextGeneration.window!=='current'||Number(nextGeneration.sessionCount)>1?'across':'session';
    if(nextKind!==existingKind)throw new Error('A session summary and an across-session review are independent documents. Open or create the other document.');
  }
  if(!(document.documentType==='session_summary'&&existingKind==='across'))assertSummaryIdentity(type,changes.content); // Legacy across-session drafts remain editable without relabelling.
  const client=requireSupabase();await requireUser(client);const payload={title:changes.title?.trim()||document.title,document_type:changes.documentType||document.documentType,purpose:changes.purpose??document.purpose,recipient:changes.recipient??document.recipient,period_start:changes.periodStart??document.periodStart,period_end:changes.periodEnd??document.periodEnd,content:changes.content??document.content,source_manifest:mergeSourceManifest(document,changes),version:document.version+1,updated_at:new Date().toISOString()};const {data,error}=await client.from('documents').update(payload).eq('id',document.id).eq('client_id',document.clientId).eq('status','draft').eq('version',document.version).select(DOCUMENT_FIELDS).maybeSingle();if(error)throw error;if(!data){const conflict=new Error('This document changed in another tab. Reopen it before saving again.');conflict.code='DOCUMENT_CONFLICT';throw conflict;}return presentClientDocument(data);}
export async function deleteClientDocument(document){if(!document?.id||!document?.clientId)throw new Error('Open a valid client document before deleting it');if(document.status==='completed')throw new Error('Finalised documents cannot be deleted');const client=requireSupabase();await requireUser(client);const {data,error}=await client.from('documents').delete().eq('id',document.id).eq('client_id',document.clientId).in('status',['draft','review']).select('id').maybeSingle();if(error)throw error;if(!data)throw new Error('This document could not be deleted. It may already be finalised or removed.');return true;}
export async function listDocumentSourceSessions(clientId){const client=requireSupabase();await requireUser(client);const {data,error}=await client.from('sessions').select('id,client_id,occurred_at,status,notes,notes_status,version,completed_at').eq('client_id',clientId).eq('status','completed').order('occurred_at',{ascending:false});if(error)throw error;return(data||[]).map(row=>({id:row.id,occurredAt:row.occurred_at,notes:formatClinicalRecordForDocument(row.notes),notesStatus:row.notes_status,version:row.version,completedAt:row.completed_at}));}
export async function listClientSummaryEvidence(clientId,clientCopy=false){const headers=await authHeaders();const response=await fetch('/api/ai/client-session-summary',{method:'POST',headers,body:JSON.stringify({clientId,preview:true,clientCopy})});if(!response.ok)return apiError(response,'Could not load available session evidence');const payload=await response.json();return payload.data?.availableSessions||[];}
export async function generateClientSessionSummary({onText,clientCopy=false,clientId,lens='integrative',window='last_three',sessionCount,therapistGuidance='',refinementRequest='',previousDraft='',summaryOptions={},anchorSessionId=null,messageIds=[],resourceAssignmentIds=[]}){const headers=await authHeaders();const response=await liveRequest(fetch, '/api/ai/client-session-summary',{method:'POST',headers,body:JSON.stringify({clientId,clientCopy,lens,window,sessionCount,therapistGuidance,refinementRequest,previousDraft,summaryOptions,anchorSessionId,messageIds,resourceAssignmentIds})},onText);if(!response.ok)return apiError(response,'Could not generate the client summary');const payload=await response.json();return assertUsableSummaryResult(payload.data);}
export async function listSummaryMessagePeriod(scope) {
  const headers=await authHeaders();
  const response=await fetch('/api/ai/session-summary',{method:'POST',headers,body:JSON.stringify({...scope,window:'recent',messagePeriodOnly:true})});
  if(!response.ok)return apiError(response,'Could not load the evidence window');
  return (await response.json()).data.sessions;
}
export async function generateSessionSummary({onText,clientId,sessionId,transcriptId,sourceVersion,lens='integrative',window='current',excludeEarlierZoomNotes=false,therapistGuidance='',refinementRequest='',previousDraft='',summaryOptions={},messageIds=[],resourceAssignmentIds=[]}){const headers=await authHeaders();const response=await liveRequest(fetch, '/api/ai/session-summary',{method:'POST',headers,body:JSON.stringify({clientId,sessionId,transcriptId,sourceVersion,lens,window,excludeEarlierZoomNotes,therapistGuidance,refinementRequest,previousDraft,summaryOptions,messageIds,resourceAssignmentIds})},onText);if(!response.ok)return apiError(response,'Could not generate the session summary');const payload=await response.json();return assertUsableSummaryResult(payload.data);}
export async function finaliseClientDocument(document){if(!document?.id||document.status==='completed')throw new Error('Only draft documents can be finalised');if(isUnusableSummary(document.content))throw new Error('Review this source and regenerate before finalising.');const headers=await authHeaders();delete headers['Content-Type'];const response=await fetch(`/api/documents?finalize=${encodeURIComponent(document.id)}&expectedVersion=${encodeURIComponent(document.version)}`,{method:'POST',headers});if(!response.ok)return apiError(response,'Could not finalise this document');const payload=await response.json();return presentClientDocument(payload.document);}
export async function downloadClientDocument(document){if(!document?.storagePath)throw new Error('This document has not been finalised yet');const headers=await authHeaders();delete headers['Content-Type'];const response=await fetch(`/api/documents?download=${encodeURIComponent(document.id)}`,{headers});if(!response.ok)return apiError(response,'Could not download this document');const payload=await response.json();const link=window.document.createElement('a');link.href=payload.url;link.download=document.originalFilename||`${document.title||'document'}.pdf`;link.rel='noopener noreferrer';window.document.body.appendChild(link);link.click();link.remove();}

export async function checkSummarySourceSafety(documentId){const headers=await authHeaders();const response=await fetch(`/api/documents?reviewStatus=${encodeURIComponent(documentId)}`,{headers});if(!response.ok)return apiError(response,'Unable to verify source safety. Review before sharing.');return response.json();}


export async function deliverClientCopy(doc,email){
  const response=await fetch('/api/documents?sendClientCopy=1',{method:'POST',headers:await authHeaders(),body:JSON.stringify({id:doc.id,version:doc.version,email,confirmed:true})})
  if(!response.ok)return apiError(response,'Could not send this PDF.')
  return response.json()
}

