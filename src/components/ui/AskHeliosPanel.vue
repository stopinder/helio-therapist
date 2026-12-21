<template>
  <Teleport to="body">
  <Transition name="slide-right">
    <div
      v-if="isPanelOpen"
      id="ask-helios-panel"
      role="region"
      aria-labelledby="ask-helios-title"
      class="fixed bottom-0 right-0 z-40 min-w-0 md:max-w-[calc(100vw-16rem)] flex flex-col border-l border-border bg-surface shadow-overlay transition-all duration-300 ease-in-out"
      :class="isExpanded ? 'inset-x-0 top-16 md:left-64' : 'top-16'"
      :style="!isExpanded ? { width: 'min(100vw, ' + panelWidth + 'px)' } : {}"
      @keydown.esc="isAnswerFocused ? exitAnswerFocus() : closePanel()"
    >
      <div v-if="!isExpanded" class="absolute inset-y-0 left-0 w-1 cursor-col-resize hover:bg-accent/30 active:bg-accent/50" @mousedown="startResizing"></div>
      <header class="flex h-12 shrink-0 items-center justify-between border-b border-border-muted bg-surface-subtle px-4">
        <div class="flex min-w-0 items-center gap-2">
          <Sparkles class="h-5 w-5 shrink-0 text-accent" />
          <h2 id="ask-helios-title" class="type-body-medium font-semibold text-ink">Ask Helios</h2>
          <span v-if="isAnswerFocused" class="truncate text-[10px] font-medium uppercase tracking-wider text-ink-muted">Answer focus</span>
        </div>
        <div class="flex items-center gap-1">
          <button v-if="isAnswerFocused" type="button"
            class="rounded-control border border-border-muted px-2 py-1 text-[11px] font-medium text-ink-secondary hover:bg-surface-muted"
            title="Exit answer focus" @click="exitAnswerFocus">Exit focus</button>
          <button v-if="!isAnswerFocused" type="button" class="rounded-control p-1.5 text-ink-secondary hover:bg-surface-muted"
            :title="showHistory ? 'Back to chat' : 'Conversation history'" @click="showHistory = !showHistory">
            <History v-if="!showHistory" class="h-4 w-4" />
            <MessageSquare v-else class="h-4 w-4" />
          </button>
          <button type="button" class="rounded-control p-1.5 text-ink-secondary hover:bg-surface-muted"
            :title="isExpanded ? 'Restore size' : 'Expand to workspace'" @click="toggleExpand">
            <Maximize2 v-if="!isExpanded" class="h-4 w-4" />
            <Minimize2 v-else class="h-4 w-4" />
          </button>
          <button type="button" class="rounded-control p-1.5 text-ink-secondary hover:bg-surface-muted"
            title="Close panel" aria-label="Close Ask Helios" @click="closePanel"><X class="h-4 w-4" />
          </button>
        </div>
      </header>

      <div v-if="!isAnswerFocused" class="grid grid-cols-3 gap-1 border-b border-border-muted"
        :class="isExpanded ? 'p-1' : 'p-2'" role="tablist" aria-label="Ask Helios mode">
        <button v-for="tab in tabs" :key="tab.id" type="button" role="tab"
          class="rounded-control px-2 text-xs font-medium transition-colors"
          :class="[isExpanded ? 'py-1.5' : 'py-2', mode === tab.id ? 'bg-accent/10 text-accent border border-accent/20' : 'text-ink-secondary hover:bg-surface-muted']"
          :aria-selected="mode === tab.id" :disabled="isLoading"
          @click="changeMode(tab.id)">{{ tab.label }}</button>
      </div>

      <NiceGuidanceAccess v-if="mode === 'research' && !showHistory && !isAnswerFocused" />

      <div v-if="modeNotice && !isAnswerFocused" role="status" class="border-b border-border-muted bg-accent/10 px-4 py-2 text-xs text-ink-secondary">{{ modeNotice }}</div>

      <div v-if="mode === 'workspace' && clinicalContext && !showHistory && !isAnswerFocused"
        class="shrink-0 border-b border-border-muted bg-surface-subtle"
        :class="!showExpandedContextDetails ? 'px-4 py-2' : 'px-4 py-3'"
        data-testid="ask-helios-clinical-context">
        <div v-if="!showExpandedContextDetails" class="flex items-center justify-between gap-3" data-testid="ask-helios-clinical-context-compact">
          <div class="min-w-0 flex flex-wrap items-center gap-2 text-xs text-ink-secondary">
            <span class="shrink-0 text-[10px] font-bold uppercase tracking-wider text-accent">Clinical context</span>
            <span class="truncate font-semibold text-ink">{{ clinicalContext.clientName || 'Selected client' }}</span>
            <span class="text-ink-subtle">·</span>
            <span class="shrink-0">{{ clinicalLensLabel }}</span>
            <span class="text-ink-subtle">·</span>
            <span class="shrink-0">{{ clinicalWindowLabel }}</span>
            <span v-if="clinicalContext.sourceCount" class="hidden shrink-0 text-ink-muted lg:inline">· {{ clinicalContext.sourceCount }} source{{ clinicalContext.sourceCount === 1 ? '' : 's' }}</span>
          </div>
          <div class="flex shrink-0 items-center gap-3">
            <button type="button" class="text-[11px] font-medium text-accent hover:underline"
              @click="showExpandedContextDetails = true">Edit</button>
            <button type="button" class="text-[11px] font-medium text-ink-muted hover:text-ink"
              :disabled="isLoading" @click="clearClinicalContext">Clear</button>
          </div>
        </div>

        <template v-else>
          <div class="flex items-start justify-between gap-3">
            <div>
              <p class="text-[10px] font-bold uppercase tracking-wider text-accent">Clinical context</p>
              <p class="mt-1 text-sm font-semibold text-ink">{{ clinicalContext.clientName || 'Selected client' }}</p>
              <p class="mt-1 text-[11px] text-ink-muted">{{ clinicalContext.sourceCount ? clinicalContext.sourceCount + ' session source' + (clinicalContext.sourceCount === 1 ? '' : 's') + ' currently available' : 'Sources are checked when you ask a question.' }}</p>
            </div>
            <div class="flex items-center gap-3">
              <button type="button" class="text-[11px] font-medium text-accent hover:underline"
                @click="showExpandedContextDetails = false">Done</button>
              <button type="button" class="text-[11px] font-medium text-ink-muted hover:text-ink"
                :disabled="isLoading" @click="clearClinicalContext">Clear</button>
            </div>
          </div>
          <div class="mt-3 grid grid-cols-2 gap-2">
            <label class="text-[11px] text-ink-secondary">
              Perspective
              <select :value="clinicalContext.lens" class="mt-1 w-full rounded-control border border-border-muted bg-surface px-2 py-1.5 text-xs text-ink" :disabled="isLoading" @change="setClinicalContext({ lens: $event.target.value })">
                <option value="clinical">Clinical</option>
                <option value="integrative">Integrative</option>
                <option value="gentle_cbt">CBT</option>
                <option value="internal_family_systems">Internal Family Systems (IFS)</option>
                <option value="transactional_analysis">Transactional Analysis</option>
              </select>
            </label>
            <label class="text-[11px] text-ink-secondary">
              Evidence
              <select :value="clinicalContext.window" class="mt-1 w-full rounded-control border border-border-muted bg-surface px-2 py-1.5 text-xs text-ink" :disabled="isLoading" @change="setClinicalContext({ window: $event.target.value })">
                <option value="current">This session</option>
                <option value="last_three">Last 3</option>
                <option value="last_five">Last 5</option>
                <option value="history">Entire history</option>
              </select>
            </label>
          </div>
          <p class="mt-2 text-[10px] text-ink-muted">Only the selected client/session evidence is sent for this clinical question. Ask Helios does not write to the clinical record.</p>
        </template>
      </div>

      <div v-if="isRestoring" role="status" class="border-b border-border-muted px-4 py-2 text-xs text-ink-secondary">Restoring your saved conversation...</div>
      <div v-if="restoreError" role="alert" class="border-b border-border-muted px-4 py-3 text-xs text-state-danger">
        <p>{{ restoreError }}</p>
        <div class="mt-2 flex gap-3">
          <button type="button" class="font-medium underline" :disabled="isRestoring" @click="retryRestore">Retry restoration</button>
          <button type="button" class="font-medium underline" @click="clearConversation">Start a new chat</button>
        </div>
      </div>

      <div v-if="showHistory" class="min-h-0 flex-1 overflow-y-auto p-4">
        <h3 class="type-body-small font-bold uppercase tracking-wider text-ink-muted mb-4">Past Conversations</h3>
        <div v-if="conversations.length === 0" class="text-center py-8 text-ink-subtle italic">
          No previous conversations found.
        </div>
        <div class="space-y-2">
          <div v-for="conv in conversations" :key="conv.id"
            class="group flex items-center justify-between rounded-control border border-border-muted p-3 hover:bg-surface-muted cursor-pointer"
            :class="{ 'border-accent bg-accent/5': activeConversationId === conv.id }"
            @click="handleSelectConversation(conv.id)">
            <div class="flex-1 min-w-0 mr-2">
              <div class="type-body-small font-medium text-ink truncate">{{ conv.title }}</div>
              <div class="text-[10px] text-ink-subtle">{{ new Date(conv.updated_at).toLocaleDateString() }}</div>
            </div>
            <button type="button" class="opacity-0 group-hover:opacity-100 p-1 text-ink-muted hover:text-state-danger"
              title="Delete conversation" @click.stop="deleteConversation(conv.id)"><Trash2 class="h-4 w-4" /></button>
          </div>
        </div>
        <button type="button" class="mt-6 w-full py-2 type-body-small font-medium text-accent border border-accent/20 rounded-control hover:bg-accent/5"
          @click="handleSelectConversation(null)">Start New Conversation</button>
      </div>

      <div v-else ref="scrollContainer" class="min-h-0 flex-1 overflow-y-auto space-y-4"
        :class="isAnswerFocused ? 'p-5 md:p-8' : 'p-4'" aria-live="polite">
        <div v-if="messages.length === 0 && !showResearchHandoffDraft" class="flex h-full flex-col items-center justify-center text-center p-5">
          <div class="mb-4 rounded-full bg-accent/10 p-4"><Sparkles class="h-8 w-8 text-accent" /></div>
          <h3 class="type-body-large font-semibold text-ink">{{ welcomeHeading }}</h3>
          <p class="mt-2 text-sm text-ink-muted max-w-xs">{{ welcomeDescription }}</p>
          <div class="mt-5 grid w-full gap-2">
            <button v-for="example in currentExamples" :key="example" type="button"
              class="rounded-control border border-border-muted bg-surface-subtle p-2 text-xs text-left text-ink-secondary hover:border-accent"
              @click="input = example">{{ example }}</button>
          </div>
        </div>
        <template v-for="(msg, index) in messages" :key="index"><div v-if="!isAnswerFocused || index === focusAnswerIndex"
          class="flex flex-col" :data-ask-message-index="index"
          :class="isAnswerFocused ? 'items-stretch' : (msg.role === 'user' ? 'items-end' : 'items-start')">
          <button v-if="msg.role === 'assistant' && isExpanded && !isAnswerFocused" type="button"
            class="mb-1 self-start rounded-control px-2 py-1 text-[10px] font-medium text-ink-muted hover:bg-surface-muted hover:text-ink"
            title="Focus this answer" @click="focusAnswer(index)">Focus answer</button>
          <div class="rounded-2xl px-4 py-2.5 text-sm"
            :class="[
              msg.role === 'user'
                ? 'bg-action-primary text-on-action rounded-tr-none max-w-[92%]'
                : 'bg-surface-subtle text-ink rounded-tl-none border border-border-muted',
              msg.role === 'assistant' && isExpanded ? 'w-full max-w-5xl mx-auto' : '',
              msg.role === 'assistant' && !isExpanded ? 'max-w-[92%]' : ''
            ]">
            <p v-if="msg.role === 'assistant' && msg.generatedLens" class="mb-2 text-[11px] font-semibold text-ink-muted">Generated with {{ lensName(msg.generatedLens) }} · {{ windowName(msg.generatedWindow) }}<span v-if="clinicalContext && (msg.generatedLens !== clinicalContext.lens || msg.generatedWindow !== clinicalContext.window)" class="ml-2 text-state-warning">Previous perspective — regenerate to update</span></p>
            <div v-if="editingAnswerIndex === index" class="space-y-2">
              <label class="block text-xs font-semibold" :for="'ask-answer-edit-'+index">Therapist-edited copy</label>
              <textarea :id="'ask-answer-edit-'+index" v-model="editDraft" rows="12" class="w-full rounded-control border border-border-muted bg-surface p-3 text-sm text-ink" maxlength="12000"></textarea>
              <div class="flex gap-2"><button type="button" class="rounded-control bg-action-primary px-3 py-2 text-xs text-on-action" @click="saveEditedCopy(index)">Use edited copy</button><button type="button" class="rounded-control border border-border-muted px-3 py-2 text-xs" @click="editingAnswerIndex = -1">Cancel</button></div>
              <p class="text-xs text-ink-muted">Local copy only. The original saved AI answer remains unchanged.</p>
            </div>
            <div v-else class="whitespace-pre-wrap">{{ editedCopies[index] ?? msg.content }}</div>
            <p v-if="msg.role === 'assistant' && editedCopies[index] !== undefined" class="mt-2 text-xs text-ink-muted">Therapist-edited copy · original AI answer retained in conversation history</p>
            <div v-if="msg.references?.length" class="mt-3 pt-3 border-t border-border-muted/30">
              <h4 class="text-[10px] font-bold uppercase tracking-wider text-ink-muted mb-1.5">
                {{ mode === 'workspace' ? 'Workspace records' : researchReferenceHeading(msg.references) }}
              </h4>
              <ul class="space-y-1.5">
                <li v-for="(reference, rIndex) in msg.references" :key="rIndex" class="text-xs">
                  <router-link v-if="reference.url?.startsWith('/')"
                    :to="reference.url" class="text-accent hover:underline" @click="closePanel">{{ reference.title }}</router-link>
                  <a v-else :href="reference.url" target="_blank" rel="noopener noreferrer"
                    class="text-accent hover:underline inline-flex items-center gap-1">
                    {{ reference.title }} <ExternalLink class="h-3 w-3" aria-hidden="true" />
                  </a>
                  <div class="text-[10px] text-ink-subtle mt-0.5">{{ reference.citation }}</div>
                </li>
              </ul>
            </div>
            <p v-if="msg.warning" class="mt-2 text-xs text-state-danger">{{ msg.warning }}</p>
            <div v-if="mode === 'workspace' && msg.researchHandoff" class="mt-3 border-t border-border-muted pt-2">
              <button type="button" class="rounded-control border border-border-muted px-3 py-2 text-xs font-medium text-accent" :disabled="isLoading" @click="beginResearchHandoff(msg.researchHandoff)">
                Check research evidence
              </button>
              <p class="mt-1 text-[10px] text-ink-muted">Switches to Research with your question only; client records are not carried across.</p>
            </div>
            <div v-if="mode === 'workspace' && msg.documentSearch?.hasMore" class="mt-3 border-t border-border-muted pt-2">
              <button type="button" class="rounded-control border border-border-muted px-3 py-2 text-xs font-medium text-accent"
                :disabled="isLoading" @click="sendMessage('Show more documents')">Show next {{ Math.min(8, Math.max(0, msg.documentSearch.total - msg.documentSearch.shown)) }} documents</button>
            </div>
            <div v-if="msg.proposedAction?.type === 'create_reminder'" class="mt-3 border-t border-border-muted pt-2">
              <p class="text-xs text-ink-muted mb-2">Approve this change to your Today reminders?</p>
              <div class="flex flex-wrap gap-2">
                <button type="button" class="rounded-control bg-action-primary px-3 py-2 text-xs text-on-action disabled:opacity-50"
                  :disabled="isSavingAction" @click="confirmAction(index, msg)">Create reminder</button>
                <button type="button" class="rounded-control border border-border-muted px-3 py-2 text-xs"
                  :disabled="isSavingAction" @click="patchMessage(index, { proposedAction: null, actionStatus: 'Not created.' })">Cancel</button>
              </div>
            </div>
            <p v-if="msg.actionStatus" class="mt-2 text-xs text-ink-secondary">{{ msg.actionStatus }}</p>
            <div v-if="msg.role === 'assistant' && canSendToReflect(index, msg)" class="mt-3 border-t border-border-muted pt-2">
              <button type="button"
                class="rounded-control border border-border-muted px-3 py-2 text-xs font-medium text-accent disabled:opacity-50"
                :disabled="reflectionBridgeLoading || isLoading || !activeConversationId"
                @click="beginReflectionBridge(index)">
                {{ reflectionBridgeLoading && reflectionBridgeIndex===index ? 'Preparing reflection…' : 'Send to Reflect' }}
              </button>
              <p class="mt-1 text-[10px] text-ink-muted">Helios prepares a provisional reflection and optional map. Nothing is saved until you review and confirm it.</p>
            </div>
          </div>
          <div class="mt-1 flex flex-wrap items-center gap-2 px-1">
            <span class="text-[10px] text-ink-subtle">{{ msg.role === 'user' ? 'You' : 'Helios' }}</span>
            <template v-if="msg.role === 'assistant'">
              <button type="button" class="text-xs font-medium text-accent hover:underline" :aria-label="'Copy answer '+index" @click="copyAnswer(index)">Copy</button>
              <button type="button" class="text-xs font-medium text-accent hover:underline" :aria-label="'Edit answer '+index" @click="editAnswer(index)">Edit</button>
              <button v-if="mode === 'workspace' && clinicalContext" type="button" class="text-xs font-medium text-accent hover:underline" :disabled="isLoading" :aria-label="'Regenerate answer '+index" @click="regenerateAnswer(index)">Regenerate with {{ clinicalLensLabel }}</button>
              <button type="button" class="text-xs font-medium text-accent hover:underline" @click="isAnswerFocused ? exitAnswerFocus() : focusAnswer(index)">{{ isAnswerFocused ? 'Exit focus' : 'Focus' }}</button>
              <span v-if="copiedAnswerIndex === index" role="status" class="text-xs text-ink-muted">Copied</span>
            </template>
          </div>
        </div></template>
        <LiveDraft v-if="liveText" :text="liveText" />
          <div v-if="isLoading && !isAnswerFocused" class="flex flex-col items-start">
          <div class="bg-surface-subtle text-ink rounded-2xl rounded-tl-none border border-border-muted px-4 py-2.5">
            <div class="flex gap-1">
              <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-muted"></span>
              <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-muted [animation-delay:0.2s]"></span>
              <span class="h-1.5 w-1.5 animate-bounce rounded-full bg-ink-muted [animation-delay:0.4s]"></span>
            </div>
          </div>
        </div>
      </div>

      <footer v-if="!isAnswerFocused" class="shrink-0 border-t border-border-muted" :class="isExpanded ? 'p-2' : 'p-3'">
        <div v-if="mode === 'workspace' && !clinicalContext" class="mb-2">
          <label for="ask-helios-client" class="mb-1 block text-[11px] font-medium text-ink-secondary">
            Client for session preparation (optional)
          </label>
          <select id="ask-helios-client" :value="selectedClientId || ''"
            class="w-full rounded-control border border-border-muted bg-surface px-2 py-1.5 text-xs text-ink"
            :disabled="isLoading" @change="setSelectedClient($event.target.value)">
            <option value="">No client selected — general workspace</option>
            <option v-for="client in clients" :key="client.id" :value="client.id">{{ client.display_name }}</option>
          </select>
        </div>
        <div v-if="mode === 'workspace' && clinicalContext?.source === 'client_workspace' && !input && !isLoading && !isRestoring && !showHistory && !messages.length"
          class="mb-2 flex flex-wrap gap-2" role="group" aria-label="Suggested questions">
          <button v-for="question in clientQuestions" :key="question" type="button"
            class="rounded-control bg-state-selected px-2 py-1 text-left text-xs text-action-link"
            @click="input = question">{{ question }}</button>
        </div>
        <form class="relative" @submit.prevent="sendMessage">
          <div class="relative">
            <textarea v-model="input" :rows="isExpanded ? 1 : 2" maxlength="1200"
              data-testid="ask-helios-composer"
              class="block w-full resize-none rounded-[1.25rem] border border-border-muted bg-surface px-3 pr-20 text-sm text-ink placeholder:text-ink-subtle focus:border-accent focus:ring-1 focus:ring-accent"
              :class="isExpanded ? 'py-2' : 'py-2.5'"
              :placeholder="composerPlaceholder" :disabled="isLoading || isRestoring || !!restoreError" @keydown.enter.exact.prevent="sendMessage"></textarea>
            <div class="absolute bottom-2 right-2 flex items-center gap-1" data-testid="ask-helios-composer-actions">
              <WhisperMicButton
                data-testid="ask-helios-mic"
                :recording="askDictation.recording.value"
                :transcribing="askDictation.transcribing.value"
                :disabled="isLoading || isRestoring || !!restoreError"
                label="Dictate to Ask Helios"
                @toggle="askDictation.toggle()"
              />
              <button type="submit" title="Send to Ask Helios" aria-label="Send to Ask Helios" data-testid="ask-helios-send"
                class="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-action-primary text-on-action shadow-sm hover:bg-action-primary-hover disabled:opacity-40"
                :disabled="!input.trim() || isLoading || isRestoring || !!restoreError || askDictation.busy.value"><Send class="h-4 w-4" aria-hidden="true" /></button>
            </div>
          </div>
        </form>
        <p v-if="askDictation.error.value" class="mt-1 px-1 text-[10px] text-state-danger" role="alert">{{ askDictation.error.value }}</p>
        <div v-if="!isExpanded" class="mt-2 flex justify-between items-center px-1">
          <span class="text-[10px] text-ink-subtle">{{ footerText }}</span>
          <button v-if="messages.length" type="button"
            class="text-[10px] text-ink-muted hover:text-state-danger" :disabled="isLoading"
            @click="clearConversation">New chat</button>
        </div>
      </footer>
    </div>
  </Transition>
  </Teleport>
  <AskHeliosReflectionBridge
    v-if="reflectionBridgeDraft"
    :draft="reflectionBridgeDraft"
    :saving="reflectionBridgeSaving"
    :error="reflectionBridgeError"
    @cancel="closeReflectionBridge"
    @save="saveReflectionBridge"
  />
