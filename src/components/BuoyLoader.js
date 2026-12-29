import { defineComponent, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import { disposeModel, getHorizontalCollisionRadius } from './modelUtils.js'

const BUOY_PLACEMENTS = [
  { file: 'buoy.glb', x: 0, z: -160, scale: 1.1 },
  { file: 'buoy-flag.glb', x: 60, z: -100, scale: 1.2 },
  { file: 'buoy.glb', x: 100, z: -145, scale: 1.15 },
  { file: 'buoy-flag.glb', x: -145, z: -145, scale: 0.95 },
  { file: 'buoy.glb', x: -80, z: -195, scale: 1.25 },
  { file: 'buoy-flag.glb', x: -220, z: -30, scale: 1.1 },
  { file: 'buoy.glb', x: 0, z: 180, scale: 1.1 },
  { file: 'buoy-flag.glb', x: -145, z: 160, scale: 1.2 },
  { file: 'buoy.glb', x: 140, z: 180, scale: 1.2 },
  { file: 'buoy-flag.glb', x: 205, z: 0, scale: 1 },
  { file: 'buoy.glb', x: 220, z: -100, scale: 1.25 },
  { file: 'buoy-flag.glb', x: 100, z: 145, scale: 1.15 },
  { file: 'buoy.glb', x: -200, z: 200, scale: 1.15 },
  { file: 'buoy-flag.glb', x: 65, z: 200, scale: 1.05 },
  { file: 'buoy.glb', x: -205, z: -100, scale: 1.1 },
  { file: 'buoy-flag.glb', x: 205, z: -210, scale: 1.1 },
]

const BUOY_FILES = [...new Set(BUOY_PLACEMENTS.map(({ file }) => file))]
const START_POSITION = { x: 0, z: -10 }
const START_CLEARANCE = 48
const BUOY_CLEARANCE = 18
const BOTTOM_SUBMERGENCE = 0.2
const SWAY_ANGLE = THREE.MathUtils.degToRad(2.5)
const up = new THREE.Vector3(0, 1, 0)

function randomBetween(min, max) {
  return min + Math.random() * (max - min)
}

function pointSegmentDistanceSquared(point, start, end) {
  const edgeX = end.x - start.x
  const edgeZ = end.z - start.z
  const edgeLengthSquared = edgeX * edgeX + edgeZ * edgeZ
  const projection = edgeLengthSquared === 0
    ? 0
    : THREE.MathUtils.clamp(
      ((point.x - start.x) * edgeX + (point.z - start.z) * edgeZ)
        / edgeLengthSquared,
      0,
      1,
    )
  const distanceX = point.x - (start.x + edgeX * projection)
  const distanceZ = point.z - (start.z + edgeZ * projection)
  return distanceX * distanceX + distanceZ * distanceZ
}

function isPointInsidePolygon(point, vertices) {
  let inside = false
  for (let index = 0, previous = vertices.length - 1; index < vertices.length; previous = index, index += 1) {
    const currentVertex = vertices[index]
    const previousVertex = vertices[previous]
    const crosses = (currentVertex.z > point.z) !== (previousVertex.z > point.z)
      && point.x < (previousVertex.x - currentVertex.x)
        * (point.z - currentVertex.z)
        / (previousVertex.z - currentVertex.z)
        + currentVertex.x
    if (crosses) inside = !inside
  }
  return inside
}

function isClearOfIslandColliders(position, radius, colliders) {
  const requiredDistance = radius + BUOY_CLEARANCE
  const requiredDistanceSquared = requiredDistance * requiredDistance
  for (const collider of colliders) {
    if (collider.type !== 'polygon') continue
    const nearestX = THREE.MathUtils.clamp(position.x, collider.minX, collider.maxX)
    const nearestZ = THREE.MathUtils.clamp(position.z, collider.minZ, collider.maxZ)
    const boundsDistanceX = position.x - nearestX
    const boundsDistanceZ = position.z - nearestZ
    if (boundsDistanceX ** 2 + boundsDistanceZ ** 2 >= requiredDistanceSquared) continue
    if (isPointInsidePolygon(position, collider.vertices)) return false

    let distanceSquared = Infinity
    for (let index = 0; index < collider.vertices.length; index += 1) {
      const start = collider.vertices[index]
      const end = collider.vertices[(index + 1) % collider.vertices.length]
      distanceSquared = Math.min(
        distanceSquared,
        pointSegmentDistanceSquared(position, start, end),
      )
    }
    if (distanceSquared < requiredDistanceSquared) return false
  }
  return true
}

function isClearOfShips(position, radius, colliders) {
  const requiredDistance = radius + BUOY_CLEARANCE
  for (const collider of colliders) {
    const dx = position.x - collider.x
    const dz = position.z - collider.z
    const cosine = Math.cos(collider.rotation)
    const sine = Math.sin(collider.rotation)
    const localX = cosine * dx - sine * dz
    const localZ = sine * dx + cosine * dz
    const nearestX = THREE.MathUtils.clamp(
      localX,
      -collider.halfWidthX,
      collider.halfWidthX,
    )
    const nearestZ = THREE.MathUtils.clamp(
      localZ,
      -collider.halfWidthZ,
      collider.halfWidthZ,
    )
    const distanceX = localX - nearestX
    const distanceZ = localZ - nearestZ
    if (distanceX ** 2 + distanceZ ** 2 < requiredDistance ** 2) return false
  }
  return true
}

export default defineComponent({
  name: 'BuoyLoader',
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
      ],
      async ([scene, islandColliders, shipColliders], _, onCleanup) => {
        if (!scene || islandColliders.length === 0 || shipColliders.length === 0) return

        let cancelled = false
        let updateBuoys
        let repositionBuoy
        const sceneObjects = []
        const sourceModels = []
        const buoyStates = []
        const disposeBuoys = () => {
          if (runtime.buoys.value === sceneObjects) runtime.buoys.value = []
          if (runtime.updateBuoys.value === updateBuoys) runtime.updateBuoys.value = null
          if (runtime.repositionBuoy.value === repositionBuoy) {
            runtime.repositionBuoy.value = null
          }
          for (const object of sceneObjects.splice(0)) scene.remove(object)
          for (const model of sourceModels.splice(0)) disposeModel(model)
        }

        onCleanup(() => {
          cancelled = true
          disposeBuoys()
        })

        const manager = new THREE.LoadingManager()
        manager.setURLModifier((url) => url.replace('/Textures/', '/textures/'))
        const loader = new GLTFLoader(manager)

        try {
          const results = await Promise.allSettled(
            BUOY_FILES.map(async (file) => ({
              file,
              model: (await loader.loadAsync(
                publicAsset(`models/props/buoys/${file}`),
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

          const models = new Map(loaded.map(({ file, model }) => [file, model]))
          const modelBounds = new Map(
            loaded.map(({ file, model }) => [
              file,
              new THREE.Box3().setFromObject(model),
            ]),
          )
          const acceptedPositions = []
          for (const placement of BUOY_PLACEMENTS) {
            const scale = placement.scale * randomBetween(0.9, 1.1)
            const position = new THREE.Vector3(placement.x, 0, placement.z)
            if (position.distanceToSquared(new THREE.Vector3(
              START_POSITION.x,
              0,
              START_POSITION.z,
            )) < (START_CLEARANCE + scale) ** 2) continue

            const object = new THREE.Group()
            object.position.copy(position)
            object.scale.setScalar(scale)
            object.rotation.y = randomBetween(-Math.PI, Math.PI)
            object.add(models.get(placement.file).clone(true))
            object.userData.collisionRadius = getHorizontalCollisionRadius(object)
            if (
              !isClearOfIslandColliders(position, object.userData.collisionRadius, islandColliders)
              || !isClearOfShips(position, object.userData.collisionRadius, shipColliders)
              || acceptedPositions.some((accepted) => (
                position.distanceTo(accepted.position)
                  < object.userData.collisionRadius
                    + accepted.radius
                    + BUOY_CLEARANCE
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
            buoyStates.push({
              object,
              position,
              heading: object.quaternion.clone(),
              swayPhase: randomBetween(0, Math.PI * 2),
              scale,
              minY: modelBounds.get(placement.file).min.y,
            })
          }

          runtime.buoys.value = sceneObjects
          repositionBuoy = (buoy, x, z) => {
            const state = buoyStates.find((item) => item.object === buoy)
            if (!state) return

            state.position.set(x, 0, z)
          }
          runtime.repositionBuoy.value = repositionBuoy

          updateBuoys = (timeSeconds) => {
            const sampleSurface = runtime.sampleWaterSurface.value
            if (!sampleSurface) return

            for (const state of buoyStates) {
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
          runtime.updateBuoys.value = updateBuoys
        } catch (error) {
          disposeBuoys()
          if (!cancelled && !runtime.disposed.value) emit('error', error)
        }
      },
      { immediate: true },
    )

    return () => null
  },
})
