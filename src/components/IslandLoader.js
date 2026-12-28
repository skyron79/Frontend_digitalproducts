import { defineComponent, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import { WAVE_SETTINGS } from '../water/waveMotion.ts'
import { disposeModel } from './modelUtils.js'

const STATIC_CLEARANCE = 0.22
const MAX_WAVE_HEIGHT = WAVE_SETTINGS.first.height + WAVE_SETTINGS.second.height

const ISLAND_VARIANTS = [
  {
    name: 'sandbar',
    scale: [1.35, 1.7],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [-1.4, 0], scale: 0.9 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [2.2, 0.8], scale: 0.76 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [0, 2.7], scale: 0.72 },
      { file: 'rocks/rocks-sand-a.glb', position: [-2.6, -1.3], scale: 0.36 },
      { file: 'rocks/rocks-b.glb', position: [2.8, -1.5], scale: 0.32 },
      { file: 'vegetation/palm-straight.glb', position: [-1.45, 0], scale: 0.74 },
      { file: 'vegetation/palm-bend.glb', position: [1.8, 0.7], scale: 0.68 },
    ],
  },
  {
    name: 'rocky',
    scale: [1.65, 2.05],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [-0.65, 0], scale: 0.9 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [1.6, 0.45], scale: 0.92 },
      { file: 'rocks/rocks-sand-a.glb', position: [-3.1, -0.9], scale: 0.48 },
      { file: 'rocks/rocks-b.glb', position: [3.05, 0.7], scale: 0.42 },
      { file: 'vegetation/palm-bend.glb', position: [1.05, 0.1], scale: 0.72 },
    ],
  },
  {
    name: 'lush',
    scale: [2.05, 2.55],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [0, 0], scale: 0.96 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [-2.15, 0.1], scale: 1.02 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [1.9, 0.9], scale: 0.98 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [0.1, 2.45], scale: 0.68 },
      { file: 'rocks/rocks-sand-b.glb', position: [-3.65, 1.3], scale: 0.36 },
      { file: 'rocks/rocks-c.glb', position: [3.65, -1.15], scale: 0.38 },
      { file: 'vegetation/palm-detailed-bend.glb', position: [-1.85, 0.1], scale: 0.7 },
      { file: 'vegetation/palm-detailed-straight.glb', position: [1.7, 0.65], scale: 0.7 },
      { file: 'vegetation/palm-bend.glb', position: [0.1, 2.35], scale: 0.66 },
    ],
  },
  {
    name: 'mixed',
    scale: [1.8, 2.25],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [-1.9, 0], scale: 0.84 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [1.7, 0.3], scale: 0.98 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [0.25, 2.25], scale: 0.68 },
      { file: 'rocks/rocks-b.glb', position: [-3.35, -1], scale: 0.37 },
      { file: 'rocks/rocks-sand-c.glb', position: [3.15, 1.4], scale: 0.39 },
      { file: 'vegetation/palm-straight.glb', position: [-1.75, 0.1], scale: 0.68 },
      { file: 'vegetation/palm-detailed-bend.glb', position: [1.65, 0.35], scale: 0.68 },
    ],
  },
  {
    name: 'outcrop',
    scale: [1.45, 1.85],
    pieces: [
      { file: 'vegetation/patch-grass-foliage.glb', position: [-0.8, 0.2], scale: 0.9 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [1.35, -0.15], scale: 0.74 },
      { file: 'rocks/rocks-a.glb', position: [-2.85, -0.8], scale: 0.45 },
      { file: 'rocks/rocks-sand-c.glb', position: [2.85, 0.95], scale: 0.43 },
      { file: 'rocks/rocks-b.glb', position: [0.1, 2.75], scale: 0.36 },
      { file: 'vegetation/palm-bend.glb', position: [0.7, 0], scale: 0.66 },
    ],
  },
]

const LUSH_VARIANT = ISLAND_VARIANTS.find(({ name }) => name === 'lush')
const LARGE_ISLAND = {
  ...LUSH_VARIANT,
  name: 'large-lush',
  scale: [3.05, 3.35],
  pieces: [
    ...LUSH_VARIANT.pieces,
    { file: 'vegetation/patch-grass-foliage.glb', position: [-3.15, -1.6], scale: 0.72 },
    { file: 'vegetation/patch-sand-foliage.glb', position: [3.1, -1.3], scale: 0.62 },
    { file: 'rocks/rocks-sand-a.glb', position: [0, -3.35], scale: 0.32 },
    { file: 'vegetation/palm-straight.glb', position: [0.1, -2.2], scale: 0.62 },
  ],
}

