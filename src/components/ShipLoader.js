import { defineComponent, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import {
  applyToonMaterial,
  disposeModel,
  getHorizontalCollisionBounds,
  scalePropPosition,
} from './modelUtils.js'

const FLOAT_OFFSET = 0.45

const SHIP_PLACEMENTS = [
  { file: 'ship-pirate-large.glb', x: -190, z: -165, heading: -0.35 },
  { file: 'ship-large.glb', x: 0, z: -245, heading: 1.1 },
  { file: 'ship-pirate-medium.glb', x: 190, z: -165, heading: 2.1 },
  { file: 'ship-medium.glb', x: -220, z: 120, heading: 0.8 },
  { file: 'ship-pirate-small.glb', x: 145, z: -120, heading: 0 },
  { file: 'ship-small.glb', x: 220, z: 120, heading: 2.6 },
]

export default defineComponent({
  name: 'ShipLoader',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
  },
  emits: ['error'],
  setup(props, { emit }) {
    const { runtime } = props
    const up = new THREE.Vector3(0, 1, 0)
    const surfacePosition = new THREE.Vector3()
    const surfaceNormal = new THREE.Vector3()
    const shipTilt = new THREE.Quaternion()

    watch(
      () => runtime.scene.value,
      async (scene, _, onCleanup) => {
        if (!scene) return

        let cancelled = false
        let updateShips
        const sceneObjects = []
        const sourceModels = []
        const shipColliders = []
        const shipStates = []
        const disposeShips = () => {
          if (runtime.shipColliders.value === shipColliders) {
            runtime.shipColliders.value = []
          }
          if (runtime.updateShips.value === updateShips) {
            runtime.updateShips.value = null
          }
          for (const object of sceneObjects.splice(0)) scene.remove(object)
          for (const model of sourceModels.splice(0)) disposeModel(model)
        }

        onCleanup(() => {
          cancelled = true
          disposeShips()
        })

        const manager = new THREE.LoadingManager()
        manager.setURLModifier((url) => url.replace('/Textures/', '/textures/'))
        const loader = new GLTFLoader(manager)

        try {
          const results = await Promise.allSettled(
            SHIP_PLACEMENTS.map(async ({ file }) => ({
              file,
              model: (await loader.loadAsync(
                publicAsset(`models/props/ships/${file}`),
              )).scene,
            })),
          )
          const loaded = results
            .filter((result) => result.status === 'fulfilled')
            .map((result) => result.value)

          if (cancelled || runtime.disposed.value) {
            for (const { model } of loaded) disposeModel(model)
            return
          }

          sourceModels.push(...loaded.map(({ model }) => model))
          const failed = results.find((result) => result.status === 'rejected')
          if (failed) throw failed.reason
          for (const model of sourceModels) applyToonMaterial(model)

          const models = new Map(loaded.map(({ file, model }) => [file, model]))
          for (const placement of SHIP_PLACEMENTS) {
            const model = models.get(placement.file)
            const bounds = getHorizontalCollisionBounds(model)
            const position = scalePropPosition(placement.x, placement.z)
            const heading = placement.heading
            const cosine = Math.cos(heading)
            const sine = Math.sin(heading)
            const headingQuaternion = new THREE.Quaternion()
              .setFromAxisAngle(up, heading)
            const ship = new THREE.Group()
            ship.position.set(position.x, 0, position.z)
            ship.quaternion.copy(headingQuaternion)
            ship.add(model)
            ship.traverse((object) => {
              if (!object.isMesh) return
              object.castShadow = true
              object.receiveShadow = true
            })
            scene.add(ship)
            sceneObjects.push(ship)
            shipStates.push({ ship, position, headingQuaternion })
            shipColliders.push({
              x: position.x + bounds.centerX * cosine + bounds.centerZ * sine,
              z: position.z - bounds.centerX * sine + bounds.centerZ * cosine,
              halfWidthX: bounds.halfWidthX,
              halfWidthZ: bounds.halfWidthZ,
              rotation: heading,
            })
          }

          updateShips = (timeSeconds) => {
            const sampleSurface = runtime.sampleWaterSurface.value
            if (!sampleSurface) return

            for (const { ship, position, headingQuaternion } of shipStates) {
              sampleSurface(
                position.x,
                position.z,
                timeSeconds,
                surfacePosition,
                surfaceNormal,
              )
              ship.position.y = surfacePosition.y - FLOAT_OFFSET
              surfaceNormal.lerp(up, 0.35).normalize()
              shipTilt.setFromUnitVectors(up, surfaceNormal)
              ship.quaternion.copy(shipTilt).multiply(headingQuaternion)
            }
          }

          runtime.shipColliders.value = shipColliders
          runtime.updateShips.value = updateShips
        } catch (error) {
          disposeShips()
          if (!cancelled && !runtime.disposed.value) emit('error', error)
        }
      },
      { immediate: true },
    )

    return () => null
  },
})
