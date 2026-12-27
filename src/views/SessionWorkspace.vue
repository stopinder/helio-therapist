<template>
  <div class="flex flex-col h-full bg-surface-canvas">
    <div v-if="cameFromInbox" class="px-inline-lg py-stack-sm border-b border-border bg-surface">
      <RouterLink :to="inboxReturnDestination" class="text-body-sm font-medium text-action-link hover:underline">Back to Transcript Inbox</RouterLink>
    </div>
    <div v-if="cameFromClientTranscripts" class="px-inline-lg py-stack-sm border-b border-border bg-surface">
      <RouterLink :to="{ name: 'ClientWorkspace', params: { clientId: route.params.clientId }, query: { tab: 'Transcripts' } }" class="text-body-sm font-medium text-action-link hover:underline">Back to client transcripts</RouterLink>
    </div>
    <div v-if="loading" class="flex-1 flex items-center justify-center"><div class="text-ink-muted flex flex-col items-center gap-2"><span class="w-8 h-8 border-4 border-state-selected border-t-transparent rounded-full animate-spin"></span><p>Loading session…</p></div></div>
    <div v-else-if="error" class="flex-1 flex items-center justify-center p-inline-lg"><div class="max-w-md w-full bg-surface p-inline-lg py-stack-lg rounded-card shadow-sm border border-state-danger/20 text-center"><h2 class="text-h2 font-semibold text-state-danger mb-2">Error</h2><p class="text-ink-secondary mb-6">{{ error }}</p><button @click="loadSession" class="button-primary">Try Again</button></div></div>
    <template v-else-if="session">
      <SessionWorkspaceHeader :session="workspaceSession" :return-tab="section==='Reflection' ? 'Reflect' : 'Session history'" />
      <ClientDocumentComposer v-if="preparingClient" :key="session.id" :client="client" :client-email="client.email || ''" :anchor-id="session.id" :preferred-lens="summaryLens" initial-document-type="session_summary" @close="preparingClient=false" @show-documents="preparingClient=false; router.push({name:'ClientWorkspace',params:{clientId:client.id},hash:'#section-documents'})" />
      <NewDocument v-if="choosingDocument && client && !client.archived" :key="session.id" :client="client" :anchor-id="session.id" @close="choosingDocument=false" />
      <div class="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-inline-lg py-1">
        <nav class="ui-tabs" aria-label="Session">
          <button v-for="tab in ['Notes','Transcript','Reflection']" :key="tab" type="button"
            :aria-pressed="section===tab" @click="navigateSection(tab)"
            class="border-b-2 min-h-touch px-3 text-body-sm font-semibold"
            :class="section===tab ? 'border-action-link text-action-link' : 'border-transparent text-ink-muted hover:bg-surface-subtle'">{{ tab }}</button>
        </nav>
        <details class="relative">
          <summary class="cursor-pointer text-body-sm text-action-link">More options</summary>
          <div class="absolute right-0 z-30 grid w-60 gap-3 rounded-panel border border-border bg-surface p-4 shadow-lg">
            <button v-if="client && !client.archived" class="button-secondary" @click="choosingDocument=true; $event.currentTarget.closest('details').open=false">Create document</button>
            <RouterLink class="text-action-link" :to="{ name:'ClientWorkspace',params:{clientId:session.clientId},query:{tab:'Session history'}}">Session history</RouterLink>
            <HelpLink topic="session-material" label="How summaries and clinical records work" />
          </div>
        </details>
      </div>
      <div ref="sessionScrollContainer" class="flex-1 overflow-auto workspace-content" @scroll.passive="handleSessionScroll">
        <div class="mx-auto max-w-4xl pb-24">
          <section v-if="section==='Transcript'" class="space-y-4">
            <div class="flex justify-between gap-2"><h2 class="text-h2 font-serif">Transcript</h2>
              <button class="text-action-link" @click="navigateSection('Notes')">Back to notes</button>
            </div>
            <div class="rounded-panel border border-border bg-surface p-4">
                  <div v-if="transcriptLoading" class="flex items-center justify-center p-8"><span class="w-6 h-6 border-2 border-state-selected border-t-transparent rounded-full animate-spin"></span></div>
                  <div v-else-if="transcriptError" class="text-state-danger text-body-sm p-4 text-center">{{ transcriptError }}</div>
                  <div v-else-if="!transcript" class="space-y-3">
                    <p>No transcript is linked to this session. You can still write or dictate notes without recording.</p>
                    <div class="flex flex-wrap gap-2">
                      <button type="button" class="button-secondary" @click="navigateSection('Notes')">Back to notes</button>
                      <RouterLink v-if="!client?.archived" class="button-secondary" :to="{name:'Transcripts',query:{import:'paste',returnClientId:session.clientId}}">Import or find transcript</RouterLink>
                    </div>
                  </div>
                  <template v-else>
            <SpeakerReview v-if="transcript.text && !client?.archived" :key="transcript.id" :transcript="transcript" />
            <TranscriptConversation :transcript="transcript" />
          </template>
                </div>
              <details v-if="transcript?.zoomGeneratedSummary" data-testid="summary-zoom-preview" class="rounded-panel border border-border bg-surface p-3">
                <summary class="cursor-pointer text-body-sm font-semibold text-action-link">View original Zoom note</summary>
                <p class="mt-2 text-caption text-ink-muted">Generated by Zoom</p>
                <p class="mt-2 whitespace-pre-wrap break-words text-body-sm text-ink-secondary">{{ transcript.zoomGeneratedSummary }}</p>
              </details>
              </section>
          <section v-show="section==='Reflection'" class="space-y-4">
            <h2 class="font-serif text-h2">What stayed with you?</h2>
            <p v-if="reflectionError" role="status">Earlier sessions could not be loaded. <button class="text-action-link" @click="loadReflectionSessions">Retry</button></p>
            <PracticeReflection v-if="visitedReflection && client && !client.archived && ['completed','source_ready'].includes(session.status)"
              :key="session.id" embedded :anchor="session.id" :client-id="session.clientId" :sessions="reflectionChoices" />
            <p v-else class="text-body-sm">You can write privately now. AI reflection requires a completed session or a reviewed source.</p>
            <details v-if="visitedReflection" :open="session.status==='in_progress'" class="border-t border-border-muted pt-4">
              <summary class="cursor-pointer text-action-link font-semibold">Private journal and supervision notes</summary>
              <ReflectionTab id="therapist-reflection" :clientId="session.clientId" :sessionId="session.id" />
            </details>
          </section>
          <div v-show="section==='Notes'" class="min-w-0 space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 class="font-serif text-h2">{{ activeView==='clinical' ? 'Clinical record' : summaryKind==='across' ? 'Across-session review' : session.status==='completed' ? 'Session summary' : 'Session note' }}</h2>
                <p v-if="activeView==='summary' && (summaryKind==='across' || session.status==='completed')" class="text-body-sm text-ink-secondary">{{ summaryKind==='across' ? 'This review covers several sessions and stays separate from the record.' : 'For reference only. Changes here leave the approved record unchanged.' }}</p>
              </div>
              <button v-if="activeView==='clinical'" class="text-action-link" @click="activeView='summary'">{{ summaryKind==='across' ? 'Open across-session review' : 'Open session summary' }}</button>
              <button v-else-if="session.status==='completed' || (!client?.archived && (session.notes || visitedRecord))" class="text-action-link" :disabled="isGenerating || isEditingSummary || reviewSaveBusy" @click="activeView='clinical'">{{ session.status==='completed' ? 'View approved record' : session.notes || visitedRecord ? 'Resume clinical record' : 'Go to clinical record' }}</button>
            </div>
            <button v-if="activeView==='clinical' && (sourceReview || summaryUnsafe)" class="text-state-danger" @click="activeView='summary'">Check the summary source →</button>
            <div v-if="visitedRecord" v-show="activeView==='clinical'">
            <div v-if="session.status === 'completed'" class="space-y-6">

              <div data-testid="session-completion-handoff" class="rounded-control bg-state-success-surface p-4">
                <p class="type-subsection text-ink">Approved and locked</p>
                <p class="mt-2 text-body-sm text-ink-secondary">Corrections are saved as amendments.</p>
                <div class="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                  <RouterLink class="button-primary" :to="{name:'ClientWorkspace',params:{clientId:session.clientId},query:{tab:'Therapy Focus'}}">Update Therapy Focus</RouterLink>
                  <button v-if="!client?.archived" class="workspace-link" @click="preparingClient=true">Prepare for client</button>
                  <button v-if="!client?.archived" class="workspace-link" @click="navigateSection('Reflection')">Reflect privately</button>
                  <RouterLink :to="`/clients/${session.clientId}`" class="workspace-link">Return to client</RouterLink>
                  <RouterLink :to="`/schedule?clientId=${session.clientId}`" class="workspace-link">Schedule next appointment</RouterLink>
                </div>
              </div>
              <CompletedClinicalRecord :session="session" :therapistName="therapistName" />
            </div>
            <template v-else>
              <details v-if="summaryKind==='session' && summaryDocument?.content?.body && !needsTherapistReview && !summaryUnsafe && !sourceReview && !summarySaveError" class="mb-4 rounded-panel border border-border p-4">
                <summary class="cursor-pointer text-action-link">Show original summary</summary>
                <p class="mt-2 text-caption">For reference only. Your record edits leave this summary unchanged.</p>
                <div class="clinical-reading mt-3 max-h-64 overflow-auto whitespace-pre-wrap break-words">{{ summaryDocument.content.body }}</div>
              </details>
              <p v-for="warning in summaryDocument?.content?.summaryGeneration?.reviewCautions || []" :key="warning" class="mb-2 text-body-sm text-ink-secondary">{{ warning }}</p>
              <ClinicalSummaryTab :validate-source="validateRecordSource" ref="recordEditor" :key="session.id" :session="session" :therapistName="therapistName" @update:session="handleSessionUpdate" />
            </template>
          </div>
          <div v-show="activeView==='summary'" class="space-y-4">
            <section v-if="sourceReview || summaryUnsafe" ref="sourceReviewNotice" tabindex="-1" class="rounded-panel border border-border bg-surface-elevated p-5 space-y-3" data-testid="source-review-notice">
              <h2 class="text-h3 font-semibold">{{ sourceReview?.resolved ? 'Source review saved' : sourceReviewNeedsTranscript ? 'Resolve session identity' : 'Check the client and Zoom note' }}</h2>
              <p>{{ sourceReview?.message || 'This summary source needs clarification. Check the Zoom note or original evidence.' }}</p>
              <p class="text-body-sm">Your previous draft and imported note are preserved. No new summary was saved.</p>
              <div v-if="!sourceReviewNeedsTranscript && !sourceReview?.resolved" class="flex flex-wrap items-center gap-3 rounded-control bg-surface-subtle p-3" data-testid="soft-source-review">
                <p class="flex-1 text-body-sm text-ink-secondary">{{ summaryWindow === 'recent' ? 'Try drafting from this encounter alone, or review the assigned source.' : 'Review the assigned source. If only the Zoom note is available, you can confirm the encounter using that note.' }}</p>
                <button v-if="summaryWindow === 'recent'" type="button" class="button-primary" :disabled="isGenerating || transcriptLoading" @click="retryCurrentSessionOnly">Try this session only</button>
                <button v-if="transcript?.id" type="button" class="button-secondary" @click="openSourceReview()">Confirm client / review Zoom note</button>
              </div>
              <p v-if="sourceReviewOpenError" class="text-body-sm text-state-danger" role="alert">{{ sourceReviewOpenError }}</p>
              <div v-if="!sourceReview?.resolved && sourceReviewNeedsTranscript" class="flex flex-wrap gap-2">
                <button v-for="(item,index) in reviewableSources" :key="item.transcriptId" type="button" class="button-primary"
                  @click="openSourceReview(item,index)" :aria-label="'Review original transcript ' + (index+1) + ' of ' + reviewableSources.length">
                  Review source {{ index+1 }} of {{ reviewableSources.length }}
                </button>
                <button v-if="!reviewableSources.length && transcript?.id" type="button" class="button-primary" @click="openSourceReview()">Review session source</button>
                <p v-else-if="!reviewableSources.length && !transcript?.id" class="text-body-sm text-state-danger">No original transcript is linked. Check the assignment in Transcript Inbox.</p>
              </div>
            </section>
            <SourceReviewDialog v-if="reviewTranscriptId" :transcript-id="reviewTranscriptId" :source-label="reviewSourceLabel" @close="reviewTranscriptId=''" @resolved="sourceReviewResolved" />
            <section class="space-y-6">

              <div v-if="!quickNote || showSummaryOptions" class="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <h3 v-if="summaryKind==='across'" class="text-h3 font-semibold">Across-session review</h3>
                  <button v-if="summaryKind==='across'" class="text-action-link" @click="switchSummaryKind('session')" :disabled="isGenerating || isEditingSummary || reviewSaveBusy || summarySwitching">Back to this session</button>
                  <p v-if="summaryDocument?.id" class="text-caption text-ink-muted">
                    {{ generatedSummaryLabel }} · {{ summaryDocument.status==='completed'?'Finalised':'Saved' }} in
                    <RouterLink class="text-action-link underline" :to="{name:'ClientWorkspace',params:{clientId:session.clientId},query:{document:summaryDocument.id}}">Documents</RouterLink>
                  </p>
                </div>
                <div class="flex flex-wrap items-center justify-end gap-3">
                  <span v-if="copySuccess" class="text-body-sm text-state-success" role="status">Copied!</span>
                  <template v-if="summaryDocument?.content?.body && !isGenerating && summaryDocument.status !== 'completed'">
                    <button v-if="!isEditingSummary" @click="isEditingSummary = true" class="text-body-sm font-medium text-action-link hover:underline">Edit</button>
                    <button v-else @click="isEditingSummary = false" class="text-body-sm font-medium text-action-link hover:underline">Finish editing</button>
                  </template>
                  
                  
                   <button v-if="summaryDocument?.content?.body && summaryDocument.status !== 'completed'" type="button" class="button-secondary action-compact" :aria-expanded="showRefinement" @click="showRefinement = !showRefinement">{{ showRefinement ? 'Hide refinement' : 'Refine' }}</button>
                  <button v-if="transcript && summaryDocument?.status !== 'completed'" class="text-body-sm text-action-link" :aria-expanded="showSummaryOptions" @click="showSummaryOptions=!showSummaryOptions">{{showSummaryOptions?'Hide options':'Customise'}}</button>
                  <button v-if="summaryDocument?.content?.body" @click="copySummary" :disabled="isGenerating || !summaryDocument?.content?.body || !!sourceReview || summaryUnsafe || needsTherapistReview" class="button-secondary action-compact">Copy</button>
                </div>
              </div>





              <div v-if="transcript && !summaryDocument?.content?.body && !isGenerating && !showSummaryOptions && !sourceReview && !summaryUnsafe && summaryDocument?.status!=='completed'" class="space-y-4 py-2">
                <label v-if="quickNote" class="flex flex-wrap items-center gap-2 text-body-sm text-ink-secondary">
                  <span>Clinical approach</span>
                    <select v-model="summaryLens" class="max-w-full p-2 border border-border rounded-control bg-surface" @change="savePreferredSummaryLens">
                      <option value="clinical">Clinical</option>
                      <option value="integrative">Integrative</option>
                      <option value="gentle_cbt">CBT</option>
                      <option value="internal_family_systems">Internal Family Systems (IFS)</option>
                      <option value="transactional_analysis">Transactional Analysis</option>
                    </select>
                </label>
                <p v-else class="text-body-sm text-ink-secondary">{{summaryApproachLabel(summaryLens)}} · {{summaryKind==='across'?'Up to three sessions':'This session'}}</p>
                <div class="flex flex-wrap items-center gap-4">
                  <button class="button-primary" :aria-busy="isGenerating" :disabled="messagesBusy || transcriptLoading || !!transcriptError" @click="generateSummary()">{{quickNote ? 'Generate session note' : 'Generate summary'}}</button>
                  <button v-if="quickNote" type="button" class="text-action-link" @click="showSummaryOptions=true">Customise</button>
                </div>
              </div>
              <div v-if="transcriptError" class="rounded-panel border border-state-danger/20 bg-state-danger-surface p-4" role="alert" data-testid="session-source-error">
                <p class="text-body-sm text-state-danger">{{ transcriptError }}</p>
                <button type="button" class="button-secondary mt-3" :disabled="transcriptLoading" @click="loadTranscript()">Retry source</button>
              </div>
              <p v-else-if="transcriptLoading" role="status" class="text-body-sm text-ink-muted">Loading the assigned source...</p>

              <div
                v-if="transcript && !isGenerating && summaryDocument?.status !== 'completed' && (showSummaryOptions || summaryUnsafe || sourceReview?.resolved)"
                class="rounded-panel bg-surface-elevated p-4"
                data-testid="session-summary-options"
              >
                <div class="flex flex-col gap-1">
                  <h3 class="text-h3 font-semibold text-ink">Prepare {{ summaryKind === 'across' ? 'across-session review' : 'session note' }}</h3>
                  <p class="text-body-sm text-ink-secondary">Helios remembers this client’s preferred approach.</p>
                </div>

                <p v-if="summaryDocument?.content?.body" class="mt-3 text-body-sm text-ink-muted">Your existing draft stays unchanged until you choose Regenerate summary.</p>
                <div class="mt-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label class="block">
                    <span class="text-caption font-semibold text-ink">Summary approach</span>
                    <select v-model="summaryLens" class="mt-1 w-full p-2.5 border border-border rounded-control bg-surface" @change="savePreferredSummaryLens">
                      <option value="clinical">Clinical</option>
                      <option value="integrative">Integrative</option>
                      <option value="gentle_cbt">CBT</option>
                      <option value="internal_family_systems">Internal Family Systems (IFS)</option>
                      <option value="transactional_analysis">Transactional Analysis</option>
                    </select>
                  </label>

                  <label class="block">
                    <span class="text-caption font-semibold text-ink">Evidence</span>
                    <p class="mt-2 text-body-sm text-ink-secondary">{{ summaryKind === 'across' ? 'Current encounter and up to two earlier sessions' : 'This encounter only' }}</p>
                  </label>
                </div>
              <details class="mt-4" :open="!!(messageIds.length || resourceAssignmentIds.length || messageError)">
                <summary class="cursor-pointer text-body-sm font-medium text-action-link">Include messages or resources ({{ messageIds.length + resourceAssignmentIds.length }})</summary>
              <MessageSelector v-model="messageIds" :rows="messageRows" :loading="messagesBusy" :error="messageError" @retry="retryMessages" />
              <CompletedResourceEvidencePicker v-model="resourceAssignmentIds" :client-id="session.clientId" :disabled="isGenerating" />
              </details>
                <label v-if="summaryWindow === 'recent'" class="mt-3 flex items-start gap-2 text-body-sm text-ink-secondary" data-testid="exclude-earlier-zoom-notes">
                  <input v-model="excludeEarlierZoomNotes" type="checkbox" class="mt-1" />
                  <span>Exclude earlier Zoom notes. Use earlier transcripts when available; excluded notes remain saved.</span>
                </label>

                <div class="mt-4">
                  <button type="button" class="text-body-sm font-semibold text-action-link hover:underline" @click="showSummaryGuidance = !showSummaryGuidance">
                    {{ showSummaryGuidance ? 'Hide emphasis or instruction' : 'Add emphasis or instruction' }}
                  </button>
                  <label v-if="showSummaryGuidance" class="block mt-2">
                    <span class="sr-only">Optional emphasis or instruction for Helios</span>
                    <textarea
                      v-model="therapistGuidance"
                      rows="3"
                      maxlength="6000"
                      class="w-full p-3 border border-border rounded-control bg-surface text-body-sm"
                      placeholder="Optional: add an observation, correction, emphasis or context for this summary."
                    ></textarea>
                  </label>
                </div>

                <div class="mt-4 flex flex-wrap items-center justify-between gap-3">
                  <p class="text-caption text-ink-muted">{{ summaryWindow === 'recent' ? 'Uses this encounter plus up to two previous available transcript-backed sessions.' : 'Uses only the transcript linked to this encounter.' }}</p>
                  <button @click="generateSummary" :disabled="sourceReviewNeedsTranscript || isGenerating || transcriptLoading || !!transcriptError || !transcript" class="button-primary py-stack-xs px-inline-md">
                    {{ summaryDocument?.content?.body ? 'Regenerate summary' : quickNote ? 'Generate session note' : 'Generate summary' }}
                  </button>
                  <button v-if="quickNote" class="text-action-link" @click="activeView='clinical'">Write or dictate instead</button>
                </div>
                <p v-if="summaryPreferenceError" class="mt-2 text-caption text-state-danger" role="alert">{{ summaryPreferenceError }}</p>
              </div>

              <SummaryRefinementPanel v-if="showRefinement && summaryDocument?.content?.body && summaryDocument.status !== 'completed'"
                :body="summaryDocument.content.body" :context-key="refinementContext" :show-preview="false" :busy="isGenerating || reviewSaveBusy"
                :disabled="!!sourceReview || summaryUnsafe || transcriptLoading || !!transcriptError || !transcript"
                :candidate="pendingSummary" :error="generationError"
                @generate="requestSummaryRefinement" @accept="acceptSummaryRevision" @discard="pendingSummary=null" />

              <div v-if="summaryDocument?.content?.summaryGeneration?.reviewRequired" data-testid="summary-therapist-approval" class="rounded-control border border-border bg-surface-subtle px-3 py-2 space-y-1">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p class="font-semibold text-ink">{{ needsTherapistReview ? 'Draft — therapist review needed' : 'Summary reviewed by therapist' }}</p>
                    <p class="text-body-sm text-ink-secondary">{{ needsTherapistReview ? singleNote ? 'Check the client and wording. Use the reviewed text below to prepare your record.' : 'Check the client, accuracy and clinical wording. Edit before approving or copying.' : 'Approved for use. Any further edits require review again.' }}</p>
                  </div>
                  <button v-if="!singleNote && needsTherapistReview && summaryDocument.status !== 'completed'" type="button" class="button-primary" :disabled="reviewSaveBusy || isEditingSummary" @click="approveSummaryDraft">{{ reviewSaveBusy ? 'Saving…' : 'Mark summary reviewed' }}</button>
                </div>
                <p v-if="summaryReviewError" role="alert" class="text-body-sm text-state-danger">{{ summaryReviewError }}</p>
                <p v-for="(warning,index) in summaryDocument?.content?.summaryGeneration?.reviewCautions||[]" :key="index" class="text-caption text-ink-muted">{{ warning }}</p>
              </div>

              <p v-if="summaryDocument?.status === 'completed' && prepareRequested" class="rounded-panel border border-border p-4 text-body-sm" role="status">This summary is finalised and read-only. Opening this session does not change or regenerate it.</p>
              <section v-if="pendingSummary && candidateMatches(pendingSummary, summaryDocument?.content?.body || '', refinementContext)" ref="summaryRevisionPreview" tabindex="-1" class="rounded-panel border border-state-selected/40 bg-surface-elevated p-4 sm:p-5 space-y-4 scroll-mt-8" data-testid="session-summary-revision-preview" aria-label="Revised summary ready">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 class="text-h3 font-semibold text-ink">Revised summary ready</h3>
                    <p class="text-body-sm text-ink-secondary mt-1">Review this version. Your current summary stays unchanged until you choose to use it.</p>
                  </div>
                  <div class="flex flex-wrap items-center gap-2">
                    <button type="button" class="button-secondary" :disabled="isGenerating" @click="pendingSummary = null">Keep current</button>
                    <button type="button" class="button-primary" :disabled="isGenerating || reviewSaveBusy || !!sourceReview" @click="acceptSummaryRevision">Use revised draft</button>
                  </div>
                </div>
                <SessionSummaryDocument :body="pendingSummary.result.draft.body" compact />
                <details class="rounded-control border border-border bg-surface-subtle p-3" data-testid="compare-saved-version"><summary class="cursor-pointer text-body-sm font-medium text-action-link">Compare with saved version</summary><SessionSummaryDocument :body="summaryDocument.content.body" compact /></details>
              </section>
              <div v-if="!pendingSummary" ref="summaryDisplayedDocument" class="relative min-h-[12rem]">
                <div v-if="isGenerating" ref="summaryGenerationProgress" tabindex="-1" data-testid="summary-generation-progress" role="status" aria-live="polite" class="py-20 text-center text-ink-muted bg-surface rounded-panel border border-state-selected/40 flex flex-col items-center gap-3 shadow-sm scroll-mt-8">
                  <LiveDraft v-if="liveText" :text="liveText" />
          <span class="w-10 h-10 border-4 border-state-selected border-t-transparent rounded-full motion-safe:animate-spin" aria-hidden="true"></span>
                  <p class="type-body-medium">{{ summaryDocument?.content?.body ? 'Regenerating session summary…' : 'Generating session summary…' }}</p>
                  <p class="text-body-sm">{{ summaryDocument?.content?.body ? 'Your existing draft stays unchanged until you accept a revision.' : 'Preparing an editable draft from the reviewed session material.' }}</p>
                </div>
                <div v-else-if="generationError && !summaryDocument" class="py-12 px-6 text-center bg-state-danger-surface rounded-panel border border-state-danger/20 shadow-sm">
                  <p class="text-state-danger text-body-sm mb-4">{{ generationError }}</p>
                  <button v-if="oversized && session.status!=='completed' && !client?.archived" class="button-secondary mt-3" @click="activeView='clinical'">Write or dictate record</button>
                  <button v-if="!oversized" @click="generateSummary" class="button-primary py-stack-xs px-inline-md text-body-sm">Retry</button>
                </div>
                <template v-else-if="summaryDocument && !summaryUnsafe">
                  <div v-if="generationError" class="mb-4 py-4 px-5 text-center bg-state-danger-surface rounded-panel border border-state-danger/20 shadow-sm" role="alert">
                    <p class="text-state-danger text-body-sm">Generation failed — previous summary unchanged. {{ generationError }}</p>
                    <button v-if="oversized && session.status!=='completed' && !client?.archived" class="button-secondary mt-3" @click="activeView='clinical'">Write or dictate record</button>
                  <button v-if="!oversized" @click="generateSummary" class="button-primary mt-3 py-stack-xs px-inline-md text-body-sm">Retry</button>
                  </div>
            <MessageEvidence :client-id="session.clientId" :claims="summaryDocument.content?.clinicalIntelligence?.claims" :sources="summaryDocument.sourceManifest" />
                  <SessionSummaryDocument v-if="!isEditingSummary" :body="summaryDocument.content.body" :title="summaryKind === 'across' ? 'Across-session review' : singleNote ? 'Session note' : 'Session Summary'" :clientName="client?.name" :date="summaryKind === 'across' ? [summaryDocument.periodStart, summaryDocument.periodEnd].filter(Boolean).join(' – ') : workspaceSession.date" />
                  <div v-else class="bg-surface rounded-panel border border-border p-6 shadow-sm animate-expandIn">
                    <textarea v-model="summaryDocument.content.body" class="w-full min-h-[30rem] p-6 border border-border rounded-control bg-surface-subtle type-body-long focus:border-accent focus:ring-1 focus:ring-accent outline-none transition-all resize-y" placeholder="No session summary yet." @input="handleSummaryInput"></textarea>
                    <p v-if="summarySaveError" class="mt-3 text-body-sm text-state-danger" role="alert">{{ summarySaveError }}</p>
                    <div v-if="summaryDocument.sourceManifest?.length" class="mt-4 flex items-center justify-end">
                      <span class="type-metadata text-ink-muted">{{ generatedSummaryLabel }}</span>
                    </div>
                  </div>
                </template>
                <div v-else-if="!transcript" class="py-6 text-center text-ink-muted bg-surface rounded-panel border border-dashed border-border shadow-sm">
                  <p v-if="transcriptLoading" role="status">Checking for a transcript…</p>
                  <div v-else-if="!transcriptError && !sourceReview && !summaryUnsafe && session.status === 'in_progress' && !client?.archived" class="space-y-3">
                    <h3 class="font-semibold text-ink">Write session notes</h3>
                    <p class="text-body-sm">Type, dictate or add a text file to a draft. Review it before saving the clinical record.</p>
                    <button class="button-primary" @click="activeView='clinical'">Write or dictate notes</button>
                    <p><RouterLink class="text-action-link underline" :to="{ name:'Transcripts',query:{import:'paste',returnClientId:session.clientId} }">Import or find transcript</RouterLink></p>
                  </div>
                  <p v-else-if="!transcriptError">No transcript or Zoom summary is linked to this session.</p>
                </div>
              </div>
            </section>

            <div
              v-if="transcript?.requestedLens === 'cbt'"
              class="rounded-panel border border-border bg-surface-subtle p-4"
            >
              <p class="text-caption font-medium uppercase tracking-wider text-action-link">Transcript triage request</p>
              <h3 class="mt-1 text-body font-semibold text-ink">CBT reflection requested</h3>
              <p class="mt-2 text-body-sm text-ink-muted">This request was saved during transcript review. Nothing is generated or saved to Therapy Focus until you choose to prepare suggestions and then review them.</p>
              <button
                type="button"
                class="button-primary mt-4"
                :disabled="preparingCbtCare"
                @click="prepareCbtCareSuggestions"
              >
                {{ preparingCbtCare ? 'Preparing…' : 'Prepare CBT Therapy Focus suggestions' }}
              </button>
              <p v-if="cbtCareError" class="mt-2 text-body-sm text-state-danger" role="alert">{{ cbtCareError }}</p>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
              <RouterLink :to="`/clients/${session.clientId}`" class="text-action-link">Return to client</RouterLink>
              <button v-if="!client?.archived && summaryKind==='session' && summaryDocument?.content?.body && !needsTherapistReview && !summaryUnsafe && !sourceReview && !isEditingSummary && !summarySaveError" class="workspace-link" @click="preparingClient=true">Prepare for client</button>
              <button v-if="session.status==='completed'" class="workspace-link" @click="navigateSection('Reflection')">Reflect privately</button>
              <button v-else-if="singleNote" class="button-primary" :disabled="transferBlocked" @click="useReviewedNote">{{ reviewSaveBusy ? 'Checking…' : needsTherapistReview ? 'Review complete — use in record' : 'Use in clinical record' }}</button>
              <button v-else-if="!client?.archived && summaryKind==='session' && summaryDocument?.content?.body" class="button-secondary" @click="activeView='clinical'">Write record separately</button>
              <p v-if="singleNote && summaryReviewError" role="alert" class="w-full text-state-danger">{{summaryReviewError}}</p>
            </div>
          </div>
        </div>
      </div>
        </div>
      <div v-if="section==='Notes' && activeView === 'summary' && showScrollActions" class="fixed bottom-5 right-4 sm:right-6 z-40 flex flex-wrap justify-end gap-2 pointer-events-none" data-testid="session-summary-scroll-actions">
        <button v-if="summaryDocument?.content?.body && !needsTherapistReview && !summaryUnsafe && !sourceReview" type="button" class="button-primary shadow-lg pointer-events-auto inline-flex items-center gap-2" @click="copySummary" :disabled="isGenerating" aria-label="Copy reviewed session summary">
          <Copy class="w-4 h-4" aria-hidden="true" /> {{ copySuccess ? 'Copied!' : 'Copy summary' }}
        </button>
        <button type="button" class="button-secondary shadow-lg pointer-events-auto inline-flex items-center gap-2" @click="scrollSummaryToTop" aria-label="Back to top of session summary">
          <ArrowUp class="w-4 h-4" aria-hidden="true" /> Back to top
        </button>
        <p v-if="copyError" role="alert" class="basis-full rounded-control bg-state-danger-surface px-3 py-2 text-caption text-state-danger pointer-events-auto">{{ copyError }}</p>
      </div>
    </template>
  </div>
