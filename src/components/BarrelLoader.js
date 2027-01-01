import { defineComponent, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import {
  applyToonMaterial,
  disposeModel,
  getHorizontalCollisionRadius,
  isClearOfIslandColliders,
  isClearOfShips,
  scalePropPosition,
} from './modelUtils.js'

const OCEAN_BARREL_PLACEMENTS = [
  { x: 55, z: -230, scale: 0.9 },
  { x: -100, z: -235, scale: 0.85 },
  { x: 0, z: 230, scale: 0.95 },
  { x: 150, z: 235, scale: 0.9 },
  { x: -245, z: 230, scale: 0.9 },
  { x: -250, z: -100, scale: 1 },
  { x: 250, z: 50, scale: 0.9 },
  { x: 250, z: -200, scale: 0.95 },
  { x: -80, z: 245, scale: 1 },
  { x: 40, z: -240, scale: 0.85 },
  { x: -245, z: -220, scale: 0.95 },
  { x: 210, z: 220, scale: 0.9 },
]

const START_POSITION = new THREE.Vector3(0, 0, -10)
const START_CLEARANCE = 55
const OBJECT_CLEARANCE = 20
const BOTTOM_SUBMERGENCE = 0.2
const SWAY_ANGLE = THREE.MathUtils.degToRad(3)
const up = new THREE.Vector3(0, 1, 0)

function randomBetween(min, max) {
  return min + Math.random() * (max - min)
}

export default defineComponent({
  name: 'BarrelLoader',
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
    const smoothedNormal = new THREE.Vector3()
    const surfaceTilt = new THREE.Quaternion()
    const swayRotation = new THREE.Quaternion()
    const swayEuler = new THREE.Euler()

    watch(
      () => [
        runtime.scene.value,
        runtime.islandColliders.value,
        runtime.shipColliders.value,
        runtime.buoys.value,
      ],
      async ([scene, islandColliders, shipColliders, buoys], _, onCleanup) => {
        if (
          !scene
          || islandColliders.length === 0
          || shipColliders.length === 0
          || buoys.length === 0
        ) return

        let cancelled = false
        let barrelModel
        let updateBarrels
        let repositionBarrel
        const sceneObjects = []
        const barrelStates = []
        const disposeBarrels = () => {
          if (runtime.barrels.value === sceneObjects) runtime.barrels.value = []
          if (runtime.updateBarrels.value === updateBarrels) {
            runtime.updateBarrels.value = null
          }
          if (runtime.repositionBarrel.value === repositionBarrel) {
            runtime.repositionBarrel.value = null
          }
          for (const object of sceneObjects.splice(0)) scene.remove(object)
          if (barrelModel) {
            disposeModel(barrelModel)
            barrelModel = undefined
          }
        }

        onCleanup(() => {
          cancelled = true
          disposeBarrels()
        })

        const manager = new THREE.LoadingManager()
        manager.setURLModifier((url) => url.replace('/Textures/', '/textures/'))

        try {
          barrelModel = (await new GLTFLoader(manager).loadAsync(
            publicAsset('models/props/misc/barrel.glb'),
          )).scene
          if (cancelled || runtime.disposed.value) {
            disposeModel(barrelModel)
            barrelModel = undefined
            return
          }
          applyToonMaterial(barrelModel)

          const modelBounds = new THREE.Box3().setFromObject(barrelModel)
          const buoyColliders = buoys.map((buoy) => ({
            x: buoy.position.x,
            z: buoy.position.z,
            radius: buoy.userData.collisionRadius ?? 0.5,
          }))
          const acceptedPositions = []
          for (const placement of OCEAN_BARREL_PLACEMENTS) {
            const scale = placement.scale * randomBetween(0.9, 1.1)
            const scaledPosition = scalePropPosition(placement.x, placement.z)
            const position = new THREE.Vector3(scaledPosition.x, 0, scaledPosition.z)
            if (position.distanceToSquared(START_POSITION) < (START_CLEARANCE + scale) ** 2) {
              continue
            }

            const object = new THREE.Group()
            object.position.copy(position)
            object.scale.setScalar(scale)
            object.rotation.y = randomBetween(-Math.PI, Math.PI)
            object.add(barrelModel.clone(true))
            object.userData.collisionRadius = getHorizontalCollisionRadius(object)
            if (
              !isClearOfIslandColliders(
                position,
                object.userData.collisionRadius,
                islandColliders,
                OBJECT_CLEARANCE,
              )
              || !isClearOfShips(
                position,
                object.userData.collisionRadius,
                shipColliders,
                OBJECT_CLEARANCE,
              )
              || buoyColliders.some((buoy) => (
                Math.hypot(position.x - buoy.x, position.z - buoy.z)
                  < object.userData.collisionRadius + buoy.radius + OBJECT_CLEARANCE
              ))
              || acceptedPositions.some((accepted) => (
                position.distanceTo(accepted.position)
                  < object.userData.collisionRadius
                    + accepted.radius
                    + OBJECT_CLEARANCE
              ))
            ) continue

            object.traverse((source) => {
              if (!source.isMesh) return
              source.castShadow = true
              source.receiveShadow = true
            })
            scene.add(object)
            sceneObjects.push(object)
            acceptedPositions.push({
              position: position.clone(),
              radius: object.userData.collisionRadius,
            })
            barrelStates.push({
              object,
              position,
              minY: modelBounds.min.y,
              scale,
              heading: object.quaternion.clone(),
              swayPhase: randomBetween(0, Math.PI * 2),
            })
          }

          runtime.barrels.value = sceneObjects
          repositionBarrel = (barrel, x, z) => {
            const state = barrelStates.find((item) => item.object === barrel)
            if (state) state.position.set(x, 0, z)
          }
          runtime.repositionBarrel.value = repositionBarrel

          updateBarrels = (timeSeconds) => {
            const sampleSurface = runtime.sampleWaterSurface.value
            if (!sampleSurface) return

            for (const state of barrelStates) {
              const { object, position } = state
              sampleSurface(
                position.x,
                position.z,
                timeSeconds,
                surfacePosition,
                surfaceNormal,
              )
              const bob = Math.sin(timeSeconds * 1.1 + state.swayPhase) * 0.05 * state.scale
              object.position.set(
                position.x,
                surfacePosition.y + bob
                  - (state.minY + BOTTOM_SUBMERGENCE) * state.scale,
                position.z,
              )
              smoothedNormal.copy(surfaceNormal).lerp(up, 0.45).normalize()
              surfaceTilt.setFromUnitVectors(up, smoothedNormal)
              swayEuler.set(
                Math.sin(timeSeconds * 0.8 + state.swayPhase) * SWAY_ANGLE,
                0,
                Math.cos(timeSeconds * 0.65 + state.swayPhase) * SWAY_ANGLE,
              )
              swayRotation.setFromEuler(swayEuler)
              object.quaternion
                .copy(surfaceTilt)
                .multiply(state.heading)
                .multiply(swayRotation)
            }
          }
          runtime.updateBarrels.value = updateBarrels
        } catch (error) {
          disposeBarrels()
          if (!cancelled && !runtime.disposed.value) emit('error', error)
        }
      },
      { immediate: true },
    )

    return () => null
  },
})