</template>

<script setup>
import LiveDraft from '../../components/ui/LiveDraft.vue'
import { liveRequest } from '../../lib/liveResponse.js'
const liveText = ref('')
function showDraft(text) { liveText.value = text }

import { computed, nextTick, ref, watch } from 'vue'
import { Sparkles, X, Maximize2, Minimize2, Send, ExternalLink, History, MessageSquare, Trash2 } from '@lucide/vue'
import { useAskHelios } from '../../composables/useAskHelios.js'
import { appendDictation, useWhisperDictation } from '../../composables/useWhisperDictation.js'
import { resolveAskHeliosMode } from '../../lib/askHeliosIntent.js'
import { authenticatedFetch } from '../../lib/api.js'
import NiceGuidanceAccess from './NiceGuidanceAccess.vue'
import AskHeliosReflectionBridge from './AskHeliosReflectionBridge.vue'
import WhisperMicButton from './WhisperMicButton.vue'
import { isNiceGuidanceRequest, researchReferenceHeading } from '../../lib/niceGuidance.js'

const tabs = [
  {
    id: 'workspace', label: 'Workspace', heading: 'Your practice, easier to navigate',
    description: 'Find appointments, unfinished work, documents and reminders. Select a client to prepare for a session.',
    placeholder: 'What needs my attention this week?',
    footer: 'Your records only · Read-only unless you approve a reminder',
    examples: ['What needs my attention this week?', 'Show my unfinished sessions', 'Find my documents']
  },
  {
    id: 'research', label: 'Research', heading: 'Clinical research with real sources',
    description: 'Investigate therapeutic approaches and review published evidence, with links to actual publications.',
    placeholder: 'What does the evidence say about…?',
    footer: 'PubMed + Europe PMC · AI allowance applies',
    examples: ['What do systematic reviews say about ERP for OCD?', 'Compare evidence for CBT and psychodynamic therapy', 'Find NICE guidance']
  },
  {
    id: 'reflect', label: 'Reflect', heading: 'A space to think',
    description: 'Explore a difficult interaction, a professional question or uncertainty. Avoid identifying clients.',
    placeholder: 'What would you like to reflect on?',
    footer: 'Private conversation · Not supervision · AI allowance applies',
    examples: ['Help me think about a difficult therapeutic interaction', 'Explore my uncertainty about a clinical boundary']
  }
]

