// Service client only. The caller supplies the identity from verified auth.
export async function professionalPass(db, user, start = false) {
  const { data, error } = await db.rpc('professional_pass', {
    p_user_id: user.id, p_start: start
  })
  // Existing Free accounts must keep working during a staggered rollout.
  if (!start && error?.code === 'PGRST202') return null
  if (error) throw error
  return data
}
