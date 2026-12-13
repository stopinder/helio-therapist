<template>
  <fieldset class="sm:col-span-2 border-t border-border pt-3">
    <legend class="text-body-sm font-semibold">Document footer</legend>
    <p class="text-caption text-ink-muted mb-3">Your name, professional title and practice address come from your profile. Add the details you want printed on your documents.</p>
    <div class="grid gap-3 sm:grid-cols-2">
      <label v-for="field in fields" :key="field.key" class="text-body-sm">{{ field.label }}
        <input class="block mt-1 p-2 w-full border border-border rounded-control bg-surface" :placeholder="field.hint"
          :value="values[field.key]" :maxlength="field.max" @input="update(field.key,$event.target.value)" />
      </label>
    </div>
    <p v-if="preview" class="whitespace-pre-line break-words mt-4 border-t border-border pt-3 text-caption text-ink-secondary">{{ preview }}</p>
    <SignaturePad :model-value="values.signature" @update:model-value="update('signature',$event)" />
  </fieldset>
</template>
<script setup>
import SignaturePad from './SignaturePad.vue'
import {computed} from 'vue'
import {readFooter,writeFooter,therapistFooter} from '../../lib/therapistFooter.js'
const props=defineProps({modelValue:String,profile:Object})
const emit=defineEmits(['update:modelValue'])
const fields=[
  {key:'credentials',label:'Qualifications and credentials',hint:'e.g. MSc, MBACP',max:100},
  {key:'body',label:'Professional body',hint:'e.g. BACP or UKCP',max:100},
  {key:'number',label:'Registration number',hint:'As shown on the register',max:60},
  {key:'extra',label:'Additional footer text',hint:'Optional',max:180}
]
const values=computed(()=>readFooter(props.modelValue))
function update(key,value){emit('update:modelValue',writeFooter({...values.value,[key]:value}))}
const preview=computed(()=>therapistFooter({
  fullName:props.profile.fullName ?? props.profile.full_name,
  professionalTitle:props.profile.professionalTitle ?? props.profile.professional_title,
  address:props.profile.address ?? props.profile.practice_address,
  footer:props.modelValue
}))
</script>