const {
  isPanelOpen, isExpanded, panelWidth, mode, messages, conversations,
  activeConversationId, clients, selectedClientId, clinicalContext: askClinicalContext,
  closePanel, setWidth, toggleExpand, addMessage, clearConversation,
  selectConversation, deleteConversation, fetchConversations,
  setMode, assignConversationId, setSelectedClient, setClinicalContext, clearClinicalContext, patchMessage,
  isRestoring, restoreError, ensureConversationReady, retryRestore, getContextVersion, isContextCurrent
} = useAskHelios()
const clientQuestions = [
  'What has changed across recent sessions?',
  'What themes are emerging?',
  'What did we agree to revisit?'
]
const clinicalContext = askClinicalContext || ref(null)
const currentTab = computed(() => tabs.find(t => t.id === mode.value) || tabs[0])
const welcomeHeading = computed(() => clinicalContext.value && mode.value === 'workspace' ? 'Think with the selected clinical context' : currentTab.value.heading)
const welcomeDescription = computed(() => clinicalContext.value && mode.value === 'workspace'
  ? 'Ask what seems to be happening, what may be changing, what alternative explanations fit, or what deserves attention next.'
  : currentTab.value.description)
const currentExamples = computed(() => clinicalContext.value && mode.value === 'workspace'
  ? ['Help me understand what seems to be happening here.', 'What pattern is emerging across these sessions?', 'What might I be missing?', 'What should I explore next session?']
  : currentTab.value.examples)
