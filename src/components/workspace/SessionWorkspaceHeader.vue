<template>
  <header class="bg-surface border-b border-border-muted px-inline-lg py-stack-md">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-stack-md">
      <div class="flex items-center gap-inline-md">
        <RouterLink
            :to="`/clients/${session.clientId}`"
            class="h-10 w-10 rounded-pill bg-avatar flex items-center justify-center text-h3 font-semibold text-ink shrink-0 hover:bg-avatar-hover transition-colors"
            aria-label="Back to client" title="Back to client"
        >
          ←
        </RouterLink>

        <div class="flex flex-col min-w-0">
          <div class="flex items-center gap-inline-sm flex-wrap">
            <h1 class="text-h2 font-semibold text-ink truncate">
              {{ session.clientName }}
            </h1>
            <StatusBadge status="active" :label="session.status" />
          </div>

          <div class="flex flex-wrap items-center gap-x-inline-md gap-y-0 text-caption text-ink-muted">
            <span class="font-medium">
              {{ session.type }}
            </span>
            <span>
              {{ session.date }} at {{ session.time }}
            </span>
          </div>
        </div>
      </div>

      <div class="flex items-center gap-inline-sm">
        <button
            v-if="!isTranscriptReady && session.status !== 'Completed'"
            @click="emit('join-meeting')"
            :disabled="isInPerson || joiningMeeting"
            :aria-busy="joiningMeeting"
            class="px-inline-sm py-stack-xs bg-[#0b4654] text-white text-body-sm font-medium rounded-control hover:bg-[#123f49] disabled:opacity-50 transition-colors"
        >
          {{ joiningMeeting ? 'Opening Zoom…' : videoLabel }}
        </button>


      </div>
    </div>

    <p
        v-if="!isInPerson && !isTranscriptReady && session.status !== 'Completed'"
        class="mt-stack-sm text-caption text-ink-muted"
    >
      Zoom opens separately. Keep this session open for your notes.
    </p>

    <div
        v-if="meetingError"
        role="alert"
        class="mt-stack-sm rounded-control border border-state-danger/20 bg-state-danger/5 px-inline-md py-stack-xs text-body-sm text-state-danger"
    >
      {{ meetingError }}
    </div>
  </header>
</template>

<script setup>
import { computed } from 'vue'
import { RouterLink } from 'vue-router'
import StatusBadge from './StatusBadge.vue'
import { videoProviderService } from '../../lib/videoProvider.js'

const props = defineProps({
  session: {
    type: Object,
    required: true
  },
  joiningMeeting: {
    type: Boolean,
    default: false
  },
  meetingError: {
    type: String,
    default: ''
  }
})

const emit = defineEmits(['join-meeting'])

const isInPerson = computed(() => props.session.type === 'In-person')
const isTranscriptReady = computed(() => props.session.status === 'Transcript Ready')

const videoLabel = computed(() =>
    isInPerson.value
        ? 'In-person session'
        : videoProviderService.getVideoActionLabel({
          videoProvider: 'zoom',
          meetingUrl: 'server-resolved',
          status: props.session.status
        })
)
</script>