</template>

<script setup>
import SpeakerReview from '../components/SpeakerReview.vue'
import LiveDraft from '../components/ui/LiveDraft.vue'
const liveText = ref('')
function showDraft(text) { liveText.value = text }

import PracticeReflection from '../components/workspace/PracticeReflection.vue'
import NewDocument from '../components/documents/NewDocument.vue'
import ClientDocumentComposer from '../components/workspace/ClientDocumentComposer.vue'
const preparingClient=ref(false)
const choosingDocument=ref(false)
import {listSummaryMessagePeriod} from '../lib/clientDocuments.js'
import CompletedResourceEvidencePicker from '../components/resources/CompletedResourceEvidencePicker.vue'
import MessageSelector from '../components/workspace/MessageSelector.vue'
import MessageEvidence from '../components/workspace/MessageEvidence.vue'
import { useMessageSelection } from '../composables/useMessageSelection.js'
import { normalizeSummaryLens } from '../lib/summaryLenses.js';
import TranscriptConversation from '../components/TranscriptConversation.vue';

import SummaryRefinementPanel from '../components/workspace/SummaryRefinementPanel.vue';
import { candidateMatches, summaryContextKey } from '../lib/summaryAuthoring.js';
import HelpLink from '../components/help/HelpLink.vue'
import SourceReviewDialog from '../components/workspace/SourceReviewDialog.vue';
import { isUnusableSummary } from '../lib/summarySafety.js';
import { ref, onMounted, computed, watch, onBeforeUnmount, nextTick } from 'vue';
import { ArrowUp, Copy } from '@lucide/vue';
import { useRoute, useRouter, RouterLink } from 'vue-router';
import { supabase } from '../lib/supabase.js';
import { getSession, listSessions } from '../lib/sessions.js';
import { getClient, updateClientSummaryPreference } from '../lib/clients.js';
import { findSessionSummary, findAcrossSessionReview, createClientDocumentDraft, saveClientDocumentDraft, generateSessionSummary, checkSummarySourceSafety } from '../lib/clientDocuments.js';
import { authenticatedFetch } from '../lib/api.js';
import SessionWorkspaceHeader from '../components/workspace/SessionWorkspaceHeader.vue';
import ReflectionTab from '../components/workspace/ReflectionTab.vue';
import SessionSummaryDocument from '../components/workspace/SessionSummaryDocument.vue';
import ClinicalSummaryTab from '../components/workspace/ClinicalSummaryTab.vue';
import CompletedClinicalRecord from '../components/workspace/CompletedClinicalRecord.vue';
import { useAskHelios } from '../composables/useAskHelios.js';

