import { defineComponent, onMounted, onUnmounted } from 'vue'
import * as THREE from 'three/webgpu'

export default defineComponent({
  name: 'BoatControls',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
  },
  setup(props) {
    const { runtime } = props
    const pressedKeys = new Set()
    const controlKeys = new Set([
      'z', 'w', 's', 'q', 'd',
      'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
    ])
    const boatForward = new THREE.Vector3()
    const worldUp = new THREE.Vector3(0, 1, 0)
    let speed = 0
    let rippleStrength = 0

    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase()
      if (controlKeys.has(key)) {
        event.preventDefault()
        pressedKeys.add(key)
      }
    }
    const handleKeyUp = (event) => {
      pressedKeys.delete(event.key.toLowerCase())
    }
    const clearPressedKeys = () => pressedKeys.clear()

    const updateBoat = (delta, elapsed) => {
      const boat = runtime.boat.value
      if (!boat) return

      const forward = pressedKeys.has('z')
        || pressedKeys.has('w')
        || pressedKeys.has('arrowup')
      const reverse = pressedKeys.has('s') || pressedKeys.has('arrowdown')
      const left = pressedKeys.has('q') || pressedKeys.has('arrowleft')
      const right = pressedKeys.has('d') || pressedKeys.has('arrowright')
      const throttle = Number(forward) - Number(reverse)
      const steering = Number(right) - Number(left)

      speed += throttle * 4 * delta
      if (throttle === 0) speed *= Math.exp(-0.7 * delta)
      speed = THREE.MathUtils.clamp(speed, -3, 8)

      const turningStrength = Math.min(Math.abs(speed) / 2, 1)
      boat.rotation.y -= steering * 0.9 * turningStrength * Math.sign(speed) * delta
      boatForward.set(0, 0, -1).applyAxisAngle(worldUp, boat.rotation.y)
      boat.position.addScaledVector(boatForward, speed * delta)

      const targetRippleStrength = Math.min(Math.abs(speed) / 4, 1)
      const rippleResponse = targetRippleStrength > rippleStrength ? 4 : 1.1
      rippleStrength = THREE.MathUtils.damp(
        rippleStrength,
        targetRippleStrength,
        rippleResponse,
        delta,
      )
      runtime.boatWaveStrength.value = rippleStrength

      const ocean = runtime.ocean.value
      const timeSeconds = elapsed
      const rightX = -boatForward.z
      const rightZ = boatForward.x
      const centerHeight = ocean?.sampleSurface(
        boat.position.x,
        boat.position.z,
        timeSeconds,
      ).height ?? 0
      const bowHeight = ocean?.sampleSurface(
        boat.position.x + boatForward.x * 1.2,
        boat.position.z + boatForward.z * 1.2,
        timeSeconds,
      ).height ?? 0
      const sternHeight = ocean?.sampleSurface(
        boat.position.x - boatForward.x * 1.2,
        boat.position.z - boatForward.z * 1.2,
        timeSeconds,
      ).height ?? 0
      const rightHeight = ocean?.sampleSurface(
        boat.position.x + rightX * 0.65,
        boat.position.z + rightZ * 0.65,
        timeSeconds,
      ).height ?? 0
      const leftHeight = ocean?.sampleSurface(
        boat.position.x - rightX * 0.65,
        boat.position.z - rightZ * 0.65,
        timeSeconds,
      ).height ?? 0
      boat.position.y = (
        centerHeight + bowHeight + sternHeight + rightHeight + leftHeight
      ) / 5 + runtime.boatWaterlineOffset.value
      boat.rotation.x = THREE.MathUtils.damp(
        boat.rotation.x,
        Math.atan2(bowHeight - sternHeight, 2.4),
        3,
        delta,
      )
      boat.rotation.z = THREE.MathUtils.damp(
        boat.rotation.z,
        -steering * 0.08 + Math.atan2(rightHeight - leftHeight, 1.3),
        4,
        delta,
      )
    }

    onMounted(() => {
      runtime.updateBoat.value = updateBoat
      window.addEventListener('keydown', handleKeyDown)
      window.addEventListener('keyup', handleKeyUp)
      window.addEventListener('blur', clearPressedKeys)
    })

    onUnmounted(() => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', clearPressedKeys)
      pressedKeys.clear()
      if (runtime.updateBoat.value === updateBoat) runtime.updateBoat.value = null
      runtime.boatWaveStrength.value = 0
    })

    return () => null
  },
})
