import { describe, it, expect, vi, beforeEach } from 'vitest'
import { mount } from '@vue/test-utils'
import ClientWorkspaceHeader from '../ClientWorkspaceHeader.vue'
import { createOrResumeSession } from '../../../lib/sessions.js'
import { useRouter } from 'vue-router'

vi.mock('../../../lib/sessions.js', () => ({
  createOrResumeSession: vi.fn(),
  listSessions: vi.fn(() => Promise.resolve([]))
}))

vi.mock('../../../lib/clients.js', () => ({
  setClientArchived: vi.fn()
}))

vi.mock('../../../lib/clientSupervision.js', () => ({
  getPrivateReflectionsForClient: vi.fn()
}))

vi.mock('vue-router', () => ({
  useRouter: vi.fn()
}))

describe('ClientWorkspaceHeader', () => {
  let router
  const client = { id: 'c1', display_name: 'Vanya', archived: false }

  beforeEach(() => {
    vi.clearAllMocks()
    router = { push: vi.fn() }
    useRouter.mockReturnValue(router)
  })

  it('prioritises pending reviews without creating a session and hides the action on archive', async () => {
    const wrapper = mount(ClientWorkspaceHeader, { props: { client } })
    const action = () => wrapper.find('[data-testid="open-clinical-workspace"]')
    expect(action().text()).toBe('Add session notes')
    await wrapper.setProps({ hasSessions: true })
    expect(action().text()).toBe('Add session notes')
    await wrapper.setProps({ activeSession: { id: 'active' } })
    expect(action().text()).toBe('Continue session notes')
    const reviewSession = { id: 'review' }
    await wrapper.setProps({ reviewSession })
    expect(action().text()).toBe('Review session notes')
    await action().trigger('click')
    expect(wrapper.emitted('review')).toEqual([[reviewSession]])
    expect(createOrResumeSession).not.toHaveBeenCalled()
    await wrapper.setProps({ client: { ...client, archived: true } })
    expect(action().exists()).toBe(false)
  })

  it('A. activeSession wins when it is the newest unresolved workspace', async () => {
    const activeSession = { id: 's-active', status: 'in_progress', startedAt: '2026-10-28T11:00:00Z' }
    const unresolvedSession = { id: 's-unresolved', status: 'completed', workflowStatus: 'needs_review', startedAt: '2026-10-27T11:00:00Z' }
    
    const wrapper = mount(ClientWorkspaceHeader, {
      props: {
        client,
        activeSession,
        unresolvedSession
      }
    })

    await wrapper.find('[data-testid="open-clinical-workspace"]').trigger('click')

    expect(router.push).toHaveBeenCalledWith({
      name: 'SessionWorkspace',
      params: { clientId: 'c1', sessionId: 's-active' }
    })
    expect(createOrResumeSession).not.toHaveBeenCalled()
  })

  it('A2. newer source-ready transcript encounter wins over an older active session', async () => {
    const activeSession = { id: 's-active', status: 'in_progress', startedAt: '2026-10-27T11:00:00Z' }
    const unresolvedSession = { id: 's-source', status: 'source_ready', workflowStatus: 'transcript_received', startedAt: '2026-10-28T11:00:00Z' }

    const wrapper = mount(ClientWorkspaceHeader, {
      props: {
        client,
        activeSession,
        unresolvedSession
      }
    })

    await wrapper.find('[data-testid="open-clinical-workspace"]').trigger('click')

    expect(router.push).toHaveBeenCalledWith({
      name: 'SessionWorkspace',
      params: { clientId: 'c1', sessionId: 's-source' }
    })
    expect(createOrResumeSession).not.toHaveBeenCalled()
  })

  it('B. unresolved completed session is opened directly and createOrResumeSession is NOT called', async () => {
    const unresolvedSession = { id: 's-unresolved', status: 'completed', workflowStatus: 'needs_review' }
    
    const wrapper = mount(ClientWorkspaceHeader, {
      props: {
        client,
        activeSession: null,
        unresolvedSession
      }
    })

    await wrapper.find('[data-testid="open-clinical-workspace"]').trigger('click')

    expect(router.push).toHaveBeenCalledWith({
      name: 'SessionWorkspace',
      params: { clientId: 'c1', sessionId: 's-unresolved' }
    })
    expect(createOrResumeSession).not.toHaveBeenCalled()
  })

  it('C. when neither active nor unresolved session exists, createOrResumeSession IS called', async () => {
    createOrResumeSession.mockResolvedValue({ session: { id: 's-new' } })

    const wrapper = mount(ClientWorkspaceHeader, {
      props: {
        client,
        activeSession: null,
        unresolvedSession: null
      }
    })

    await wrapper.find('[data-testid="open-clinical-workspace"]').trigger('click')

    expect(createOrResumeSession).not.toHaveBeenCalled()
    await wrapper.find('form[aria-label="Add session notes"]').trigger('submit')
    expect(createOrResumeSession).toHaveBeenCalledWith('c1', {occurredAt:expect.any(String)})
    expect(router.push).toHaveBeenCalledWith({
      name: 'SessionWorkspace',
      params: { clientId: 'c1', sessionId: 's-new' }
    })
  })

  it('D. approved/no_further_action completed sessions do not block creation (handled by ClientWorkspace.vue passing null for unresolvedSession)', async () => {
    // This test ensures that if unresolvedSession is null (because ClientWorkspace didn't find one),
    // it falls back to createOrResumeSession
    createOrResumeSession.mockResolvedValue({ session: { id: 's-new' } })

    const wrapper = mount(ClientWorkspaceHeader, {
      props: {
        client,
        activeSession: null,
        unresolvedSession: null
      }
    })

    await wrapper.find('[data-testid="open-clinical-workspace"]').trigger('click')

    expect(createOrResumeSession).not.toHaveBeenCalled()
    await wrapper.find('form[aria-label="Add session notes"]').trigger('submit')
    expect(createOrResumeSession).toHaveBeenCalledWith('c1', {occurredAt:expect.any(String)})
  })
})


describe('Explicit session notes confirmation',()=>{
  const client={id:'c1',display_name:'Daniel Reed',archived:false}
  beforeEach(()=>{vi.clearAllMocks();useRouter.mockReturnValue({push:vi.fn()})})
  it('appointment navigation pre-fills the encounter without creating anything; cancel changes nothing',async()=>{
    const wrapper=mount(ClientWorkspaceHeader,{props:{client,requestedNoteAt:'2026-01-02T10:30:00Z'}})
    expect(wrapper.find('form[aria-label="Add session notes"]').exists()).toBe(true)
    expect(wrapper.find('input[type="datetime-local"]').element.value).not.toBe('')
    expect(createOrResumeSession).not.toHaveBeenCalled()
    await wrapper.findAll('button').find(b=>b.text()==='Cancel').trigger('click')
    expect(wrapper.find('form[aria-label="Add session notes"]').exists()).toBe(false)
    expect(createOrResumeSession).not.toHaveBeenCalled()
  })
  it('future encounters cannot create a draft',async()=>{
    const wrapper=mount(ClientWorkspaceHeader,{props:{client}})
    await wrapper.find('[data-testid="open-clinical-workspace"]').trigger('click')
    await wrapper.find('input[type="datetime-local"]').setValue('2099-01-02T10:30')
    await wrapper.find('form[aria-label="Add session notes"]').trigger('submit')
    expect(createOrResumeSession).not.toHaveBeenCalled()
    expect(wrapper.text()).toContain('not in the future')
  })
})
