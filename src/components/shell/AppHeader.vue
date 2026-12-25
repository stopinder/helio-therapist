<template>
  <header class="shell-tools flex min-h-16 shrink-0 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border-muted bg-surface px-inline-lg py-2 sm:flex-nowrap md:px-6">
    <div class="flex min-w-0 items-center gap-inline-md">
      <button
        class="-ml-2 rounded-control p-2 text-ink-secondary hover:bg-surface-subtle md:hidden"
        aria-label="Open menu"
        @click="$emit('open-menu')"
      >
        <Menu class="workspace-icon-lg" />
      </button>

      <div class="min-w-0">
        <h2 v-if="showPageName" class="truncate type-body-medium text-ink">{{ pageName }}</h2>
        <div
          class="type-metadata text-ink-muted"
          data-testid="global-appointment-clock"
          :data-appointment-status="appointmentStatus"
          aria-live="polite"
        >
          <div
            v-if="nextAppointment"
            class="flex flex-wrap items-baseline gap-x-1.5"
            :class="{
              'text-ink-secondary': appointmentStatus === 'approaching',
              'text-accent font-medium': appointmentStatus === 'warning',
              'text-state-danger font-semibold': appointmentStatus === 'imminent'
            }"
          >
            <span>{{ nextAppointment.source === 'google' ? 'Next calendar event' : 'Next appointment' }} ·</span>
            <time class="tabular-nums" :datetime="nextAppointment.start.toISOString()">{{ nextAppointmentTimeLabel }}</time>
            <span v-if="nextAppointmentCountdownLabel">({{ nextAppointmentCountdownLabel }})</span>
          </div>
          <span v-else class="text-ink-subtle">No appointment scheduled</span>
        </div>
      </div>
    </div>

    <div class="ml-auto flex shrink-0 items-center justify-end gap-1.5 sm:gap-2">
      <time
        class="type-ui shrink-0 tabular-nums text-ink-secondary"
        :datetime="now.toISOString()"
        :aria-label="`Current local time: ${currentTimeLabel}`"
        data-testid="global-current-clock"
      >
        {{ currentTimeLabel }}
      </time>

      <button
        type="button"
        class="action-compact inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-control border border-border-muted bg-surface px-3 type-ui font-semibold text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink"
        :class="{ 'bg-surface-subtle text-ink': isPanelOpen }"
        aria-label="Ask Helios"
        aria-controls="ask-helios-panel"
        :aria-expanded="isPanelOpen"
        @click="togglePanel"
      >
        <Sparkles class="workspace-icon-sm text-accent" aria-hidden="true" />
        <span class="hidden sm:inline">Ask Helios</span>
      </button>

      <span class="mx-1 hidden h-6 w-px bg-border-muted md:block" aria-hidden="true"></span>

      <button
        type="button"
        class="relative inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-action-primary bg-action-primary text-on-action transition-colors hover:bg-action-primary-hover"
        :aria-label="outstandingReminderCount ? `Quick capture, pending reminders: ${outstandingReminderCount}` : 'Quick capture'"
        title="Quick capture"
        :aria-expanded="quickCaptureOpen"
        aria-haspopup="dialog"
        @click="$emit('toggle-quick-capture')"
      >
        <FilePenLine class="workspace-icon-sm" aria-hidden="true" />
        <span
          v-if="outstandingReminderCount"
          class="absolute -right-1 -top-1 rounded-pill bg-action-primary px-1 type-metadata font-semibold text-on-action ring-1 ring-surface"
          aria-hidden="true"
        >
          {{ outstandingReminderCount > 99 ? '99+' : outstandingReminderCount }}
        </span>
      </button>

      <router-link
        v-if="routePath !== '/schedule'"
        to="/schedule"
        class="action-compact inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-control border border-border-muted bg-surface text-ink-secondary transition-colors hover:bg-surface-subtle hover:text-ink lg:w-auto lg:gap-1.5 lg:px-3"
        aria-label="Schedule appointment"
        title="Schedule appointment"
      >
        <CalendarDays class="workspace-icon-sm text-accent" aria-hidden="true" />
        <span class="hidden lg:inline">Schedule</span>
      </router-link>

      <button
        type="button"
        class="action-compact inline-flex h-9 min-w-[3.5rem] shrink-0 items-center justify-center whitespace-nowrap rounded-control border px-2.5 type-ui font-semibold transition-colors"
        :class="canJoinNextAppointment
          ? 'border-action-primary bg-action-primary text-on-action hover:bg-action-primary-hover'
          : 'border-border-muted bg-surface-subtle text-ink-subtle cursor-default'"
        :disabled="!canJoinNextAppointment || joiningNextAppointment"
        :title="canJoinNextAppointment ? 'Join next appointment' : 'No joinable appointment'"
        @click="$emit('join-next-appointment')"
      >
        {{ joiningNextAppointment ? 'Opening…' : 'Join' }}
      </button>
    </div>
  </header>
</template>

<script setup>
import { CalendarDays, FilePenLine, Menu, Sparkles } from '@lucide/vue'
import { computed } from 'vue'
import { useAskHelios } from '../../composables/useAskHelios.js'

const { isPanelOpen, togglePanel } = useAskHelios()

const props = defineProps({
  pageName: { type: String, required: true },
  routePath: { type: String, required: true },
  now: { type: Date, required: true },
  currentTimeLabel: { type: String, required: true },
  nextAppointment: { type: Object, default: null },
  nextAppointmentTimeLabel: { type: String, default: '' },
  nextAppointmentCountdownLabel: { type: String, default: '' },
  appointmentStatus: { type: String, required: true },
  canJoinNextAppointment: Boolean,
  joiningNextAppointment: Boolean,
  outstandingReminderCount: { type: Number, default: 0 },
  quickCaptureOpen: Boolean
})

const showPageName = computed(() => !props.routePath.startsWith('/supervision'))

defineEmits(['open-menu', 'toggle-quick-capture', 'join-next-appointment'])
</script>