const route = useRoute();
const cameFromInbox = computed(() => route.query.from === 'transcript-inbox');
const cameFromClientTranscripts = computed(() => route.query.from === 'client-transcripts');
const prepareRequested = computed(() => route.query.prepare === '1');
const inboxReturnDestination = computed(() => ({ name: 'Transcripts', query: typeof route.query.inboxReturn === 'string' ? { resume: route.query.inboxReturn } : {} }));
const router = useRouter();
const { registerWorkspaceContext } = useAskHelios();
const session = ref(null), client = ref(null), loading = ref(true), error = ref(''), transcript = ref(null), transcriptLoading = ref(false), transcriptError = ref(''), therapistName = ref('');
const summaryDocument = ref(null);
const summaryKind=ref(route.query.summaryKind==='across'?'across':'session'),summarySwitching=ref(false);
async function switchSummaryKind(kind){
  if(!['session','across'].includes(kind)||kind===summaryKind.value||isGenerating.value||reviewSaveBusy.value||isEditingSummary.value||summarySwitching.value)return;
  summarySwitching.value=true;
  try{
    // Flush any in-flight autosave before changing the document identity.
    if(saveTimer){clearTimeout(saveTimer);saveTimer=null;if(summaryDocument.value?.status==='draft')summaryDocument.value=await saveClientDocumentDraft(summaryDocument.value,{content:summaryDocument.value.content});}
    const selected=kind==='across'?await findAcrossSessionReview({clientId:session.value.clientId,sessionId:session.value.id}):await findSessionSummary({clientId:session.value.clientId,sessionId:session.value.id});
    summaryKind.value=kind;summaryDocument.value=selected;
    const generation=selected?.content?.summaryGeneration||selected?.content?.clinicalIntelligence?.generation;
    summaryWindow.value=kind==='across'?'recent':'current';
    summaryLens.value=normalizeSummaryLens(generation?.lens||client.value?.preferred_summary_lens||'integrative');
    excludeEarlierZoomNotes.value=generation?.excludeEarlierZoomNotes===true;
    pendingSummary.value=null;sourceReview.value=null;generationError.value='';summaryReviewError.value='';showRefinement.value=false;showSummaryOptions.value=false;
    if(selected)await verifySavedSummary();
    await router.replace({query:{...route.query,summaryKind:kind}});
  }catch(error){generationError.value=error?.message||'Unable to open the selected summary.';}
  finally{summarySwitching.value=false;}
}
const sessionScrollContainer=ref(null),summaryGenerationProgress=ref(null),summaryRevisionPreview=ref(null),summaryDisplayedDocument=ref(null),sourceReviewNotice=ref(null);
const showScrollActions=ref(false),showRefinement=ref(false);
function handleSessionScroll(event){showScrollActions.value=(event?.target?.scrollTop||0)>280;}
function reducedMotion(){return typeof window!=='undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;}
async function scrollToSummaryTarget(target){
  await nextTick();
  const element=target.value;
  if(!element?.isConnected)return;
  element.scrollIntoView({behavior:reducedMotion()?'auto':'smooth',block:'center'});
  element.focus?.({preventScroll:true});
}
function scrollSummaryToTop(){sessionScrollContainer.value?.scrollTo({top:0,behavior:reducedMotion()?'auto':'smooth'});}

const excludeEarlierZoomNotes=ref(false),reviewSaveBusy=ref(false),summaryReviewError=ref('');
const needsTherapistReview=computed(()=>summaryDocument.value?.content?.summaryGeneration?.reviewRequired===true &&
  !summaryDocument.value?.content?.summaryGeneration?.reviewedAt);
const sourceReview=ref(null),reviewTranscriptId=ref(''),reviewSourceLabel=ref(''),sourceReviewOpenError=ref('');
const reviewUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reviewableSources=computed(()=>[...new Map((sourceReview.value?.sources||[])
  .filter(item=>reviewUuid.test(String(item?.transcriptId||'')))
  .map(item=>[item.transcriptId,item])).values()]);
const summaryUnsafe=computed(()=>isUnusableSummary(summaryDocument.value?.content));
const sourceReviewNeedsTranscript=computed(()=>{
  const review=sourceReview.value;
  if(!review || review.resolved)return false;
  return (review.sources||[]).some(source=>['needs_review','separated'].includes(source?.state))
    || (review.evidence||[]).some(item=>item?.verified && ['transcript','session_capture'].includes(item?.sourceType))
    || review.reason==='insufficient_source';
});
async function retryCurrentSessionOnly(){
  if(isGenerating.value || summaryWindow.value!=='recent')return;
  await switchSummaryKind('session');
  if(summaryKind.value!=='session')return;
  summaryWindow.value='current';excludeEarlierZoomNotes.value=true;
  sourceReview.value=null;
  await generateSummary();
}
function openSourceReview(item=null,index=0){
  const id=item?.transcriptId||transcript.value?.id;
  if(!reviewUuid.test(String(id||''))){
    sourceReviewOpenError.value='The original transcript link is missing or invalid. Open Transcript Inbox to check the encounter assignment.';
    return;
  }
  sourceReviewOpenError.value='';
  const name=client.value?.display_name||client.value?.name||'Client';
  const count=reviewableSources.value.length;
  reviewSourceLabel.value=count>1 ? name+' · Original source '+(index+1)+' of '+count : name+' · Original transcript';
  reviewTranscriptId.value=id;
}
async function sourceReviewResolved(result){
  if(result.action==='reassign'){
    reviewTranscriptId.value='';
    sourceReview.value=null;
    pendingSummary.value=null;
    summaryDocument.value=null;
    transcript.value=null;
    // SessionWorkspace remains mounted across param changes; reload its new
    // client/encounter explicitly so no previous client's draft remains visible.
    await router.replace({name:'SessionWorkspace',params:{clientId:result.clientId,sessionId:result.sessionId},query:{view:'summary',transcriptId:result.id}});
    await loadSession();
    return;
  }
  if(result.action==='confirm'){
    reviewTranscriptId.value='';sourceReview.value={resolved:true,message:'Source review saved. Generate a fresh summary before copying or sharing. Your earlier draft is unchanged.',sources:[]};await loadTranscript();
  }else{sourceReview.value={message:'The original was separated. Open one of the reviewed encounters below.',sources:[]};transcript.value=null;}
}
async function verifySavedSummary(){
  if(!summaryDocument.value?.id)return !summaryUnsafe.value;
  try{const safety=await checkSummarySourceSafety(summaryDocument.value.id);if(!safety.safe){sourceReview.value=safety.review;return false}return true}
  catch{sourceReview.value={message:'Source safety could not be verified. Review before copying or sharing.',sources:[]};return false}
}
const activeView = ref(route.query.view === 'clinical' ? 'clinical' : 'summary');
const isEditingSummary = ref(false);
const section = ref(route.query.view==='transcript'?'Transcript':route.query.view==='reflection'?'Reflection':'Notes')
const visitedRecord=ref(activeView.value==='clinical' && section.value==='Notes')
const visitedReflection=ref(section.value==='Reflection')
const reflectionHistory=ref([]), reflectionError=ref(false)
const reflectionChoices=computed(()=>{
  const current=session.value
  if(!current)return []
  const item={...current,reviewTranscriptId:current.reviewTranscriptId || sourceReview.value || summaryUnsafe.value || transcript.value?.sourceReview?.state==='needs_review'}
  return [item,...reflectionHistory.value.filter(row=>row.id!==current.id)]
    .sort((a,b)=>Date.parse(b.startedAt)-Date.parse(a.startedAt))
})
async function loadReflectionSessions(){
  const id=session.value?.clientId
  if(!id)return
  reflectionError.value=false
  try{
    const rows=await listSessions({clientId:id})
    if(id===session.value?.clientId)reflectionHistory.value=rows.filter(row=>['completed','source_ready'].includes(row.status))
  }catch{reflectionError.value=true}
}
function navigateSection(tab){
  const view=tab==='Reflection'?'reflection':tab==='Transcript'?'transcript':activeView.value
  visit(tab)
  if(route.query.view!==view)void router.push({name:'SessionWorkspace',params:{clientId:route.params.clientId,sessionId:route.params.sessionId},query:{...route.query,view}})
}
function visit(tab){
  section.value=tab
  if(tab==='Notes' && activeView.value==='clinical')visitedRecord.value=true
  if(tab==='Reflection' && !visitedReflection.value){
    visitedReflection.value=true
    void loadReflectionSessions()
  }
  nextTick(()=>{if(sessionScrollContainer.value)sessionScrollContainer.value.scrollTop=0})
}
watch(activeView,view=>{
  if(view==='clinical' && section.value==='Notes')visitedRecord.value=true
  if(sessionScrollContainer.value)sessionScrollContainer.value.scrollTop=0
})
const copySuccess = ref(false);
const copyError = ref('');
const isGenerating = ref(false);
const generationError = ref('');
const oversized=ref(false);
const summarySaveError = ref('');
const summaryLens = ref('integrative');
const summaryWindow = ref('current');
const therapistGuidance = ref('');
const pendingSummary=ref(null);
const messagePeriod=ref([])
watch([()=>session.value?.id,()=>transcript.value?.id,summaryWindow,excludeEarlierZoomNotes], async (_,__,onCleanup)=>{
  let active=true
  onCleanup(()=>{active=false})
  messagePeriod.value=[]
  if(summaryWindow.value!=='recent' || !transcript.value?.id || !session.value)return
  try {
    const period=await listSummaryMessagePeriod({clientId:session.value.clientId,sessionId:session.value.id,transcriptId:transcript.value.id,excludeEarlierZoomNotes:excludeEarlierZoomNotes.value})
    if(active)messagePeriod.value=period
  } catch { /* The anchor is still available if the earlier sources cannot be read. */ }
})
const resourceAssignmentIds = ref([])
const {available:messageRows,ids:messageIds,busy:messagesBusy,error:messageError,retry:retryMessages}=useMessageSelection(
  ()=>session.value?.clientId,()=>[session.value?.id,summaryWindow.value].join('/'),
  ()=>summaryDocument.value?.sourceManifest,
  ()=>({sessions:[session.value?.id,...messagePeriod.value.map(s=>s.sessionId)].filter(Boolean),
    start:summaryWindow.value==='recent'?(messagePeriod.value.at(-1)?.occurredAt||session.value?.startedAt||'').slice(0,10):'',
    end:session.value?.startedAt?.slice(0,10)})
)
const refinementContext=computed(()=>summaryContextKey([session.value?.clientId,session.value?.id,transcript.value?.id,transcript.value?.sourceVersion,summaryLens.value,summaryWindow.value,excludeEarlierZoomNotes.value,therapistGuidance.value,messageIds.value.join(','),resourceAssignmentIds.value.join(',')]));
watch(refinementContext,()=>{pendingSummary.value=null;});
const showSummaryOptions = ref(false);
const quickNote = computed(() => summaryKind.value==='session' && session.value?.status!=='completed' &&
  transcript.value && !summaryDocument.value?.content?.body && !summaryUnsafe.value && !sourceReview.value)
const showSummaryGuidance = ref(false);
const summaryPreferenceError = ref('');
const preparingCbtCare = ref(false);
const cbtCareError = ref('');
let saveTimer = null;
let disposed = false;
watch(() => [route.query.prepare, route.query.view], () => {
  if(route.query.view==='transcript') visit('Transcript')
  else if(route.query.view==='reflection') visit('Reflection')
  else if(route.query.view==='clinical'){ activeView.value='clinical'; visit('Notes') }
  else if (prepareRequested.value || route.query.view==='summary') { activeView.value='summary'; visit('Notes') }
  else visit('Notes')
});
onBeforeUnmount(() => { disposed = true; clearTimeout(saveTimer); });

function handleSessionUpdate(updatedSession) {
  session.value = updatedSession;
  activeView.value = 'clinical';
  if(updatedSession.status==='completed'){ visit('Notes'); nextTick(()=>{if(sessionScrollContainer.value)sessionScrollContainer.value.scrollTop=0}) }
}
const releaseWorkspaceContext = registerWorkspaceContext(() => {
  if (!session.value?.clientId || !session.value?.id) return null;
  return {
    clientId: String(session.value.clientId),
    clientName: client.value?.display_name || client.value?.name || '',
    anchorSessionId: String(session.value.id),
    window: summaryWindow.value === 'recent' ? 'last_three' : 'current',
    lens: summaryLens.value,
    source: 'session_workspace'
  };
});
onBeforeUnmount(releaseWorkspaceContext);

async function requestSummaryRefinement(payload) {
  if(payload.baseBody!==summaryDocument.value?.content?.body || payload.contextKey!==refinementContext.value)return;
  await generateSummary(payload);
}
async function generateSummary(payload = null) {
  oversized.value=false;
  if(sourceReviewNeedsTranscript.value || !session.value || !transcript.value || transcriptLoading.value || transcriptError.value || isGenerating.value || reviewSaveBusy.value || summaryDocument.value?.status==='completed')return;
  if(messagesBusy.value || (messageError.value && messageIds.value.length)){generationError.value=messageError.value || 'Loading client messages…';return}
  const refinement=payload && typeof payload.instruction==='string'?payload:null;
  const baseBody=summaryDocument.value?.content?.body||'';
  const contextKey=refinementContext.value;
  isGenerating.value=true;generationError.value='';pendingSummary.value=null;
  await scrollToSummaryTarget(summaryGenerationProgress);
  try{
    const result=await generateSessionSummary({onText:showDraft,messageIds:messageIds.value,resourceAssignmentIds:resourceAssignmentIds.value,clientId:session.value.clientId,sessionId:session.value.id,transcriptId:transcript.value.id,sourceVersion:transcript.value.sourceVersion,
      lens:summaryLens.value,window:summaryWindow.value,excludeEarlierZoomNotes:excludeEarlierZoomNotes.value,therapistGuidance:therapistGuidance.value,
      refinementRequest:refinement?.instruction||'',previousDraft:refinement?baseBody.slice(0,10000):'',summaryOptions:refinement?.summaryOptions||{}});
    if(disposed)return;
    if(contextKey!==refinementContext.value || baseBody!==(summaryDocument.value?.content?.body||''))throw new Error('The draft or evidence selection changed. Prepare a new preview; nothing has been replaced.');
    if(baseBody){pendingSummary.value={result,baseBody,contextKey,instruction:refinement?.instruction||''};showRefinement.value=false;await scrollToSummaryTarget(summaryRevisionPreview);return;}
    await installSummaryResult(result,refinement?.instruction||'');
    if(await openGeneratedNote())return;
    await scrollToSummaryTarget(summaryDisplayedDocument);
  }catch(err){
    if(err.code==='SOURCE_REVIEW_REQUIRED'){sourceReview.value=err.review||{message:err.message,sources:[]};await scrollToSummaryTarget(sourceReviewNotice);return;}
    if(!disposed){oversized.value=err.code==='FREE_AI_INPUT_TOO_LARGE';generationError.value=(err.message||'Summary generation failed. The current draft is unchanged.')+(err.diagnosticCode?' Reference: '+err.diagnosticCode+'.':'');await scrollToSummaryTarget(summaryDisplayedDocument);}
  }finally{isGenerating.value=false;}
}
async function acceptSummaryRevision(){
  if(isGenerating.value||reviewSaveBusy.value||summaryDocument.value?.status==='completed')return;
  const candidate=pendingSummary.value;
  if(!candidateMatches(candidate,summaryDocument.value?.content?.body||'',refinementContext.value)){pendingSummary.value=null;generationError.value='The current draft changed. Prepare a new preview.';return;}
  isGenerating.value=true;generationError.value='';
  try{
    if(sourceReview.value || !await verifySavedSummary())throw new Error('Resolve the source concern before accepting a revision.');
    if(!candidateMatches(candidate,summaryDocument.value?.content?.body||'',refinementContext.value))throw new Error('The current draft changed. Prepare a new preview.');
    await installSummaryResult(candidate.result,candidate.instruction);
    pendingSummary.value=null;
    await scrollToSummaryTarget(summaryDisplayedDocument);
  }catch(error){generationError.value=error.message||'The revised draft could not be saved. Your current draft remains available.';}
  finally{isGenerating.value=false;}
}
async function installSummaryResult(result,instruction=''){
  clearTimeout(saveTimer);
  const generation={outcome:'ready',id:result.generationId,generatedAt:result.generatedAt,promptVersion:result.promptVersion,model:result.model,
    lens:result.lens||summaryLens.value,window:result.window||summaryWindow.value,excludeEarlierZoomNotes:excludeEarlierZoomNotes.value,anchorSessionId:session.value.id,sessionCount:result.sessionCount||1,
    reviewCautions:result.reviewCautions||[],qualityReview:result.qualityReview||null,summaryOptions:result.summaryOptions||{},resourceSelection:result.resourceSelection||null,
    reviewRequired:true,reviewedAt:null,refinedWith:instruction||undefined};
  const existing=summaryDocument.value?.content||{};
  const previous=existing.clinicalIntelligence?.history||existing.history||[];
  const snapshot={body:existing.body,richContent:existing.richContent||null,generation:existing.summaryGeneration||existing.clinicalIntelligence?.generation||null,
    sources:summaryDocument.value?.sourceManifest||[],claims:existing.clinicalIntelligence?.claims||[],lastGeneratedBody:existing.clinicalIntelligence?.lastGeneratedBody||'',timestamp:new Date().toISOString(),type:'pre_regeneration'};
  const history=existing.body?[...previous,snapshot].slice(-5):previous;
  const dates=(result.sources||[]).map(source=>String(source.occurredAt||source.sourceOccurredAt||'').slice(0,10)).filter(date=>/^\d{4}-\d{2}-\d{2}$/.test(date)).sort();
  const dateCoverage={start:dates[0]||workspaceSession.value.date||null,end:dates.at(-1)||workspaceSession.value.date||null};
  const content={...existing,body:result.draft.body,richContent:null,summaryGeneration:generation,
    clinicalIntelligence:{generation,claims:result.claims||[],sources:result.sources||[],history,lastGeneratedBody:result.draft.body},history};
  if(summaryDocument.value){
    summaryDocument.value=await saveClientDocumentDraft(summaryDocument.value,{content,sourceManifest:result.sources,periodStart:dateCoverage.start,periodEnd:dateCoverage.end});
  }else{
    summaryDocument.value=await createClientDocumentDraft({client:client.value,title:(summaryKind.value==='across'?'Across-session review - ':'Session Summary - ')+workspaceSession.value.date,documentType:summaryKind.value==='across'?'across_session_review':'session_summary',periodStart:dateCoverage.start,periodEnd:dateCoverage.end,content,sourceManifest:result.sources});
  }
  sourceReview.value=null;summaryReviewError.value='';isEditingSummary.value=false;
  showSummaryOptions.value=false;showSummaryGuidance.value=false;showRefinement.value=false;therapistGuidance.value='';
}

// Only a freshly generated, single-session draft can enter an empty editor.
async function openGeneratedNote(){
  if(disposed || !singleNote.value || sourceReview.value || summaryUnsafe.value ||
    session.value.notes?.trim() || summarySaveError.value || transcriptError.value || transcriptLoading.value)return false
  const doc=summaryDocument.value, id=session.value.id, body=doc.content.body
  if(!await verifySavedSummary())return false
  if(disposed || session.value?.id!==id || summaryDocument.value!==doc)return false
  visitedRecord.value=true
  await nextTick()
  if(disposed || session.value?.id!==id || summaryDocument.value!==doc || doc.content.body!==body ||
    !singleNote.value || sourceReview.value || summaryUnsafe.value || session.value.notes?.trim() ||
    !recordEditor.value?.startGeneratedDraft(id,body,doc.id,doc.content.summaryGeneration.id))return false
  activeView.value='clinical'
  await nextTick()
  sessionScrollContainer.value?.scrollTo?.({top:0})
  return true
}
async function validateRecordSource(id){
  if(!id)return true
  if(sourceReview.value || summaryUnsafe.value || transcriptError.value || transcriptLoading.value)return false
  try {
    const safety=await checkSummarySourceSafety(id)
    if(!safety.safe)sourceReview.value=safety.review || {message:'Check the session source before approval.',sources:[]}
    return !!safety.safe
  } catch {return false}
}
const recordEditor=ref(null)
const singleNote=computed(()=>{
  const doc=summaryDocument.value, gen=doc?.content?.summaryGeneration
  return !!session.value && !client.value?.archived && session.value.status!=='completed' &&
    summaryKind.value==='session' && !!doc?.id && !!doc.content.body?.trim() &&
    gen?.anchorSessionId===session.value.id && gen.window==='current' && gen.sessionCount===1 &&
    !(doc.status==='completed' && needsTherapistReview.value)
})
const transferBlocked=computed(()=>reviewSaveBusy.value || isGenerating.value || isEditingSummary.value ||
  summarySwitching.value || !!sourceReview.value || summaryUnsafe.value || !!summarySaveError.value ||
  transcriptLoading.value || !!transcriptError.value || !!pendingSummary.value)
async function useReviewedNote(){
  if(!singleNote.value || transferBlocked.value)return
  const id=session.value.id, doc=summaryDocument.value, body=doc.content.body
  if(needsTherapistReview.value) await approveSummaryDraft()
  else {
    reviewSaveBusy.value=true
    try { if(!await verifySavedSummary())return }
    finally { reviewSaveBusy.value=false }
  }
  if(disposed || !singleNote.value || transferBlocked.value || needsTherapistReview.value ||
     session.value.id!==id || summaryDocument.value.id!==doc.id || summaryDocument.value.content.body!==body)return
  visitedRecord.value=true
  await nextTick()
  if(!disposed && singleNote.value && !transferBlocked.value && session.value.id===id && recordEditor.value?.useNote(id,body))activeView.value='clinical'
  else summaryReviewError.value='Finish editing or dictating your current record first.'
}
async function approveSummaryDraft(){
  if(!summaryDocument.value?.id || !needsTherapistReview.value || reviewSaveBusy.value || isEditingSummary.value)return;
  reviewSaveBusy.value=true;summaryReviewError.value='';
  try{
    clearTimeout(saveTimer);
    if(!await verifySavedSummary())throw new Error('Resolve any source-boundary issue before approving.');
    const content={...summaryDocument.value.content,summaryGeneration:{
      ...summaryDocument.value.content.summaryGeneration,reviewedAt:new Date().toISOString()
    }};
    summaryDocument.value=await saveClientDocumentDraft(summaryDocument.value,{content});
  }catch(error){summaryReviewError.value=error?.message||'Review status could not be saved. Please try again.'}
  finally{reviewSaveBusy.value=false}
}

async function savePreferredSummaryLens() {
  if (!client.value?.id) return;
  summaryPreferenceError.value = '';
  try {
    const updated = await updateClientSummaryPreference({ clientId: client.value.id, lens: summaryLens.value });
    client.value = { ...client.value, preferred_summary_lens: updated.preferred_summary_lens };
  } catch (err) {
    summaryPreferenceError.value = 'This approach will be used now, but the client preference could not be saved.';
  }
}

async function prepareCbtCareSuggestions() {
  if (!transcript.value?.id || !session.value?.clientId || preparingCbtCare.value) return;
  preparingCbtCare.value = true;
  cbtCareError.value = '';
  try {
    const response = await authenticatedFetch('/api/ai/transcript-cbt-care-suggestions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ transcriptId: transcript.value.id })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data?.error?.message || data?.error || 'CBT Therapy Focus suggestions could not be prepared.');
    }
    const payload = data?.data;
    if (!payload?.suggestions?.length) throw new Error('No CBT Therapy Focus suggestions were returned.');
    sessionStorage.setItem(
      `helios-care-suggestions:${session.value.clientId}`,
      JSON.stringify({
        suggestions: payload.suggestions,
        sessionId: payload.sessionId || session.value.id,
        lensId: 'gentle_cbt'
      })
    );
    await router.push({
      name: 'ClientWorkspace',
      params: { clientId: session.value.clientId },
      query: { tab: 'Therapy Focus', source: 'session-cbt' }
    });
  } catch (err) {
    cbtCareError.value = err?.message || 'CBT Therapy Focus suggestions could not be prepared.';
  } finally {
    preparingCbtCare.value = false;
  }
}

async function copySummary() {
  if(isGenerating.value)return;
  if (!summaryDocument.value?.content?.body || sourceReview.value || summaryUnsafe.value || needsTherapistReview.value) return;
  if(!await verifySavedSummary())return;
  copyError.value = '';
  try {
    await navigator.clipboard.writeText(summaryDocument.value.content.body);
    copySuccess.value = true;
    setTimeout(() => { copySuccess.value = false; }, 2000);
  } catch (err) {
    copyError.value = 'Failed to copy to clipboard. Please select and copy manually.';
    console.error('Failed to copy summary:', err);
  }
}

async function handleSummaryInput() {
  if (summaryDocument.value?.status === 'completed') return;
  if(summaryDocument.value?.content?.summaryGeneration?.reviewRequired)
    summaryDocument.value.content.summaryGeneration.reviewedAt=null;
  clearTimeout(saveTimer);
  summarySaveError.value = '';
  saveTimer = setTimeout(async () => {
    if (!summaryDocument.value || summaryDocument.value.status === 'completed') return;
    try {
      const updated = await saveClientDocumentDraft(summaryDocument.value, { content: summaryDocument.value.content });
      summaryDocument.value.version = updated.version;
      summarySaveError.value = '';
    } catch (err) {
      summarySaveError.value = 'Your changes could not be saved. Please try editing again.';
      console.error('Failed to auto-save summary:', err);
    }
  }, 1000);
}

async function loadTherapistProfile(){if(!supabase)return;try{const {data:{user}}=await supabase.auth.getUser();if(!user)return;const {data:profile}=await supabase.from('profiles').select('full_name').eq('id',user.id).maybeSingle();const metadataName=typeof user.user_metadata?.full_name==='string'?user.user_metadata.full_name.trim():'';therapistName.value=profile?.full_name?.trim()||metadataName||''}catch(e){console.warn('[Session] Could not load therapist identity',e)}}

async function loadSession(){
  reflectionHistory.value=[]
  reflectionError.value=false
  loading.value=true;
  error.value='';
  try{
    const {clientId,sessionId}=route.params;
    const [sessionData,clientData]=await Promise.all([getSession({clientId,sessionId}),getClient({clientId}),loadTherapistProfile()]);
    session.value=sessionData;
    if (!prepareRequested.value && route.query.view!=='summary' && summaryKind.value==='session' &&
        (sessionData.status==='completed' || sessionData.notes?.trim?.())) activeView.value='clinical';
    client.value=clientData;
    summaryDocument.value = summaryKind.value==='across'?await findAcrossSessionReview({clientId,sessionId}):await findSessionSummary({ clientId, sessionId });
    await verifySavedSummary();
    const previousGeneration = summaryDocument.value?.content?.summaryGeneration || null;
    summaryLens.value = normalizeSummaryLens(previousGeneration?.lens || clientData.preferred_summary_lens || 'integrative');
    summaryWindow.value = summaryKind.value==='across'?'recent':'current';
    excludeEarlierZoomNotes.value = previousGeneration?.excludeEarlierZoomNotes === true ||
      (previousGeneration?.excludeEarlierZoomNotes == null && Boolean(previousGeneration?.reviewCautions?.some(note => note.includes('Earlier Zoom notes excluded by therapist choice'))));
    showSummaryOptions.value = summaryUnsafe.value || !!sourceReview.value;
    if(visitedReflection.value)void loadReflectionSessions()
    showRefinement.value = false;
    loadTranscript();
  }catch(e){
    error.value='The session could not be loaded.';
  }finally{
    loading.value=false;
  }
}

async function loadTranscript(){
  if(!session.value?.id||!session.value?.clientId)return;
  transcriptLoading.value=true;transcriptError.value='';transcript.value=null;
  try{
    const sessionRef=String(session.value.id),clientId=String(session.value.clientId);
    const requestedId=typeof route.query.transcriptId==='string'?route.query.transcriptId:'';
    const params=requestedId?new URLSearchParams({id:requestedId}):new URLSearchParams({sessionRef,clientId});
    const response=await authenticatedFetch(`/api/zoom/transcripts?${params.toString()}`);
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data?.error||'Unable to load the linked transcript.');
    const source=requestedId?data?.transcript:data?.transcripts?.[0];
    if(requestedId&&!source)throw new Error('The assigned source could not be found. Return to Transcript Inbox to review it.');
    if(source&&(String(source.clientId)!==clientId||String(source.sessionRef)!==sessionRef||(requestedId&&source.id!==requestedId)))throw new Error('This transcript no longer belongs to this encounter. Return to Transcript Inbox to review its assignment.');
    transcript.value=source||null;
    if(!source && !summaryDocument.value && !prepareRequested.value && route.query.view!=='summary' &&
       summaryKind.value==='session' && !client.value?.archived && session.value?.id===sessionRef &&
       session.value.status==='in_progress' && activeView.value==='summary') activeView.value='clinical';
    if(source?.sourceReview?.state==='needs_review' && !sourceReview.value){
      sourceReview.value={message:'Check the linked source before drafting.',sources:[{transcriptId:source.id,state:'needs_review'}]}
    }
    if (source?.sourceReview?.state === 'needs_review' && requestedId && route.query.reviewSource === '1') {
      openSourceReview();
    }

  }catch(err){transcriptError.value=err?.message||'Unable to load the linked transcript.'}
  finally{transcriptLoading.value=false}
}

