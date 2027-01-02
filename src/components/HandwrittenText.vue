<script setup>
import { onBeforeUnmount, ref, watch } from 'vue'
import { gsap } from 'gsap'

const props = defineProps({
  text: {
    type: String,
    default: '',
  },
})

const visibleText = ref('')
let animation

watch(
  () => props.text,
  (text) => {
    animation?.kill()

    const characters = Array.from(text)
    const visibleCharacters = Array.from(visibleText.value)
    let sharedPrefixLength = 0

    while (
      sharedPrefixLength < visibleCharacters.length
      && visibleCharacters[sharedPrefixLength] === characters[sharedPrefixLength]
    ) {
      sharedPrefixLength += 1
    }

    visibleText.value = characters.slice(0, sharedPrefixLength).join('')
    if (sharedPrefixLength === characters.length) return

    const progress = { characters: sharedPrefixLength }
    animation = gsap.to(progress, {
      characters: characters.length,
      duration: Math.min(6, Math.max(0.15, (characters.length - sharedPrefixLength) * 0.045)),
      ease: 'none',
      onUpdate: () => {
        visibleText.value = characters.slice(0, Math.floor(progress.characters)).join('')
      },
      onComplete: () => {
        visibleText.value = text
      },
    })
  },
  { immediate: true },
)

onBeforeUnmount(() => {
  animation?.kill()
})
</script>

<template>
  <span class="handwritten-text" :aria-label="text">{{ visibleText }}</span>
</template>
