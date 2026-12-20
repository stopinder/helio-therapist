import { getSupabaseClient } from './supabase.js';

// Product allowance: 20 advanced AI actions per UTC calendar month.
// Always let the database decide whether an account is Free, paid or grandfathered.
export const FREE_AI_MONTHLY_ACTIONS = 20;
export const FREE_AI_MAX_INPUT_CHARS = 12_000;
export const FREE_AI_MAX_OUTPUT_TOKENS = 1_000;
export const FREE_AI_TEXT_MODEL = 'gpt-4o-mini';

const BUDGET_ERRORS = {
  PASS_AI_LIMIT: [429, 'Your 60 trial AI actions are used. You still have access to your records.'],
  FREE_AI_MONTHLY_LIMIT: [429, 'You’ve used your 20 advanced AI actions this month. Standard session summaries are still available.'],
  FREE_AI_GLOBAL_LIMIT: [503, 'Free AI is temporarily at capacity. Your workspace remains available; Professional AI is unaffected.'],
  FREE_AI_INPUT_TOO_LARGE: [413, 'This request is too long for the Free AI allowance. Shorten the text or upgrade to Professional.'],
  AI_FEATURE_NOT_ALLOWED: [403, 'This AI feature is not included in your current allowance.'],
  DICTATION_FREE_MONTHLY_LIMIT_EXCEEDED: [429, "You've reached the Free plan's monthly dictation allowance. Dictation resets next month, or you can upgrade to Professional for a larger allowance."],
  DICTATION_PROFESSIONAL_MONTHLY_LIMIT_EXCEEDED: [429, "You've reached this month's Professional dictation fair-use allowance. Dictation resets next month."],
  DICTATION_FREE_GLOBAL_LIMIT: [503, 'Free dictation has reached this month\'s service allowance. You can continue typing, or upgrade to Professional for a larger dictation allowance.'],
  DICTATION_RATE_LIMIT_EXCEEDED: [429, 'Please wait a few minutes before starting another dictation.']
};
export function budgetError(code, status, message) {
  const error = new Error(message);
  error.code = code;
  error.status = status;
  return error;
}

/**
 * Atomically reserves the Free credit in Postgres before any provider request.
 * Returns null for paid/legacy accounts; 0 for a standard summary or 1..20 for a Free reservation.
 * A failed provider call STILL consumes the credit, preventing billing loopholes.
 */
export async function reserveAiBudget({
  userId, feature, requestChars = 0, maxOutputTokens = 0,
  supabase = getSupabaseClient()
}) {
  if (!userId || !feature) throw budgetError('AI_BUDGET_UNAVAILABLE', 503, 'AI allowance could not be checked.');
  let response;
  try {
    response = await supabase.rpc('reserve_free_ai_action', {
      p_user_id: userId,
      p_feature: feature,
      p_request_chars: requestChars,
      p_max_output_tokens: maxOutputTokens
    });
  } catch (error) {
    throw budgetError('AI_BUDGET_UNAVAILABLE', 503, 'AI allowance could not be checked.');
  }
  if (response?.error) {
    for (const [code, [status, message]] of Object.entries(BUDGET_ERRORS)) {
      if (String(response.error.message || '').includes(code)) throw budgetError(code, status, message);
    }
    throw budgetError('AI_BUDGET_UNAVAILABLE', 503, 'AI allowance could not be checked.');
  }
  const used = response?.data;
  if (used === null) return null;
  if (feature === 'client.standard_summary' && used === 0) return 0;
  if (Number.isInteger(used) && used >= 1 && used <= FREE_AI_MONTHLY_ACTIONS) return used;
  throw budgetError('AI_BUDGET_UNAVAILABLE', 503, 'AI allowance could not be checked.');
}

export function isBudgetError(error) {
  return Boolean(error?.code && (error.code in BUDGET_ERRORS || error.code === 'AI_BUDGET_UNAVAILABLE'));
}

export async function reserveDictationUsage({ userId, durationSeconds, supabase = getSupabaseClient() }) {
  if (!userId) throw budgetError('AI_BUDGET_UNAVAILABLE', 503, 'AI allowance could not be checked.');
  let response;
  try {
    response = await supabase.rpc('reserve_dictation_usage', {
      p_user_id: userId,
      p_duration_seconds: Math.ceil(durationSeconds)
    });
  } catch (error) {
    throw budgetError('AI_BUDGET_UNAVAILABLE', 503, 'AI allowance could not be checked.');
  }
  if (response?.error) {
    for (const [code, [status, message]] of Object.entries(BUDGET_ERRORS)) {
      if (String(response.error.message || '').includes(code)) throw budgetError(code, status, message);
    }
    throw budgetError('AI_BUDGET_UNAVAILABLE', 503, 'AI allowance could not be checked.');
  }
  const data = response?.data;
  if (!data || !['free','professional'].includes(data.plan) || !Number.isFinite(Number(data.secondsUsed)) || !Number.isFinite(Number(data.secondsLimit))) {
    throw budgetError('AI_BUDGET_UNAVAILABLE', 503, 'AI allowance could not be checked.');
  }
  return {
    plan: data.plan,
    periodStart: data.periodStart,
    secondsUsed: Number(data.secondsUsed),
    secondsLimit: Number(data.secondsLimit),
    secondsRemaining: Number(data.secondsRemaining || 0),
    freePoolSecondsUsed: data.freePoolSecondsUsed == null ? null : Number(data.freePoolSecondsUsed),
    freePoolSecondsLimit: data.freePoolSecondsLimit == null ? null : Number(data.freePoolSecondsLimit),
    freePoolBudgetGbpPence: data.freePoolBudgetGbpPence == null ? null : Number(data.freePoolBudgetGbpPence)
  };
}
