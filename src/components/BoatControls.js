import { defineComponent, onMounted, onUnmounted } from 'vue'
import * as THREE from 'three/webgpu'

export default defineComponent({
  name: 'BoatControls',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
    enabled: {
      type: Boolean,
      default: true,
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
    let speed = 0

    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase()
      if (!controlKeys.has(key)) return
      event.preventDefault()
      if (props.enabled) pressedKeys.add(key)
    }
    const handleKeyUp = (event) => {
      pressedKeys.delete(event.key.toLowerCase())
    }
    const clearPressedKeys = () => pressedKeys.clear()

    const updateBoat = (delta, elapsed) => {
      const boat = runtime.boat.value
      if (!boat) {
        runtime.forwardSpeed.value = 0
        return
      }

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
      runtime.forwardSpeed.value = Math.max(speed, 0)

      const turningStrength = Math.min(Math.abs(speed) / 2, 1)
      const yawRate = -steering * 0.9 * turningStrength * Math.sign(speed)
      runtime.wakeCurvature.value = speed > 0
        ? THREE.MathUtils.clamp(yawRate / speed, -0.15, 0.15)
        : 0
      boat.rotation.y += yawRate * delta
      boatForward.set(0, 0, -1).applyQuaternion(boat.quaternion)
      boat.position.addScaledVector(boatForward, speed * delta)
      boat.position.y = -0.45 + Math.sin(elapsed * 1.8) * 0.04
      boat.rotation.z = THREE.MathUtils.damp(
        boat.rotation.z,
        -steering * 0.2 * turningStrength * Math.sign(speed),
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
      runtime.forwardSpeed.value = 0
      runtime.wakeCurvature.value = 0
      if (runtime.updateBoat.value === updateBoat) runtime.updateBoat.value = null
    })

    return () => null
  },
})
