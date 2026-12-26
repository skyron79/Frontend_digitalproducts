import { defineComponent, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import { WAVE_SETTINGS } from '../water/waveMotion.ts'
import { disposeModel, getHorizontalCollisionBounds } from './modelUtils.js'

const STATIC_CLEARANCE = 0.22
const MAX_WAVE_HEIGHT = WAVE_SETTINGS.first.height + WAVE_SETTINGS.second.height

const ISLAND_VARIANTS = [
  {
    name: 'sandbar',
    scale: [2.6, 3.2],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [-3.5, 0], scale: 0.82 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [3.5, 0], scale: 0.72 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [0, 5], scale: 0.82 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [0, -5], scale: 0.72 },
      { file: 'rocks/rocks-sand-a.glb', position: [-3.5, 2], scale: 0.3 },
      { file: 'rocks/rocks-b.glb', position: [0, 0], scale: 0.27 },
      { file: 'rocks/rocks-c.glb', position: [3.5, -2], scale: 0.24 },
      { file: 'vegetation/palm-straight.glb', position: [-3.5, 0], scale: 0.78 },
      { file: 'vegetation/palm-detailed-straight.glb', position: [3.5, 0], scale: 0.72 },
      { file: 'vegetation/palm-detailed-bend.glb', position: [0, 5], scale: 0.75 },
      { file: 'vegetation/palm-bend.glb', position: [0, -5], scale: 0.7 },
    ],
  },
  {
    name: 'rocky',
    scale: [2.4, 3],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [0, 0], scale: 0.95 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [5, 5], scale: 0.72 },
      { file: 'rocks/rocks-a.glb', position: [-4, -1], scale: 0.5 },
      { file: 'rocks/rocks-b.glb', position: [4, -1], scale: 0.5 },
      { file: 'rocks/rocks-sand-c.glb', position: [1, 4], scale: 0.46 },
      { file: 'vegetation/palm-bend.glb', position: [0, 0], scale: 0.76 },
      { file: 'vegetation/palm-straight.glb', position: [5, 5], scale: 0.72 },
    ],
  },
  {
    name: 'lush',
    scale: [2.5, 3.2],
    pieces: [
      { file: 'vegetation/patch-grass-foliage.glb', position: [-3, 0], scale: 0.95 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [3, 0.5], scale: 0.9 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [0, 6], scale: 0.72 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [0, -5], scale: 0.76 },
      { file: 'rocks/rocks-a.glb', position: [-6, 2], scale: 0.34 },
      { file: 'rocks/rocks-sand-b.glb', position: [6, 2], scale: 0.34 },
      { file: 'vegetation/palm-detailed-bend.glb', position: [-3, 0], scale: 0.78 },
      { file: 'vegetation/palm-detailed-straight.glb', position: [3, 0.5], scale: 0.78 },
      { file: 'vegetation/palm-bend.glb', position: [0, 6], scale: 0.72 },
      { file: 'vegetation/palm-straight.glb', position: [0, -5], scale: 0.72 },
    ],
  },
  {
    name: 'mixed',
    scale: [2.35, 2.95],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [-5, 0], scale: 1.1 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [0, 0.5], scale: 0.75 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [5, 0], scale: 0.8 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [0, 6], scale: 0.62 },
      { file: 'rocks/rocks-b.glb', position: [-5, 3], scale: 0.38 },
      { file: 'rocks/rocks-sand-c.glb', position: [5, 3], scale: 0.38 },
      { file: 'vegetation/palm-straight.glb', position: [-5, 0], scale: 0.74 },
      { file: 'vegetation/palm-detailed-bend.glb', position: [5, 0], scale: 0.74 },
      { file: 'vegetation/palm-bend.glb', position: [0, 6], scale: 0.7 },
    ],
  },
  {
    name: 'outcrop',
    scale: [2.2, 2.8],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [0, 0], scale: 0.82 },
      { file: 'rocks/rocks-a.glb', position: [-4, 0], scale: 0.46 },
      { file: 'rocks/rocks-c.glb', position: [4, -0.5], scale: 0.46 },
      { file: 'vegetation/palm-bend.glb', position: [0, 0], scale: 0.72 },
    ],
  },
]

const ISLAND_SPAWN_ZONES = [
  { x: [-70, -60], z: [-65, -55] },
  { x: [-5, 5], z: [-130, -120] },
  { x: [60, 70], z: [-65, -55] },
  { x: [-130, -120], z: [30, 40] },
  { x: [120, 130], z: [30, 40] },
]

const ISLAND_COUNT = ISLAND_SPAWN_ZONES.length

const MODEL_FILES = [
  ...new Set(ISLAND_VARIANTS.flatMap((island) => island.pieces.map((piece) => piece.file))),
]

function randomBetween(min, max) {
  return min + Math.random() * (max - min)
}

function getIslandVariants() {
  const remaining = [...ISLAND_VARIANTS]
  const selected = []

  while (selected.length < ISLAND_COUNT) {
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

    watch(
      () => runtime.scene.value,
      async (scene, _, onCleanup) => {
        if (!scene) return

        let cancelled = false
        const sceneObjects = []
        const sourceModels = []
        const islandColliders = []
        const disposeIslands = () => {
          if (runtime.islandColliders.value === islandColliders) {
            runtime.islandColliders.value = []
          }
          for (const object of sceneObjects.splice(0)) scene.remove(object)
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
          const instancesByFile = new Map(
            MODEL_FILES.map((file) => [file, []]),
          )

          for (const [index, island] of getIslandVariants().entries()) {
            const zone = ISLAND_SPAWN_ZONES[index]
            const center = {
              x: randomBetween(zone.x[0], zone.x[1]),
              z: randomBetween(zone.z[0], zone.z[1]),
            }
            const islandScale = randomBetween(island.scale[0], island.scale[1])
            const islandRotation = randomBetween(-Math.PI, Math.PI)
            const cosine = Math.cos(islandRotation)
            const sine = Math.sin(islandRotation)

            for (const piece of island.pieces) {
              const [localX, localZ] = piece.position
              const localScale = islandScale * piece.scale * randomBetween(0.9, 1.1)
              const position = [
                center.x + (localX * cosine + localZ * sine) * islandScale,
                center.z + (-localX * sine + localZ * cosine) * islandScale,
              ]
              const rotation = islandRotation
                + randomBetween(-0.2, 0.2)
              const model = models.get(piece.file)
              const bounds = getHorizontalCollisionBounds(model)
              const pieceCosine = Math.cos(rotation)
              const pieceSine = Math.sin(rotation)
              islandColliders.push({
                x: position[0]
                  + (bounds.centerX * pieceCosine + bounds.centerZ * pieceSine)
                    * localScale,
                z: position[1]
                  + (-bounds.centerX * pieceSine + bounds.centerZ * pieceCosine)
                    * localScale,
                halfWidthX: bounds.halfWidthX * localScale,
                halfWidthZ: bounds.halfWidthZ * localScale,
                rotation,
              })
              instancesByFile.get(piece.file).push({
                position,
                scale: localScale,
                rotation,
              })
            }
          }

          for (const [file, instances] of instancesByFile) {
            addInstances(models.get(file), instances, scene, sceneObjects, up)
          }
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
