<script setup>
import { onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { gsap } from 'gsap'

const props = defineProps({
  visible: {
    type: Boolean,
    default: false,
  },
})

const hint = ref(null)
let animation

onMounted(() => {
  gsap.set(hint.value, {
    y: 18,
    autoAlpha: 0,
    filter: 'blur(8px)',
  })
  animation = gsap.to(hint.value, {
    y: 0,
    autoAlpha: 1,
    filter: 'blur(0px)',
    duration: 0.4,
    ease: 'power2.out',
    paused: true,
  })
  if (props.visible) animation.play()
})

watch(
  () => props.visible,
  (visible) => {
    if (!animation) return
    if (visible) animation.play()
    else animation.reverse()
  },
)

onBeforeUnmount(() => {
  animation?.kill()
})
</script>

<template>
  <div
    class="bottle-proximity-hint-anchor"
    role="status"
    :aria-hidden="!visible"
  >
    <div ref="hint" class="bottle-proximity-hint">
      <span>Druk op</span>
      <kbd>SPATIE</kbd>
      <span>om te openen</span>
    </div>
  </div>
</template>
