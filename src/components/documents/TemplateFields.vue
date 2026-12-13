<template>
  <details class="text-body-sm my-2">
    <summary class="cursor-pointer text-action-link">Automatic fields</summary>
    <p class="my-2">Type these fields into your template. Helios fills them when you create a document. Missing details stay in brackets for review.</p>
    <div class="flex flex-wrap gap-2"><code v-for="key in keys" :key="key" class="bg-surface-subtle p-1 rounded">[{{ key }}]</code></div>
  </details>
</template>
<script setup>
import {fieldValues} from '../../lib/templateFields.js'
const keys=Object.keys(fieldValues())
</script>
