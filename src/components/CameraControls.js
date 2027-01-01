import { defineComponent, onUnmounted, watch } from 'vue'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import * as THREE from 'three/webgpu'
import { gsap } from 'gsap'

const FOLLOW_CAMERA_FOV = 55

export default defineComponent({
  name: 'CameraControls',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
  },
  setup(props) {
    const { runtime } = props
    const cameraOffset = new THREE.Vector3(0, 6, 12)
    const boatMovement = new THREE.Vector3()

    watch(
      () => [
        runtime.camera.value,
        runtime.canvas.value,
        runtime.boat.value,
        runtime.cameraFollowBoat.value,
      ],
      ([camera, canvas, boat, followBoat], _, onCleanup) => {
        if (!camera || !canvas || !boat || !followBoat) return

        const controls = new OrbitControls(camera, canvas)
        controls.enableDamping = true
        controls.enablePan = false
        controls.maxPolarAngle = THREE.MathUtils.degToRad(89)
        controls.enabled = false
        runtime.cameraReady.value = false

        const viewDirection = new THREE.Vector3()
        camera.getWorldDirection(viewDirection)
        controls.target.copy(camera.position).addScaledVector(viewDirection, 30)

        const target = boat.position.clone().add(new THREE.Vector3(0, 1, 0))
        const destination = boat.position.clone().add(cameraOffset)
        const transitionDuration = window.matchMedia('(prefers-reduced-motion: reduce)').matches
          ? 0
          : 1.8
        const transition = gsap.timeline({
          onComplete: () => {
            if (runtime.disposed.value) return
            controls.update()
            controls.enabled = true
            previousBoatPosition.copy(boat.position)
            runtime.cameraReady.value = true
          },
        })
        transition.to(camera.position, {
          x: destination.x,
          y: destination.y,
          z: destination.z,
          duration: transitionDuration,
          ease: 'power2.inOut',
        }, 0)
        transition.to(controls.target, {
          x: target.x,
          y: target.y,
          z: target.z,
          duration: transitionDuration,
          ease: 'power2.inOut',
          onUpdate: () => camera.lookAt(controls.target),
        }, 0)
        transition.to(camera, {
          fov: FOLLOW_CAMERA_FOV,
          duration: transitionDuration,
          ease: 'power2.inOut',
          onUpdate: () => camera.updateProjectionMatrix(),
        }, 0)

        const previousBoatPosition = boat.position.clone()
        const updateCamera = () => {
          if (!runtime.cameraReady.value) return
          boatMovement.copy(boat.position).sub(previousBoatPosition)
          controls.target.add(boatMovement)
          camera.position.add(boatMovement)
          previousBoatPosition.copy(boat.position)
          controls.update()
        }
        runtime.updateCamera.value = updateCamera

        onCleanup(() => {
          if (runtime.updateCamera.value === updateCamera) {
            runtime.updateCamera.value = null
          }
          transition.kill()
          runtime.cameraReady.value = false
          controls.dispose()
        })
      },
      { immediate: true },
    )

    onUnmounted(() => {
      runtime.updateCamera.value = null
      runtime.cameraReady.value = false
    })

    return () => null
  },
})
