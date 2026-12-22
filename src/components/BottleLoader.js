import { defineComponent, onUnmounted, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import { disposeModel, getHorizontalCollisionRadius } from './modelUtils.js'

const START_POSITION = new THREE.Vector3(2, 0, -10)
const LEAN_ROTATION = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  THREE.MathUtils.degToRad(10),
)

function getBottlePosition(index) {
  if (index === 0) return new THREE.Vector3(3, 0, -14)

  const angle = index * 2.399963229728653
  const distance = 4 + Math.sqrt(index) * 5
  return new THREE.Vector3(
    START_POSITION.x + Math.cos(angle) * distance,
    0,
    START_POSITION.z + Math.sin(angle) * distance,
  )
}

export default defineComponent({
  name: 'BottleLoader',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
    messages: {
      type: Array,
      default: () => [],
    },
  },
  emits: ['error'],
  setup(props, { emit }) {
    const { runtime } = props
    const surfacePosition = new THREE.Vector3()
    const surfaceNormal = new THREE.Vector3()
    const collisionOffset = new THREE.Vector2()
    const up = new THREE.Vector3(0, 1, 0)

    watch(
      () => [runtime.scene.value, props.messages],
      async ([scene, messages], _, onCleanup) => {
        if (!scene) return

        const approvedMessages = messages.filter((message) => {
          const text = message?.text || message?.message
          return message?.status === 'approved' && typeof text === 'string' && text.trim()
        })

        if (approvedMessages.length === 0) {
          runtime.bottles.value = []
          return
        }

        let cancelled = false
        let bottleModel
        let updateBottles
        let repositionBottle
        const bottleStates = []

        onCleanup(() => {
          cancelled = true
          for (const state of bottleStates) scene.remove(state.object)
          runtime.bottles.value = runtime.bottles.value.filter(
            (bottle) => !bottleStates.some((state) => state.object === bottle),
          )
          if (bottleModel) disposeModel(bottleModel)
          if (runtime.updateBottles.value === updateBottles) {
            runtime.updateBottles.value = null
          }
          if (runtime.repositionBottle.value === repositionBottle) {
            runtime.repositionBottle.value = null
          }
        })

        try {
          const gltf = await new GLTFLoader().loadAsync(publicAsset('models/Glass-Bottle.glb'))
          if (cancelled || runtime.disposed.value) {
            disposeModel(gltf.scene)
            return
          }

          bottleModel = gltf.scene
          for (const [index, message] of approvedMessages.entries()) {
            const text = (message.text || message.message).trim()
            const object = new THREE.Group()
            const position = getBottlePosition(index)
            object.scale.setScalar(0.5)
            object.position.copy(position)
            object.add(bottleModel.clone(true))
            object.userData.collisionRadius = getHorizontalCollisionRadius(object)
            object.userData.message = {
              username: message.username || 'Anonieme gebruiker',
              text,
            }
            object.userData.readArmed = true
            object.userData.collisionArmed = true
            scene.add(object)

            bottleStates.push({
              object,
              position,
              moveStart: position.clone(),
              moveTarget: position.clone(),
              moveStartTime: null,
              moveDuration: 1,
              moving: false,
            })
          }

          runtime.bottles.value = bottleStates.map((state) => state.object)
          repositionBottle = (bottle, x, z, speed) => {
            const state = bottleStates.find((item) => item.object === bottle)
            if (!state) return

            state.moveStart.copy(state.position)
            state.moveTarget.set(x, 0, z)
            state.moveStartTime = null
            state.moveDuration = 0.8 + Math.min(speed * 0.12, 0.8)
            state.moving = true
          }
          runtime.repositionBottle.value = repositionBottle

          updateBottles = (timeSeconds) => {
            const sampleSurface = runtime.sampleWaterSurface.value
            if (!sampleSurface) return

            const boat = runtime.boat.value
            for (const state of bottleStates) {
              const { object, position } = state
              if (state.moving) {
                if (state.moveStartTime === null) state.moveStartTime = timeSeconds
                const progress = THREE.MathUtils.clamp(
                  (timeSeconds - state.moveStartTime) / state.moveDuration,
                  0,
                  1,
                )
                position.lerpVectors(
                  state.moveStart,
                  state.moveTarget,
                  THREE.MathUtils.smoothstep(progress, 0, 1),
                )
                if (progress === 1) {
                  position.copy(state.moveTarget)
                  state.moving = false
                }
              }

              if (boat) {
                const minimumDistance = boat.userData.collisionRadius
                  + object.userData.collisionRadius
                  + 0.1
                collisionOffset.set(
                  position.x - boat.position.x,
                  position.z - boat.position.z,
                )
                const distance = collisionOffset.length()
                if (distance < minimumDistance) {
                  if (distance < 1e-6) collisionOffset.set(1, 0)
                  else collisionOffset.divideScalar(distance)

                  const safeX = boat.position.x + collisionOffset.x * minimumDistance
                  const safeZ = boat.position.z + collisionOffset.y * minimumDistance
                  const correctionX = safeX - position.x
                  const correctionZ = safeZ - position.z
                  position.set(safeX, 0, safeZ)
                  if (state.moving) {
                    state.moveStart.x += correctionX
                    state.moveStart.z += correctionZ
                    state.moveTarget.x += correctionX
                    state.moveTarget.z += correctionZ
                  }
                }
              }

              sampleSurface(
                position.x,
                position.z,
                timeSeconds,
                surfacePosition,
                surfaceNormal,
              )
              object.position.set(position.x, surfacePosition.y - 0.25, position.z)
              surfaceNormal.lerp(up, 0.35).normalize()
              object.quaternion
                .setFromUnitVectors(up, surfaceNormal)
                .multiply(LEAN_ROTATION)
            }
          }
          runtime.updateBottles.value = updateBottles
        } catch (error) {
          if (!cancelled && !runtime.disposed.value) emit('error', error)
        }
      },
      { immediate: true },
    )

    onUnmounted(() => {
      runtime.bottles.value = []
    })

    return () => null
  },
})