const ISLAND_PLACEMENTS = [
  { x: 142, z: -23 },
  { x: 122, z: 30 },
  { x: 66, z: 87 },
  { x: 33, z: 126 },
  { x: -94, z: 104 },
  { x: -57, z: 56 },
  { x: -166, z: 3 },
  { x: -112, z: -92 },
  { x: -48, z: -121 },
  { x: 19, z: -92 },
  { x: 65, z: -155 },
]

const LARGE_ISLAND_PLACEMENT = { x: 100, z: -68 }

const MODEL_FILES = [
  ...new Set(
    [...ISLAND_VARIANTS, LARGE_ISLAND]
      .flatMap((island) => island.pieces.map((piece) => piece.file)),
  ),
]

function randomBetween(min, max) {
  return min + Math.random() * (max - min)
}

function convexHull(points) {
  const sorted = [...points]
    .sort((first, second) => first.x - second.x || first.z - second.z)
    .filter((point, index, all) => (
      index === 0
      || Math.abs(point.x - all[index - 1].x) > 1e-5
      || Math.abs(point.z - all[index - 1].z) > 1e-5
    ))
  if (sorted.length < 3) return sorted

  const cross = (origin, first, second) => (
    (first.x - origin.x) * (second.z - origin.z)
      - (first.z - origin.z) * (second.x - origin.x)
  )
  const lower = []
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), point) <= 0) {
      lower.pop()
    }
    lower.push(point)
  }

  const upper = []
  for (const point of [...sorted].reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), point) <= 0) {
      upper.pop()
    }
    upper.push(point)
  }

  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

function getHorizontalConvexHull(model) {
  const points = []
  const point = new THREE.Vector3()
  model.updateMatrixWorld(true)
  model.traverse((source) => {
    if (!source.isMesh) return
    const positions = source.geometry.getAttribute('position')
    for (let index = 0; index < positions.count; index += 1) {
      point.fromBufferAttribute(positions, index).applyMatrix4(source.matrixWorld)
      points.push({ x: point.x, z: point.z })
    }
  })
  return convexHull(points)
}

function getIslandVariants() {
  const remaining = [...ISLAND_VARIANTS]
  const selected = []

  while (selected.length < ISLAND_PLACEMENTS.length) {
    if (remaining.length === 0) remaining.push(...ISLAND_VARIANTS)
    const lastName = selected.at(-1)?.name
    let candidates = remaining
      .map((island, index) => ({ island, index }))
      .filter(({ island }) => island.name !== lastName)
    if (candidates.length === 0) {
      candidates = remaining.map((island, index) => ({ island, index }))
    }
    const choice = candidates[Math.floor(Math.random() * candidates.length)]
    selected.push(remaining.splice(choice.index, 1)[0])
  }

  return selected
}

function addInstances(model, instances, scene, sceneObjects, up) {
  model.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(model)
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const instanceTransform = new THREE.Matrix4()

  model.traverse((source) => {
    if (!source.isMesh) return

    const batch = new THREE.InstancedMesh(
      source.geometry,
      source.material,
      instances.length,
    )
    batch.castShadow = true
    batch.receiveShadow = true

    for (const [index, instance] of instances.entries()) {
      const [x, z] = instance.position
      const y = MAX_WAVE_HEIGHT + STATIC_CLEARANCE
        - bounds.min.y * instance.scale
      position.set(x, y, z)
      scale.setScalar(instance.scale)
      rotation.setFromAxisAngle(up, instance.rotation)
      instanceTransform
        .compose(position, rotation, scale)
        .multiply(source.matrixWorld)
      batch.setMatrixAt(index, instanceTransform)
    }

    batch.instanceMatrix.needsUpdate = true
    batch.computeBoundingBox()
    batch.computeBoundingSphere()
    scene.add(batch)
    sceneObjects.push(batch)
  })
}

function transformHull(hull, position, scale, rotation) {
  const cosine = Math.cos(rotation)
  const sine = Math.sin(rotation)
  return hull.map((point) => ({
    x: position[0] + (point.x * cosine + point.z * sine) * scale,
    z: position[1] + (-point.x * sine + point.z * cosine) * scale,
  }))
}

