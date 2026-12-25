import OpenAI from 'openai';
import { getSupabaseClient } from './supabase.js';
import { FREE_AI_MAX_OUTPUT_TOKENS, FREE_AI_TEXT_MODEL, reserveAiBudget } from './ai-budget.js';

export const AI_FEATURES = Object.freeze({
  REFLECTION_ANALYSIS: 'reflection.analysis',
  REFLECTION_REPHRASE: 'reflection.rephrase',
  GROWTH_LONGITUDINAL_SUMMARY: 'reflection.growth_longitudinal_summary',
  THERAPEUTIC_STANCE_REPORT: 'reflection.therapeutic_stance_report',
  SUPERVISION_SUMMARY: 'reflection.supervision_summary',
  TRANSCRIPT_CLINICAL_SUMMARY: 'transcript.clinical_summary',
  TRANSCRIPT_DRAFT_CLINICAL_NOTE: 'transcript.draft_clinical_note',
  CARE_SUGGESTIONS: 'care.suggestions',
  TRANSCRIPT_CBT_CARE_SUGGESTIONS: 'transcript.cbt_care_suggestions',
  CLIENT_SESSION_SUMMARY: 'client.session_summary',
  ASK_HELIOS_RESEARCH: 'ask_helios.research'
});

const DEFAULT_TEXT_MODEL = 'gpt-4o-mini';
const CLIENT_SESSION_SUMMARY_MODEL = 'gpt-5.6-terra';
const THERAPEUTIC_STANCE_REPORT_MODEL = 'gpt-5.6-terra';
const GROWTH_LONGITUDINAL_MODEL = 'gpt-5.6-terra';
const ASK_HELIOS_MODEL = 'gpt-5.6-terra';
export const AI_PRICING_VERSION = 'openai-2026-07-30';
export const MODEL_PRICING_USD_PER_MILLION = Object.freeze({
  'gpt-4o-mini': { input: 0.15, cachedInput: 0.075, output: 0.60 },
  'gpt-5.6-terra': { input: 2.00, cachedInput: 0.20, output: 12.00 }
});

// The three reflective practice workflows share a model. Entitlements and
// output limits remain independent of model selection.
const practiceVersions = new Set(['practice-feedback-v22','practice-feedback-v21','practice-feedback-v20','practice-feedback-v19','practice-feedback-v18','practice-feedback-v17', 'practice-feedback-v16', 'practice-feedback-v15', 'practice-feedback-v14', 'practice-feedback-v13', 'practice-feedback-v12', 'practice-feedback-v11', 'practice-feedback-v10', 'practice-feedback-v9', 'practice-feedback-v8', 'practice-feedback-v7', 'practice-feedback-v6', 'practice-feedback-v5', 'practice-feedback-v4', 'practice-feedback-v3', 'practice-feedback-v2', 'practice-feedback-v1', 'practice-reflection-v5', 'journal-patterns-v1', 'journal-dialogue-v1']);
export function getTextModel(feature, promptVersion = null, isFree = false) {
  if (feature === AI_FEATURES.REFLECTION_ANALYSIS && practiceVersions.has(promptVersion)) return 'gpt-4.1';
  // Ask Helios has model parity; the reservation and tier-specific limits remain unchanged.
  if (feature === AI_FEATURES.ASK_HELIOS_RESEARCH) return ASK_HELIOS_MODEL;
  if (isFree) return FREE_AI_TEXT_MODEL;
  if (feature === AI_FEATURES.REFLECTION_ANALYSIS || feature === AI_FEATURES.REFLECTION_REPHRASE) return process.env.OPENAI_REFLECTION_MODEL || DEFAULT_TEXT_MODEL;
  if (feature === AI_FEATURES.GROWTH_LONGITUDINAL_SUMMARY) return process.env.OPENAI_GROWTH_MODEL || GROWTH_LONGITUDINAL_MODEL;
  if (feature === AI_FEATURES.THERAPEUTIC_STANCE_REPORT) return process.env.OPENAI_THERAPEUTIC_STANCE_MODEL || THERAPEUTIC_STANCE_REPORT_MODEL;
  if (feature === AI_FEATURES.TRANSCRIPT_CLINICAL_SUMMARY) return process.env.OPENAI_CLINICAL_SUMMARY_MODEL || DEFAULT_TEXT_MODEL;
  if (feature === AI_FEATURES.TRANSCRIPT_DRAFT_CLINICAL_NOTE) return process.env.OPENAI_DRAFT_CLINICAL_NOTE_MODEL || DEFAULT_TEXT_MODEL;
  if (feature === AI_FEATURES.CARE_SUGGESTIONS || feature === AI_FEATURES.TRANSCRIPT_CBT_CARE_SUGGESTIONS) return process.env.OPENAI_CARE_MODEL || DEFAULT_TEXT_MODEL;
  if (feature === AI_FEATURES.CLIENT_SESSION_SUMMARY) return process.env.OPENAI_CLIENT_SUMMARY_MODEL || CLIENT_SESSION_SUMMARY_MODEL;
  return process.env.OPENAI_SUPERVISION_MODEL || DEFAULT_TEXT_MODEL;
}