const composerPlaceholder = computed(() => clinicalContext.value && mode.value === 'workspace' ? 'What would you like to understand about this work?' : currentTab.value.placeholder)
const footerText = computed(() => clinicalContext.value && mode.value === 'workspace'
  ? 'Selected clinical evidence · Therapist remains responsible'
  : currentTab.value.footer)
const clinicalLensLabel = computed(() => ({
  clinical: 'Clinical', general: 'Integrative',
  integrative: 'Integrative',
  gentle_cbt: 'CBT',
  internal_family_systems: 'IFS',
  transactional_analysis: 'TA'
})[clinicalContext.value?.lens] || 'Integrative')
const clinicalWindowLabel = computed(() => ({
  current: 'This session',
  last_three: 'Last 3',
  last_five: 'Last 5',
  history: 'Entire history'
})[clinicalContext.value?.window] || 'This session')
const latestAssistantIndex = computed(() => messages.value.findLastIndex(message => message.role === 'assistant'))
const input = ref('')
const askDictation = useWhisperDictation({
  onText: text => {
    input.value = appendDictation(input.value, text).slice(0, 1200)
  }
})
const isLoading = ref(false)
const isSavingAction = ref(false)
const reflectionBridgeDraft = ref(null)
const reflectionBridgeIndex = ref(-1)
const reflectionBridgeLoading = ref(false)
const reflectionBridgeSaving = ref(false)
const reflectionBridgeError = ref('')
const scrollContainer = ref(null)
const showHistory = ref(false)
const modeNotice = ref('')
const researchHandoffActive = ref(false)
const showResearchHandoffDraft = computed(() => mode.value === 'research' && researchHandoffActive.value && Boolean(input.value.trim()))
const showExpandedContextDetails = ref(false)
const focusAnswerIndex = ref(-1)
const isAnswerFocused = computed(() => focusAnswerIndex.value >= 0)
const editedCopies = ref({})
const editingAnswerIndex = ref(-1)
const editDraft = ref('')
const copiedAnswerIndex = ref(-1)
const lensNames = {clinical:'Clinical',general:'Integrative',integrative:'Integrative',gentle_cbt:'CBT',internal_family_systems:'IFS',transactional_analysis:'TA'}
const windowNames = {current:'This session',last_three:'Last 3',last_five:'Last 5',history:'Entire history'}
function lensName(lens) { return lensNames[lens] || 'Clinical perspective' }
function windowName(window) { return windowNames[window] || 'Selected evidence' }
function editAnswer(index) {
  if (messages.value[index]?.role !== 'assistant') return
  editDraft.value = String(editedCopies.value[index] ?? messages.value[index].content ?? '')
  editingAnswerIndex.value = index
}
function saveEditedCopy(index) {
  if (editingAnswerIndex.value !== index || !editDraft.value.trim()) return
  editedCopies.value = {...editedCopies.value,[index]:editDraft.value.trim()}
  editingAnswerIndex.value = -1
}
async function copyAnswer(index) {
  const content = String(editedCopies.value[index] ?? messages.value[index]?.content ?? '')
  if (!content) return
  try {
    await navigator.clipboard.writeText(content)
    copiedAnswerIndex.value = index
  } catch {
    editAnswer(index)
    modeNotice.value = 'Clipboard access was unavailable. Select and copy the answer from the editor.'
  }
}
function regenerateAnswer(index) {
  if (isLoading.value || !clinicalContext.value || messages.value[index]?.role !== 'assistant') return
  const question = [...messages.value.slice(0,index)].reverse().find(message => message.role === 'user')?.content
  if (!question) { modeNotice.value = 'Original question unavailable. Ask the question again under the new lens.'; return }
  exitAnswerFocus()
  void sendMessage(question, {regenerate:true})
}

