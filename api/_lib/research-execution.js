import OpenAI from 'openai';
import { getSupabaseClient } from './supabase.js';
import { reserveAiBudget } from './ai-budget.js';
import { AI_FEATURES, getTextModel, buildUsageRecord, buildTemperatureParams, buildTokenLimitParams, buildAskHeliosReasoningParams } from './ai-execution.js';
import { executeResearchSession } from './research-session.js';
import { searchResearchDetailed } from './research-retrieval.js';
import { researchError } from './research-queries.js';

import { completeChat } from './live-response.js'
export async function runResearchAI({ delta, userId, query, history }) {
  if (!process.env.OPENAI_API_KEY) throw researchError('AI_PROVIDER_NOT_CONFIGURED', 'Research is not configured', 503);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(researchError('RESEARCH_TIMEOUT', 'The research request timed out', 504)), 55000);
  const client = new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 14000, maxRetries: 0 });
  try {
    return await executeResearchSession({ delta, userId, query, history,
      reserve: reserveAiBudget, freeModel: getTextModel(AI_FEATURES.ASK_HELIOS_RESEARCH, null, true), paidModel: getTextModel(AI_FEATURES.ASK_HELIOS_RESEARCH, null, false),
      signal: controller.signal, search: searchResearchDetailed,
      provider: ({ model, messages, maxTokens, signal, onText }) => completeChat(client, {
        model, messages, response_format: { type: 'json_object' },
        ...buildAskHeliosReasoningParams(model), ...buildTemperatureParams(model, 0.1), ...buildTokenLimitParams(model, maxTokens)
      }, onText, { signal }),
      recordUsage: async args => {
        const { error } = await getSupabaseClient().from('ai_usage_events').insert(buildUsageRecord(args));
        if (error) console.error('[Research] usage logging unavailable');
      }
    });
  } catch (error) {
    if (controller.signal.aborted) throw controller.signal.reason;
    throw error;
  } finally { clearTimeout(timer); }
}