function getCachedInputTokens(usage = {}) { return Number(usage.prompt_tokens_details?.cached_tokens || 0); }
export function estimateTextCostUsd(model, usage = {}) { const pricing=MODEL_PRICING_USD_PER_MILLION[model]; if(!pricing)return null; const inputTokens=Number(usage.prompt_tokens||0),cachedInputTokens=Math.min(inputTokens,getCachedInputTokens(usage)),uncachedInputTokens=Math.max(0,inputTokens-cachedInputTokens),outputTokens=Number(usage.completion_tokens||0); return ((uncachedInputTokens*pricing.input)+(cachedInputTokens*pricing.cachedInput)+(outputTokens*pricing.output))/1_000_000; }
export function buildUsageRecord({ feature,userId,model,promptVersion=null,usage={},status,latencyMs,errorCode=null }) { return { user_id:userId,feature,provider:'openai',model,prompt_version:promptVersion,pricing_version:AI_PRICING_VERSION,input_tokens:Number(usage.prompt_tokens||0),cached_input_tokens:getCachedInputTokens(usage),output_tokens:Number(usage.completion_tokens||0),total_tokens:Number(usage.total_tokens||0),estimated_cost_usd:estimateTextCostUsd(model,usage),status,latency_ms:Math.max(0,Math.round(latencyMs||0)),error_code:errorCode }; }
async function persistUsage(record) { try { const supabase=getSupabaseClient(); const {error}=await supabase.from('ai_usage_events').insert(record); if(error)console.error('[AI Usage] Failed to persist usage event:',error.message); } catch(error) { console.error('[AI Usage] Failed to persist usage event:',error.message); } }
export function buildTokenLimitParams(model, maxTokens) {
  if (maxTokens === undefined) return {};
  if (model === 'gpt-5.6-terra') {
    return { max_completion_tokens: maxTokens };
  }
  return { max_tokens: maxTokens };
}

export function buildTemperatureParams(model, temperature) {
  if (temperature === undefined) return {};
  if (model === 'gpt-5.6-terra') {
    return {};
  }
  return { temperature };
}

// Research sub-stages and Free answers have small, fixed completion budgets.
// Do not spend these on hidden reasoning tokens; reserve them for usable output.
export function buildAskHeliosReasoningParams(model) {
  return model === ASK_HELIOS_MODEL ? { reasoning_effort: 'none' } : {};
}