const summaryGeneration = computed(() => summaryDocument.value?.content?.summaryGeneration || null);
function summaryApproachLabel(lens) {
  return ({ clinical: 'Clinical', general: 'Integrative', integrative: 'Integrative', gentle_cbt: 'CBT', internal_family_systems: 'Internal Family Systems (IFS)', transactional_analysis: 'Transactional Analysis' })[lens] || 'Integrative';
}
function summaryWindowLabel(window) {
  return window === 'recent' ? 'Recent sessions' : 'This session';
}
const generatedSummaryLabel = computed(() => {
  const generation = summaryGeneration.value;
  const lens = generation?.lens || 'integrative';
  const window = generation?.window || 'current';
  return `${summaryApproachLabel(lens)} · ${summaryWindowLabel(window)} · Generated from transcript`;
});

const workspaceSession=computed(()=>{if(!session.value)return null;const dateObj=new Date(session.value.startedAt),isValidDate=!isNaN(dateObj.getTime());const sourceReady=session.value.status==='source_ready';return{id:session.value.id,clientId:session.value.clientId,status:sourceReady?'Transcript Ready':(session.value.status==='in_progress'?'Draft notes':(session.value.status==='completed'?'Completed':session.value.status)),clientName:client.value?.display_name||client.value?.name||'Unknown Client',date:isValidDate?dateObj.toLocaleDateString('en-US',{month:'long',day:'numeric',year:'numeric'}):'Pending',time:isValidDate?dateObj.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',hour12:true}):'',type:sourceReady?'Imported encounter':'Clinical encounter',videoProvider:'zoom',isInPerson:false}});
onMounted(loadSession);
</script>
