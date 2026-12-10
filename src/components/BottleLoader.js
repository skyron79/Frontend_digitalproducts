import { defineComponent, onUnmounted, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import { disposeModel } from './modelUtils.js'

const BOTTLE_POSITION = new THREE.Vector3(2, 0, -10)
const LEAN_ROTATION = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  THREE.MathUtils.degToRad(10),
)

export default defineComponent({
  name: 'BottleLoader',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
  },
  emits: ['error'],
  setup(props, { emit }) {
    const { runtime } = props
    const surfacePosition = new THREE.Vector3()
    const surfaceNormal = new THREE.Vector3()
    const up = new THREE.Vector3(0, 1, 0)
    let loadedBottle

    watch(
      () => runtime.scene.value,
      async (scene, _, onCleanup) => {
        if (!scene) return

        let cancelled = false
        let bottleModel
        let updateBottle
        onCleanup(() => {
          cancelled = true
          if (loadedBottle) {
            scene.remove(loadedBottle)
            if (runtime.bottle.value === loadedBottle) runtime.bottle.value = null
            loadedBottle = undefined
          }
          if (bottleModel) disposeModel(bottleModel)
          if (runtime.updateBottle.value === updateBottle) {
            runtime.updateBottle.value = null
          }
        })

        const loader = new GLTFLoader()

        try {
          const gltf = await loader.loadAsync(publicAsset('models/Glass-Bottle.glb'))
          if (cancelled || runtime.disposed.value) {
            disposeModel(gltf.scene)
            return
          }

          bottleModel = gltf.scene
          loadedBottle = new THREE.Group()
          loadedBottle.position.copy(BOTTLE_POSITION)
          loadedBottle.add(bottleModel)
          scene.add(loadedBottle)
          runtime.bottle.value = loadedBottle

          updateBottle = (timeSeconds) => {
            const sampleSurface = runtime.sampleWaterSurface.value
            if (!sampleSurface || !loadedBottle) return

            sampleSurface(
              BOTTLE_POSITION.x,
              BOTTLE_POSITION.z,
              timeSeconds,
              surfacePosition,
              surfaceNormal,
            )
            loadedBottle.position.set(
              BOTTLE_POSITION.x,
              surfacePosition.y - 0.5,
              BOTTLE_POSITION.z,
            )
            surfaceNormal.lerp(up, 0.35).normalize()
            loadedBottle.quaternion
              .setFromUnitVectors(up, surfaceNormal)
              .multiply(LEAN_ROTATION)
          }
          runtime.updateBottle.value = updateBottle
        } catch (error) {
          if (!cancelled && !runtime.disposed.value) emit('error', error)
        }
      },
      { immediate: true },
    )

    onUnmounted(() => {
      if (runtime.bottle.value) runtime.bottle.value = null
    })

    return () => null
  },
})
