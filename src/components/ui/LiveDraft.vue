<template>
  <section
    class="my-3 w-full min-w-0 rounded-panel border border-border-muted bg-surface p-4 text-left text-ink"
  >
    <div
      class="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-muted"
    >
      <span role="status" class="motion-safe:animate-pulse"
        >Draft in progress · awaiting checks</span
      >
      <button
        v-if="!instant"
        type="button"
        class="text-action-link"
        @click="skip"
      >
        Show full response
      </button>
    </div>
    <div
      ref="pane"
      aria-live="off"
      tabindex="0"
      aria-label="Draft in progress"
      class="mt-2 max-h-64 overflow-y-auto whitespace-pre-wrap break-words text-sm leading-6"
      @scroll="track"
      @wheel.passive="pauseFollow"
    >
      {{ visible }}
    </div>
  </section>
</template>
<script setup>
import { ref, watch, nextTick, onUnmounted } from 'vue'
const props = defineProps({ text: { type: String, required: true } })
const pane = ref(null)
const instant = ref(
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
)
const visible = ref('')
let timer,
  follow = true,
  previous = 0
function pauseFollow(event) {
  if (event.deltaY < 0) follow = false
}
function track() {
  const el = pane.value
  if (el.scrollTop < previous) follow = false
  else if (el.scrollTop + el.clientHeight >= el.scrollHeight - 2) follow = true
  previous = el.scrollTop
}
function tick() {
  clearTimeout(timer)
  const remaining = props.text.slice(visible.value.length)
  const count = Math.max(1, Math.ceil(remaining.length / 80))
  visible.value += instant.value
    ? remaining
    : remaining
        .match(/\s*\S+\s*/gu)
        ?.slice(0, count)
        .join('') || remaining
  nextTick(() => {
    if (pane.value && follow) pane.value.scrollTop = pane.value.scrollHeight
  })
  timer = visible.value.length < props.text.length ? setTimeout(tick, 42) : null
}
function skip() {
  instant.value = true
  tick()
}
watch(
  () => props.text,
  (value) => {
    if (!value.startsWith(visible.value)) visible.value = ''
    if (!timer) tick()
  },
  { immediate: true },
)
onUnmounted(() => clearTimeout(timer))
</script>
