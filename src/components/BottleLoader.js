import { defineComponent, onUnmounted, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import { disposeModel, getHorizontalCollisionRadius } from './modelUtils.js'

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
    const collisionOffset = new THREE.Vector2()
    const up = new THREE.Vector3(0, 1, 0)
    let loadedBottle

    watch(
      () => runtime.scene.value,
      async (scene, _, onCleanup) => {
        if (!scene) return

        let cancelled = false
        let bottleModel
        let updateBottle
        let repositionBottle
        const bottlePosition = BOTTLE_POSITION.clone()
        const bottleMoveStart = BOTTLE_POSITION.clone()
        const bottleMoveTarget = BOTTLE_POSITION.clone()
        let bottleMoveStartTime = null
        let bottleMoveDuration = 1
        let bottleMoving = false
        let bottleCollisionActive = false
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
          if (runtime.repositionBottle.value === repositionBottle) {
            runtime.repositionBottle.value = null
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
          loadedBottle.scale.setScalar(0.5)
          loadedBottle.position.copy(BOTTLE_POSITION)
          loadedBottle.add(bottleModel)
          loadedBottle.userData.collisionRadius = getHorizontalCollisionRadius(loadedBottle)
          scene.add(loadedBottle)
          runtime.bottle.value = loadedBottle
          repositionBottle = (x, z, speed) => {
            bottleMoveStart.copy(bottlePosition)
            bottleMoveTarget.set(x, 0, z)
            bottleMoveStartTime = null
            bottleMoveDuration = 0.8 + Math.min(speed * 0.12, 0.8)
            bottleMoving = true
            bottleCollisionActive = true
          }
          runtime.repositionBottle.value = repositionBottle

          updateBottle = (timeSeconds) => {
            const sampleSurface = runtime.sampleWaterSurface.value
            if (!sampleSurface || !loadedBottle) return

            if (bottleMoving) {
              if (bottleMoveStartTime === null) bottleMoveStartTime = timeSeconds
              const progress = THREE.MathUtils.clamp(
                (timeSeconds - bottleMoveStartTime) / bottleMoveDuration,
                0,
                1,
              )
              bottlePosition.lerpVectors(
                bottleMoveStart,
                bottleMoveTarget,
                THREE.MathUtils.smoothstep(progress, 0, 1),
              )
              if (progress === 1) {
                bottlePosition.copy(bottleMoveTarget)
                bottleMoving = false
              }
            }

            const boat = runtime.boat.value
            if (bottleCollisionActive && boat) {
              const minimumDistance = boat.userData.collisionRadius
                + loadedBottle.userData.collisionRadius
                + 0.1
              collisionOffset.set(
                bottlePosition.x - boat.position.x,
                bottlePosition.z - boat.position.z,
              )
              const distance = collisionOffset.length()
              if (distance < minimumDistance) {
                if (distance < 1e-6) collisionOffset.set(1, 0)
                else collisionOffset.divideScalar(distance)

                const safeX = boat.position.x + collisionOffset.x * minimumDistance
                const safeZ = boat.position.z + collisionOffset.y * minimumDistance
                const correctionX = safeX - bottlePosition.x
                const correctionZ = safeZ - bottlePosition.z
                bottlePosition.set(safeX, 0, safeZ)
                if (bottleMoving) {
                  bottleMoveStart.x += correctionX
                  bottleMoveStart.z += correctionZ
                  bottleMoveTarget.x += correctionX
                  bottleMoveTarget.z += correctionZ
                }
              }
            }

            sampleSurface(
              bottlePosition.x,
              bottlePosition.z,
              timeSeconds,
              surfacePosition,
              surfaceNormal,
            )
            loadedBottle.position.set(
              bottlePosition.x,
              surfacePosition.y - 0.25,
              bottlePosition.z,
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
