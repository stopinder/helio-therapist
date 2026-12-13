import { expect, it, vi } from 'vitest'
import handler from '../../api/zoom/transcripts.js'
import { requireAuthenticatedUser } from '../../api/_lib/supabase.js'

vi.mock('../../api/_lib/supabase.js', () => ({ requireAuthenticatedUser: vi.fn(), getSupabaseUserClient: vi.fn() }))

it('returns only the current practitioner’s visible unassigned count', async () => {
  const rows = [
    { id: 'open' }, { client_id: 'assigned' }, { session_ref: 'linked' },
    { inbox_archived_at: 'archived' }, { completed_at: 'done' },
    { attention_cleared_at: 'cleared' }, { source_review: {state: 'separated'} }
  ]
  const query = {
    select: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(),
    order: vi.fn().mockResolvedValue({data:rows})
  }
  requireAuthenticatedUser.mockResolvedValue({ user:{id:'owner'}, supabase:{from:()=>query} })
  const res = {setHeader:vi.fn(), status:vi.fn().mockReturnThis(), json:vi.fn()}
  await handler({method:'GET', query:{count:'unassigned'}}, res)
  expect(query.eq).toHaveBeenCalledWith('therapist_user_id','owner')
  expect(query.is).toHaveBeenCalledWith('deleted_at',null)
  expect(query.select.mock.calls[0][0]).toContain('session_ref')
  expect(res.json).toHaveBeenCalledWith({count:1})
})
