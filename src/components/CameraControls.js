import { defineComponent, onUnmounted, watch } from 'vue'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import * as THREE from 'three/webgpu'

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
      ],
      ([camera, canvas, boat], _, onCleanup) => {
        if (!camera || !canvas || !boat) return

        const controls = new OrbitControls(camera, canvas)
        controls.enableDamping = true
        controls.enablePan = false
        controls.maxPolarAngle = THREE.MathUtils.degToRad(89)
        controls.target.copy(boat.position).add(new THREE.Vector3(0, 1, 0))
        camera.position.copy(boat.position).add(cameraOffset)
        controls.update()

        const previousBoatPosition = boat.position.clone()
        const updateCamera = () => {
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
          controls.dispose()
        })
      },
      { immediate: true },
    )

    onUnmounted(() => {
      runtime.updateCamera.value = null
    })

    return () => null
  },
})
