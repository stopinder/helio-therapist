<template>
  <header class="bg-surface border-b border-border-muted workspace-bar">
    <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
      <div class="flex items-center gap-inline-md">
        <RouterLink
            :to="{name:'ClientWorkspace',params:{clientId:session.clientId},query:{tab:returnTab}}"
            class="h-10 w-10 rounded-pill bg-avatar flex items-center justify-center text-h3 font-semibold text-ink shrink-0 hover:bg-avatar-hover transition-colors"
            :aria-label="`Back to ${returnTab}`" :title="`Back to ${returnTab}`"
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

    </div>
  </header>
</template>

<script setup>
import { RouterLink } from 'vue-router'
import StatusBadge from './StatusBadge.vue'
defineProps({
  session: { type:Object, required:true },
  returnTab: { type:String, default:'Session history' }
})
</script>
