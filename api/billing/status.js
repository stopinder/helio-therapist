import { professionalPass } from '../_lib/professional-pass.js';
import { requireAuthenticatedUser } from '../_lib/supabase.js';
import { hasLegacyAccess, hasWorkspaceAccess } from '../_lib/billing-access.js';
import { resolvePlanEntitlements } from '../_lib/plan-entitlements.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'private, no-store');
  const start = req.method === 'POST' && req.body?.action === 'start-trial';
  if (!start && req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });
  try {
    const { supabase, user } = await requireAuthenticatedUser(req);
    const { data, error } = await supabase.from('therapist_subscriptions')
      .select('status,trial_ends_at,current_period_ends_at,cancel_at_period_end,stripe_price_id')
      .eq('therapist_id', user.id).maybeSingle();
    if (error) throw error;
    const pass = !data && !hasLegacyAccess(user) ? await professionalPass(supabase, user, start) : null;
    if (start && !pass?.active) return res.status(409).json({ error: 'Trial unavailable for this account.' });
    const entitlement = resolvePlanEntitlements({ user, subscription: data, pass });
    return res.status(200).json({
      pass,
      subscription: data || null,
      hasWorkspaceAccess: hasWorkspaceAccess(user, data),
      plan: entitlement.plan,
      activeClientLimit: entitlement.activeClientLimit,
      legacyAccess: hasLegacyAccess(user)
    });
  } catch (error) {
    console.error('[Billing Status]', error.message);
    return res.status(error.status || 500).json({ error: error.status === 401 ? error.message : 'Unable to load subscription' });
  }
}