function addCollider(vertices, colliders, debugObjects, debugVisible) {
  if (vertices.length < 3) return
  const bounds = vertices.reduce((result, point) => ({
    minX: Math.min(result.minX, point.x),
    maxX: Math.max(result.maxX, point.x),
    minZ: Math.min(result.minZ, point.z),
    maxZ: Math.max(result.maxZ, point.z),
  }), {
    minX: Infinity,
    maxX: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
  })
  colliders.push({ type: 'polygon', vertices, ...bounds })

  const points = vertices.map(({ x, z }) => (
    new THREE.Vector3(x, MAX_WAVE_HEIGHT + STATIC_CLEARANCE + 0.55, z)
  ))
  points.push(points[0].clone())
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0xff493d, depthTest: false }),
  )
  line.renderOrder = 10
  line.frustumCulled = false
  line.visible = debugVisible
  debugObjects.push(line)
}

export default defineComponent({
  name: 'IslandLoader',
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
    let debugObjects = []

    watch(
      () => runtime.showIslandColliders.value,
      (visible) => {
        for (const object of debugObjects) object.visible = visible
      },
    )

    watch(
      () => runtime.scene.value,
      async (scene, _, onCleanup) => {
        if (!scene) return

        let cancelled = false
        const sceneObjects = []
        debugObjects = []
        const sourceModels = []
        const islandColliders = []
        const disposeIslands = () => {
          if (runtime.islandColliders.value === islandColliders) {
            runtime.islandColliders.value = []
          }
          for (const object of sceneObjects.splice(0)) scene.remove(object)
          for (const object of debugObjects.splice(0)) {
            scene.remove(object)
            object.geometry.dispose()
            object.material.dispose()
          }
          for (const model of sourceModels.splice(0)) disposeModel(model)
        }

        onCleanup(() => {
          cancelled = true
          disposeIslands()
        })

        const manager = new THREE.LoadingManager()
        manager.setURLModifier((url) => url.replace('/Textures/', '/textures/'))
        const loader = new GLTFLoader(manager)

        try {
          const results = await Promise.allSettled(
            MODEL_FILES.map(async (file) => ({
              file,
              model: (await loader.loadAsync(
                publicAsset(`models/props/${file}`),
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
          const hulls = new Map(
            loaded.map(({ file, model }) => [file, getHorizontalConvexHull(model)]),
          )
          const instancesByFile = new Map(
            [...models.keys()].map((file) => [file, []]),
          )

          const placedIslands = getIslandVariants().map((island, index) => ({
            island,
            center: ISLAND_PLACEMENTS[index],
          }))
          placedIslands.push({
            island: LARGE_ISLAND,
            center: LARGE_ISLAND_PLACEMENT,
          })

          for (const { island, center } of placedIslands) {
            const islandScale = randomBetween(island.scale[0], island.scale[1])
            const islandRotation = randomBetween(-Math.PI, Math.PI)
            const cosine = Math.cos(islandRotation)
            const sine = Math.sin(islandRotation)
            const basePoints = []
            const rockHulls = []

            for (const piece of island.pieces) {
              const [localX, localZ] = piece.position
              const localScale = islandScale * piece.scale * randomBetween(0.9, 1.1)
              const position = [
                center.x + (localX * cosine + localZ * sine) * islandScale,
                center.z + (-localX * sine + localZ * cosine) * islandScale,
              ]
              const rotation = islandRotation
                + randomBetween(-0.2, 0.2)
              const hull = hulls.get(piece.file)
              if (piece.file.startsWith('vegetation/patch-')) {
                basePoints.push(...transformHull(hull, position, localScale, rotation))
              } else if (piece.file.startsWith('rocks/')) {
                rockHulls.push(transformHull(hull, position, localScale, rotation))
              }
              instancesByFile.get(piece.file).push({
                position,
                scale: localScale,
                rotation,
              })
            }

            addCollider(
              convexHull(basePoints),
              islandColliders,
              debugObjects,
              runtime.showIslandColliders.value,
            )
            for (const hull of rockHulls) {
              addCollider(
                hull,
                islandColliders,
                debugObjects,
                runtime.showIslandColliders.value,
              )
            }
          }

          for (const [file, instances] of instancesByFile) {
            addInstances(models.get(file), instances, scene, sceneObjects, up)
          }
          for (const object of debugObjects) scene.add(object)
          runtime.islandColliders.value = islandColliders
        } catch (error) {
          disposeIslands()
          if (!cancelled && !runtime.disposed.value) emit('error', error)
        }
      },
      { immediate: true },
    )

    return () => null
  },
})
