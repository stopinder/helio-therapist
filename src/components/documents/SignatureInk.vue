<template>
  <svg v-if="validInk(lines)" viewBox="0 0 480 144" role="img" aria-label="Handwritten signature" class="block max-w-full" width="200" fill="none" stroke="#18333c" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
    <polyline v-for="(line,i) in lines" :key="i" :points="line.join(' ')" />
  </svg>
</template>
<script setup>
import {validInk} from '../../lib/signature.js'
defineProps({lines:Array})
</script>
