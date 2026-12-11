<template>
  <button type="button" class="button-secondary my-3" @click="open = true">Add resource</button>
  <ResourceEditor v-if="open" @close="open = false" @saved="save" />
</template>

<script setup>
import { ref } from 'vue'
import ResourceEditor from '../resources/ResourceEditor.vue'

const emit = defineEmits(['created'])
const open = ref(false)

function save(resource) {
  open.value = false
  emit('created', resource)
}
</script>