function changeMode(next) {
  editedCopies.value = {}
  editingAnswerIndex.value = -1
  closeReflectionBridge()
  exitAnswerFocus()
  showExpandedContextDetails.value = false
  setMode(next)
  researchHandoffActive.value = false
  modeNotice.value = ''
  showHistory.value = false
  input.value = ''
}
function canSendToReflect(index, msg) {
  if (msg?.reflectionSaved || index !== latestAssistantIndex.value) return false
  if (mode.value === 'reflect') return true
  return mode.value === 'workspace' && Boolean(clinicalContext.value)
}
function closeReflectionBridge() {
  reflectionBridgeDraft.value = null
  reflectionBridgeIndex.value = -1
  reflectionBridgeError.value = ''
}
function beginResearchHandoff(query) {
  setMode('research')
  showHistory.value = false
  modeNotice.value = 'Switched to Research. Only the de-identified question is carried across; client records stay in Workspace.'
  input.value = String(query || '').slice(0, 1200)
  researchHandoffActive.value = true
}
function focusAnswer(index) {
  if (messages.value[index]?.role !== 'assistant') return
  if (!isExpanded.value) toggleExpand()
  showHistory.value = false
  showExpandedContextDetails.value = false
  focusAnswerIndex.value = index
  void scrollToMessageStart(index)
}
function exitAnswerFocus() {
  focusAnswerIndex.value = -1
}
function startResizing(e) {
  e.preventDefault()
  const startX = e.clientX
  const original = panelWidth.value
  const onMove = event => setWidth(original + startX - event.clientX)
  const onUp = () => {
    document.removeEventListener('mousemove', onMove)
    document.removeEventListener('mouseup', onUp)
  }
  document.addEventListener('mousemove', onMove)
  document.addEventListener('mouseup', onUp)
}
async function scrollToMessageStart(index) {
  const targetMessage = messages.value[index]
  await nextTick()
  // A pending render must not scroll a closed panel or a different/restoring
  // conversation. Only the chat pane moves, never the surrounding workspace.
  if (!isPanelOpen.value || showHistory.value || isRestoring.value || restoreError.value ||
      !targetMessage || messages.value[index] !== targetMessage) return
  const container = scrollContainer.value
  const message = container?.querySelector('[data-ask-message-index="' + index + '"]')
  if (!container || !message) return
  container.scrollTop += message.getBoundingClientRect().top - container.getBoundingClientRect().top
}
async function scrollToLatestAnswer() {
  const index = messages.value.findLastIndex(m => m.role === 'assistant')
  if (index >= 0) await scrollToMessageStart(index)
  else if (messages.value.length) await scrollToMessageStart(messages.value.length - 1)
}
// Opening precedes async restoration. Position the latest answer only after
// restoration and rendering finish, including a return from the history list.
// Do not watch messages deeply: background metadata updates must not interrupt
// someone deliberately scrolling up to read an earlier answer.
watch(mode, next => { if (next !== 'research') researchHandoffActive.value = false })
watch(activeConversationId, () => { editedCopies.value = {}; editingAnswerIndex.value = -1 })
watch(isPanelOpen, open => {
  if (!open) {
    closeReflectionBridge()
    exitAnswerFocus()
    showExpandedContextDetails.value = false
  }
})
watch(isExpanded, expanded => {
  if (!expanded) {
    exitAnswerFocus()
    showExpandedContextDetails.value = false
  } else {
    showExpandedContextDetails.value = false
  }
})
watch(
  [isPanelOpen, showHistory, isRestoring, activeConversationId, restoreError],
  ([open, history, restoring, , error]) => {
    if (open && !history && !restoring && !error) void scrollToLatestAnswer()
  },
  { flush: 'post', immediate: true }
)
async function handleSelectConversation(id) {
  await selectConversation(id)
  showHistory.value = false
}
async function confirmAction(index, msg) {
  if (isSavingAction.value || msg.proposedAction?.type !== 'create_reminder') return
  isSavingAction.value = true
  const action = msg.proposedAction
  try {
    const resp = await authenticatedFetch('/api/ai/actions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...action, confirmed: true })
    })
    if (!resp.ok) throw new Error('Reminder was not saved')
    patchMessage(index, { proposedAction: null, actionStatus: 'Reminder created. Open Today to see it.' })
  } catch {
    patchMessage(index, { actionStatus: 'The reminder could not be saved. You may retry.' })
  } finally { isSavingAction.value = false }
}
async function beginReflectionBridge(index) {
  if (reflectionBridgeLoading.value || !activeConversationId.value) return
  reflectionBridgeLoading.value = true
  reflectionBridgeIndex.value = index
  reflectionBridgeError.value = ''
  try {
    const resp = await authenticatedFetch('/api/ai/reflection-draft', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ conversationId: activeConversationId.value })
    })
    const payload = await resp.json().catch(() => ({}))
    if (!resp.ok || !payload?.data) throw new Error(payload?.error?.message || 'Helios could not prepare this reflection draft.')
    reflectionBridgeDraft.value = payload.data
  } catch (error) {
    patchMessage(index, { actionStatus: error.message || 'Helios could not prepare this reflection draft.' })
    reflectionBridgeIndex.value = -1
  } finally { reflectionBridgeLoading.value = false }
}
async function saveReflectionBridge(reviewed) {
  if (reflectionBridgeSaving.value || !reflectionBridgeDraft.value) return
  reflectionBridgeSaving.value = true
  reflectionBridgeError.value = ''
  try {
    const resp = await authenticatedFetch('/api/ai/actions', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type: 'save_private_reflection_draft',
        ...reviewed,
        confirmed: true
      })
    })
    const payload = await resp.json().catch(() => ({}))
    if (!resp.ok) throw new Error(typeof payload?.error === 'string' ? payload.error : 'Unable to save reflection')
    const index = reflectionBridgeIndex.value
    if (index >= 0) patchMessage(index, {
      reflectionSaved: true,
      actionStatus: 'Saved to Reflect. Included mapping can now contribute to Practice Map.'
    })
    closeReflectionBridge()
  } catch (error) {
    reflectionBridgeError.value = error.message || 'Unable to save reflection. Review the fields and retry.'
  } finally { reflectionBridgeSaving.value = false }
}
async function sendMessage(override = null, options = {}) {
  // Vue passes an event object for submit handlers; only a deliberate string
  // argument is a programmatic follow-up search.
  const text = typeof override === 'string' ? override.trim() : input.value.trim()
  if (!text || isLoading.value || isRestoring.value || restoreError.value) return
  // Wait for the owned conversation ID/history before deciding the destination.
  // A failed restore must never become an implicit new document search.
  if (!(await ensureConversationReady())) return
  if (isLoading.value) return
  // Natural-language questions about the practice must never accidentally
  // become a PubMed search simply because Research was previously selected.
  const lastWorkspaceTask = mode.value === 'workspace' && messages.value.at(-1)?.documentSearch ? 'documents' : null
  const sentMode = resolveAskHeliosMode(text, mode.value, { lastWorkspaceTask })
  if (sentMode !== mode.value) {
    setMode(sentMode) // starts a fresh, correctly scoped conversation
    showHistory.value = false
    modeNotice.value = sentMode === 'workspace'
      ? 'Switched to Workspace: this question concerns your practice, not published research.'
      : isNiceGuidanceRequest(text)
        ? 'Switched to Research: NICE links open the official source; no guideline text is loaded.'
        : 'Switched to Research: this question requests published evidence.'
  } else {
    modeNotice.value = ''
  }
  const existingId = activeConversationId.value
  const requestVersion = getContextVersion()
  // Document task context is recovered by the authenticated API from the
  // persisted conversation, including after browser refresh or reopening.
  // A change in lens must not let an earlier AI formulation contaminate the new answer.
  const earlierAssistant = [...messages.value].reverse().find(m => m.role === 'assistant' && m.generatedLens)
  const lensChanged = sentMode === 'workspace' && clinicalContext.value &&
    earlierAssistant && earlierAssistant.generatedLens !== clinicalContext.value.lens
  const history = options.regenerate || lensChanged ? [] : messages.value.filter(m => ['user', 'assistant'].includes(m.role))
    .slice(-6).map(m => ({ role: m.role, content: m.content }))
  input.value = ''
  addMessage({ role: 'user', content: text })
  isLoading.value = true
  await scrollToMessageStart(messages.value.length - 1)
  try {
    const route = sentMode === 'research' ? '/api/ai/research' : '/api/ai/assist'
    const resp = await liveRequest(authenticatedFetch, route, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        mode: sentMode, query: text, conversationId: existingId, history,
        regenerate: options.regenerate === true,
        clientId: sentMode === 'workspace' ? selectedClientId.value : null,
        clinicalContext: sentMode === 'workspace' ? clinicalContext.value : null,
        // The server revalidates any selected client/session scope against the signed-in therapist.
      })
    }, text => { if (isContextCurrent(requestVersion) || !text) showDraft(text) })
    const data = await resp.json()
    if (!isContextCurrent(requestVersion)) return
    if (!resp.ok) {
      const message = typeof data.error === 'string' ? data.error : data.error?.message
      throw new Error(message || 'Ask Helios is temporarily unavailable.')
    }
    addMessage({
      role: 'assistant', content: data.answer, references: data.references || [],
      proposedAction: data.proposedAction || null, warning: data.warning,
      documentSearch: data.documentSearch || null,
      researchHandoff: data.clinicalContext?.researchHandoff || null,
      generatedLens: data.clinicalContext?.lens || null,
      generatedWindow: data.clinicalContext?.window || null
    })
    if (data.clinicalContext && clinicalContext.value) setClinicalContext(data.clinicalContext)
    if (data.saved !== false && data.conversationId) {
      assignConversationId(data.conversationId)
      fetchConversations()
    }
    await scrollToMessageStart(messages.value.length - 1)
  } catch (error) {
    if (!isContextCurrent(requestVersion)) return
    addMessage({ role: 'assistant', content: 'I could not complete that request. ' + error.message })
    await scrollToMessageStart(messages.value.length - 1)
  } finally { isLoading.value = false }
}
</script>

<style scoped>
.slide-right-enter-active,
.slide-right-leave-active { transition: transform 0.3s ease-in-out, opacity 0.3s ease-in-out; }
.slide-right-enter-from,
.slide-right-leave-to { transform: translateX(100%); opacity: 0; }
</style>

