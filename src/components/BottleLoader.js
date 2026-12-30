import { defineComponent, onUnmounted, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import {
  disposeModel,
  getHorizontalCollisionRadius,
  resolveCircleCollisions,
} from './modelUtils.js'

const START_POSITION = new THREE.Vector3(2, 0, -10)
const SINK_RISE_DURATION_SECONDS = 0.4
const SINK_RISE_HEIGHT = 0.3
const SINK_DURATION_SECONDS = 1
const SINK_DEPTH = 2.5
const BOTTLE_SURFACE_OFFSET = 0.5
const SINK_ANIMATION_DURATION = SINK_RISE_DURATION_SECONDS + SINK_DURATION_SECONDS
const LEAN_ROTATION = new THREE.Quaternion().setFromAxisAngle(
  new THREE.Vector3(0, 0, 1),
  THREE.MathUtils.degToRad(10),
)

function getSinkOffset(elapsed) {
  if (elapsed < SINK_RISE_DURATION_SECONDS) {
    const riseProgress = elapsed / SINK_RISE_DURATION_SECONDS
    return SINK_RISE_HEIGHT * THREE.MathUtils.smoothstep(riseProgress, 0, 1)
  }

  const sinkProgress = THREE.MathUtils.clamp(
    (elapsed - SINK_RISE_DURATION_SECONDS) / SINK_DURATION_SECONDS,
    0,
    1,
  )
  return THREE.MathUtils.lerp(
    SINK_RISE_HEIGHT,
    -SINK_DEPTH,
    THREE.MathUtils.smoothstep(sinkProgress, 0, 1),
  )
}

function getBottlePosition(index) {
  const angle = index * 2.399963229728653
  const distance = 18 + Math.sqrt(index) * 27
  return new THREE.Vector3(
    START_POSITION.x + Math.cos(angle) * distance,
    0,
    START_POSITION.z + Math.sin(angle) * distance,
  )
}

function whitenBottleGlass(model) {
  model.traverse((object) => {
    if (!object.isMesh) return

    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material]
    for (const material of materials) {
      if (material.name === 'M_Glass') material.color?.set(0xffffff)
    }
  })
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
        let sinkBottle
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
          if (runtime.sinkBottle.value === sinkBottle) {
            runtime.sinkBottle.value = null
          }
          for (const state of bottleStates) state.sinkResolve?.()
        })

        try {
          const gltf = await new GLTFLoader().loadAsync(publicAsset('models/Glass-Bottle.glb'))
          if (cancelled || runtime.disposed.value) {
            disposeModel(gltf.scene)
            return
          }

          bottleModel = gltf.scene
          whitenBottleGlass(bottleModel)
        for (const [index, message] of approvedMessages.entries()) {
            const text = (message.text || message.message).trim()
            const object = new THREE.Group()
            const position = getBottlePosition(index)
            object.scale.setScalar(0.5)
            object.position.set(position.x, position.y - SINK_DEPTH, position.z)
            object.add(bottleModel.clone(true))
            object.userData.collisionRadius = getHorizontalCollisionRadius(object)
            object.userData.message = {
              id: message._id || message.id || null,
              username: message.username || 'Anonieme gebruiker',
              text,
            }
            object.userData.spawned = false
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
              spawning: true,
              spawnStartTime: null,
              sinking: false,
              sinkStartTime: null,
              sinkOffset: 0,
              sinkPromise: null,
              sinkResolve: null,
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

          sinkBottle = (id) => {
            const state = bottleStates.find((item) => item.object.userData.message.id === id)
            if (!state) return Promise.resolve()
            if (state.sinkPromise) return state.sinkPromise

            state.sinking = true
            state.sinkPromise = new Promise((resolve) => {
              state.sinkResolve = resolve
            })
            return state.sinkPromise
          }
          runtime.sinkBottle.value = sinkBottle

          updateBottles = (timeSeconds) => {
            const sampleSurface = runtime.sampleWaterSurface.value
            if (!sampleSurface) return

            const boat = runtime.boat.value
            const floatingProps = [...runtime.buoys.value, ...runtime.barrels.value]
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

              if (state.spawning) {
                if (state.spawnStartTime === null) state.spawnStartTime = timeSeconds
                const elapsed = timeSeconds - state.spawnStartTime
                state.sinkOffset = getSinkOffset(SINK_ANIMATION_DURATION - elapsed)
                if (elapsed >= SINK_ANIMATION_DURATION) {
                  state.spawning = false
                  state.sinkOffset = 0
                  object.userData.spawned = true
                }
              }

              if (state.sinking) {
                if (state.sinkStartTime === null) state.sinkStartTime = timeSeconds
                const elapsed = timeSeconds - state.sinkStartTime
                state.sinkOffset = getSinkOffset(elapsed)
                if (elapsed >= SINK_ANIMATION_DURATION) {
                  state.sinking = false
                  object.userData.spawned = false
                  state.sinkResolve?.()
                  state.sinkResolve = null
                }
              }

              if (boat && object.userData.spawned) {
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

              const correction = resolveCircleCollisions(
                position,
                object.userData.collisionRadius,
                runtime.islandColliders.value,
                runtime.shipColliders.value,
                floatingProps,
              )
              if (state.moving && (correction.x !== 0 || correction.z !== 0)) {
                state.moveStart.x += correction.x
                state.moveStart.z += correction.z
                state.moveTarget.x += correction.x
                state.moveTarget.z += correction.z
              }

              sampleSurface(
                position.x,
                position.z,
                timeSeconds,
                surfacePosition,
                surfaceNormal,
              )
              object.position.set(
                position.x,
                surfacePosition.y - BOTTLE_SURFACE_OFFSET + state.sinkOffset,
                position.z,
              )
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