import { completeChat } from './live-response.js'
export async function runTextAI({ onText,
  feature, userId, standardSummary = false, promptVersion = null, messages, temperature,
  maxTokens, responseFormat, maxRetries, timeout = 20000
}) {
  if (!Object.values(AI_FEATURES).includes(feature)) throw new Error(`Unknown AI feature: ${feature}`);
  if (!userId) throw new Error('AI execution requires an authenticated user ID');
  if (!process.env.OPENAI_API_KEY) {
    const error = new Error('OPENAI_API_KEY is missing');
    error.code = 'AI_PROVIDER_NOT_CONFIGURED';
    error.status = 503;
    throw error;
  }

  // The service-role-only RPC checks the live subscription and atomically
  // reserves one Free action. A missing DB/RPC fails CLOSED, before OpenAI.
  // Validation occurs in Postgres before consuming an allowance unit.
  const requestChars = JSON.stringify({ messages, responseFormat }).length;
  // Keep the original feature for model selection and analytics.
  const standard = feature === AI_FEATURES.TRANSCRIPT_CLINICAL_SUMMARY ||
    (feature === AI_FEATURES.CLIENT_SESSION_SUMMARY && standardSummary === true);
  const freeOutputLimit = Number.isInteger(maxTokens) && maxTokens > 0
    ? (standard ? Math.min(maxTokens, 4000) : Math.min(maxTokens, FREE_AI_MAX_OUTPUT_TOKENS))
    : FREE_AI_MAX_OUTPUT_TOKENS;

  let usedFreeCredits = await reserveAiBudget({
    userId, feature: standard ? 'client.standard_summary' : feature, requestChars, maxOutputTokens: freeOutputLimit
  });

  const isFree = usedFreeCredits !== null;
  const model = getTextModel(feature, promptVersion, isFree);
  const outputLimit = isFree ? freeOutputLimit : maxTokens;
  const openai = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout, ...(isFree ? { maxRetries: 0 } : maxRetries === undefined ? {} : { maxRetries }) });

  async function complete(messages,responseFormat,promptVersion,limit,selected=model) {
    const startedAt = Date.now();
    try {
      const completion = await completeChat(openai, {
        model:selected, messages,
        ...(selected==='gpt-5.6-terra' && promptVersion==='practice-feedback-v22-practice_whole'?{reasoning_effort:'medium'}:{}),
        ...(feature === AI_FEATURES.ASK_HELIOS_RESEARCH ? buildAskHeliosReasoningParams(selected) : {}),
        ...buildTemperatureParams(selected, temperature),
        ...buildTokenLimitParams(selected, limit),
        ...(responseFormat === undefined ? {} : { response_format: responseFormat })
      }, onText);
      const latencyMs = Date.now() - startedAt;
      await persistUsage(buildUsageRecord({
        feature, userId, model:selected, promptVersion, usage: completion.usage,
        status: 'succeeded', latencyMs
      }));
      return { completion, model:selected };
    } catch (error) {
      const latencyMs = Date.now() - startedAt;
      await persistUsage(buildUsageRecord({
        feature, userId, model:selected, promptVersion, status: 'failed', latencyMs,
        errorCode: String(error.code || error.status || error.name || 'AI_PROVIDER_ERROR').slice(0, 100)
      }));
      throw error;
    }
  }
  return dispatchText({feature,messages,responseFormat,promptVersion,outputLimit},complete);
}

// Shared routing for metered application calls and the fictional release checks.
// The caller supplies the completion transport. No credentials or budget access here.
export async function dispatchText({feature,messages,responseFormat,promptVersion,outputLimit},complete) {
  const initial=await complete(messages,responseFormat,promptVersion,outputLimit);
  if(feature!==AI_FEATURES.REFLECTION_ANALYSIS || !['practice-feedback-v20','practice-feedback-v21','practice-feedback-v22'].includes(promptVersion)) return initial;
  // Server-only, single-use continuation of this already reserved action.
  // Never send this capability in an API response. Meter both provider calls.
  function continuation(name,limit){
    let used=false;
    return async ({messages:input,responseFormat:format})=>{
      if(used||format?.json_schema?.name!==name||JSON.stringify({messages:input,responseFormat:format}).length>(name==='practice_whole'?200000:16000))
        throw new Error('Invalid practice continuation');
      used=true;
      if(name==='practice_whole' && promptVersion==='practice-feedback-v22')
        return complete(input,format,promptVersion+'-'+name,8000,'gpt-5.6-terra');
      return complete(input,format,promptVersion+'-'+name,Math.min(outputLimit,limit));
    };
  }
  if(responseFormat?.json_schema?.name==='practice_section'){
    let remaining=15;
    initial.readSection=async ({messages:input,responseFormat:format})=>{
      if(remaining--<=0 || format?.json_schema?.name!=='practice_section' ||
         JSON.stringify({messages:input,responseFormat:format}).length>12000)
        throw new Error('Invalid practice section');
      return complete(input,format,promptVersion+'-section',Math.min(outputLimit,promptVersion==='practice-feedback-v22'?1000:350));
    };
    initial.writePractice=continuation('practice_whole',1700);
    return initial;
  }
  initial.evaluatePractice=continuation('practice_evaluation',1300);
  initial.repairOverview=continuation('practice_overview_repair',650);
  let summarised=false;
  initial.synthesiseFeedback=async ({messages:input,responseFormat:format})=>{
    if(summarised || format?.json_schema?.name!=='practice_overview' ||
       JSON.stringify({messages:input,responseFormat:format}).length>16000)
      throw new Error('Invalid practice overview');
    summarised=true;
    return complete(input,format,'practice-feedback-v20-overview',Math.min(outputLimit,650));
  };
  let retried=false;
  initial.repairFeedback=async ({messages:repairMessages,responseFormat:repairFormat})=>{
    if(retried || repairFormat?.json_schema?.name!=='repair_practice' ||
       JSON.stringify({messages:repairMessages,responseFormat:repairFormat}).length>12000)
      throw new Error('Invalid feedback repair');
    retried=true;
    return complete(repairMessages,repairFormat,'practice-feedback-v20-repair',Math.min(outputLimit,1100));
  };
  return initial;
}

