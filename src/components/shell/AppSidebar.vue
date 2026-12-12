<template>
  <div class="flex h-full flex-col bg-sidebar text-sidebar-fg">
    <div class="flex h-16 shrink-0 items-center justify-between border-b border-sidebar-border px-5">
      <router-link to="/overview" class="flex min-w-0 items-center gap-2.5 rounded-control focus-visible:outline-sidebar-muted" aria-label="Helios home">
        <img
          src="/brand/helios-mark.png"
          alt=""
          class="h-9 w-9 shrink-0 object-contain"
          aria-hidden="true"
        />
        <span class="min-w-0 leading-none">
          <span class="block font-serif text-[1.35rem] font-semibold text-sidebar-fg">Helios</span>
          <span class="mt-1 block truncate text-[0.58rem] uppercase tracking-[0.16em] text-sidebar-muted">
            {{ accountIdentity.practiceName || 'Practice' }}
          </span>
        </span>
      </router-link>

      <button
        v-if="mobile"
        class="-mr-2 p-2 text-sidebar-muted hover:text-sidebar-fg"
        aria-label="Close menu"
        @click="$emit('close')"
      >
        <X class="workspace-icon-lg" />
      </button>
    </div>

    <nav class="sidebar-navigation flex-1 min-h-0 overflow-y-auto px-3 py-2 space-y-2">
      <section v-for="group in navGroups" :key="group.label" :class="{ 'practice-nav pt-2': group.label === 'Practice' }">
        <h2 v-if="group.label === 'Practice'" class="px-3 mb-1 text-sm leading-5 font-semibold text-sidebar-fg">Practice</h2>
        <p v-else class="px-3 mb-1 type-eyebrow text-sidebar-muted/60">{{ group.label }}</p>
        <div class="space-y-0.5">
          <router-link
            v-for="item in group.items"
            :key="item.name"
            :to="item.path"
            class="group relative flex items-center gap-2.5 min-h-touch px-2.5 rounded-control type-ui transition-colors duration-150"
            :class="isNavActive(item.path)
              ? 'bg-sidebar-active text-sidebar-fg font-semibold shadow-[inset_0_1px_1px_rgba(255,255,255,0.05)]'
              : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg hover:translate-x-0.5'"
            @click="handleNavigation"
          >
            <div
              v-if="isNavActive(item.path)"
              class="absolute left-0 top-2.5 bottom-2.5 w-1 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span class="icon-surface !h-7 !w-7 border-none" :class="item.iconTone">
              <component :is="item.icon" class="workspace-icon-sm" aria-hidden="true" />
            </span>
            <span>{{ item.name }}</span>
          </router-link>
        </div>
      </section>
    </nav>

    <div class="shrink-0 border-t border-sidebar-border px-3 py-1">
      <router-link to="/help" class="flex min-h-touch items-center gap-2.5 rounded-control px-2.5 type-ui text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-fg" :class="{ 'bg-sidebar-active text-sidebar-fg font-semibold': isNavActive('/help') }" @click="handleNavigation">
        <span class="icon-surface !h-7 !w-7 border-none icon-surface-reflection"><CircleHelp class="workspace-icon-sm" aria-hidden="true" /></span>
        <span>Help</span>
      </router-link>
      <router-link
        to="/settings"
        class="flex min-h-touch items-center gap-2.5 rounded-control px-2.5 type-ui text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-fg"
        @click="handleNavigation"
      >
        <span class="icon-surface !h-7 !w-7 border-none icon-surface-reflection">
          <Settings class="workspace-icon-sm" aria-hidden="true" />
        </span>
        <span>Settings</span>
      </router-link>
    </div>
  </div>
</template>

<script setup>
import { computed } from 'vue'
import { useStripeStatus } from '../../lib/payments.js'
import { useRoute } from 'vue-router'
import {
  CircleHelp,
  CreditCard,
  CalendarDays,
  FileText,
  GraduationCap,
  Inbox,
  LayoutDashboard,
  Settings,
  Users,
  X
} from '@lucide/vue'

const props = defineProps({
  mobile: Boolean,
  accountIdentity: {
    type: Object,
    required: true
  }
})

const emit = defineEmits(['close', 'sign-out'])
const route = useRoute()

const stripe = useStripeStatus()
const navGroups = computed(() => [
  {
    label: 'Workspace',
    items: [
      { name: 'Today', path: '/overview', icon: LayoutDashboard, iconTone: 'icon-surface-accent' },
      { name: 'Clients', path: '/clients', icon: Users, iconTone: 'icon-surface-accent' },
      { name: 'Calendar', path: '/calendar', icon: CalendarDays, iconTone: 'icon-surface-reflection' },
      { name: 'Documents', path: '/documents', icon: FileText, iconTone: 'icon-surface-reflection' },
      { name: 'Transcript Inbox', path: '/transcripts', icon: Inbox, iconTone: 'icon-surface-reflection' }
    ]
  },
  {
    label: 'Reflection',
    items: [
      { name: 'Reflect', path: '/supervision', icon: GraduationCap, iconTone: 'icon-surface-reflection' }
    ]
  },
  ...(stripe.value.connected ? [{
    label: 'Practice',
    items: [
      { name: 'Payments', path: '/payments', icon: CreditCard, iconTone: 'icon-surface-accent' }
    ]
  }] : [])
])

function isNavActive(path) {
  return route.path === path || route.path.startsWith(`${path}/`)
}

function handleNavigation() {
  if (props.mobile) emit('close')
}
</script>

<style scoped>
@media (max-height: 580px) {
  .sidebar-navigation p { display:none }
  .sidebar-navigation { padding-block: 4px }
  .sidebar-navigation section + section { margin-top: 2px }
  .sidebar-navigation .practice-nav { margin-top: 6px; padding-top: 0 }
  .sidebar-navigation :deep(a) { min-height: 36px }
}
@media (max-height: 380px) {
  .sidebar-navigation :deep(a) { min-height: 32px }
}
@media (max-height: 480px) {
  .sidebar-navigation { flex:none; overflow:visible }
  .bg-sidebar { overflow-y:auto }
}
</style>
