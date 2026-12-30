import { defineComponent, onUnmounted, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import {
  disposeModel,
  getHorizontalCollisionRadius,
  scalePropPosition,
} from './modelUtils.js'

const FLOAT_OFFSET = 0.45

const ROWBOAT_PLACEMENTS = [
  { file: 'boat-row-small.glb', x: -300, z: -130, heading: 0.45 },
  { file: 'boat-row-large.glb', x: 270, z: 200, heading: -1.2 },
]

export default defineComponent({
  name: 'BoatLoader',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
  },
  emits: ['error'],
  setup(props, { emit }) {
    const { runtime } = props
    let loadedBoat
    let loadedRowboats = []

    watch(
      () => runtime.scene.value,
      async (scene, _, onCleanup) => {
        if (!scene) return

        let cancelled = false
        let updateRowboats
        const sourceModels = []
        const rowboatStates = []
        const disposeBoats = () => {
          if (loadedBoat) {
            scene.remove(loadedBoat)
            if (runtime.boat.value === loadedBoat) runtime.boat.value = null
            loadedBoat = undefined
          }
          for (const rowboat of loadedRowboats) scene.remove(rowboat)
          loadedRowboats = []
          if (runtime.updateRowboats.value === updateRowboats) {
            runtime.updateRowboats.value = null
          }
          for (const model of sourceModels.splice(0)) disposeModel(model)
        }

        onCleanup(() => {
          cancelled = true
          disposeBoats()
        })

        const manager = new THREE.LoadingManager()
        manager.setURLModifier((url) => url.replace('/Textures/', '/textures/'))
        const loader = new GLTFLoader(manager)
        const up = new THREE.Vector3(0, 1, 0)
        const surfacePosition = new THREE.Vector3()
        const surfaceNormal = new THREE.Vector3()
        const boatTilt = new THREE.Quaternion()

        try {
          const results = await Promise.allSettled([
            loader.loadAsync(publicAsset('models/boat-sail-a.glb')),
            ...ROWBOAT_PLACEMENTS.map(({ file }) => loader.loadAsync(
              publicAsset(`models/props/ships/${file}`),
            )),
          ])
          const loaded = results
            .filter((result) => result.status === 'fulfilled')
            .map((result) => result.value.scene)

          if (cancelled || runtime.disposed.value) {
            for (const model of loaded) disposeModel(model)
            return
          }

          sourceModels.push(...loaded)
          const failed = results.find((result) => result.status === 'rejected')
          if (failed) throw failed.reason

          const [boatModel, ...rowboatModels] = sourceModels
          boatModel.rotation.y = Math.PI
          for (const model of sourceModels) {
            model.traverse((object) => {
              if (object.isMesh) {
                object.castShadow = true
                object.receiveShadow = true
              }
            })
          }

          for (const [index, placement] of ROWBOAT_PLACEMENTS.entries()) {
            const position = scalePropPosition(placement.x, placement.z)
            const headingQuaternion = new THREE.Quaternion()
              .setFromAxisAngle(up, placement.heading)
            const rowboat = new THREE.Group()
            rowboat.position.set(position.x, 0, position.z)
            rowboat.quaternion.copy(headingQuaternion)
            rowboat.add(rowboatModels[index])
            scene.add(rowboat)
            loadedRowboats.push(rowboat)
            rowboatStates.push({ rowboat, position, headingQuaternion })
          }

          updateRowboats = (timeSeconds) => {
            const sampleSurface = runtime.sampleWaterSurface.value
            if (!sampleSurface) return

            for (const { rowboat, position, headingQuaternion } of rowboatStates) {
              sampleSurface(
                position.x,
                position.z,
                timeSeconds,
                surfacePosition,
                surfaceNormal,
              )
              rowboat.position.y = surfacePosition.y - FLOAT_OFFSET
              surfaceNormal.lerp(up, 0.35).normalize()
              boatTilt.setFromUnitVectors(up, surfaceNormal)
              rowboat.quaternion.copy(boatTilt).multiply(headingQuaternion)
            }
          }

          loadedBoat = new THREE.Group()
          loadedBoat.position.set(0, 20, -10)
          loadedBoat.add(boatModel)
          loadedBoat.userData.collisionRadius = getHorizontalCollisionRadius(loadedBoat) * 0.85
          scene.add(loadedBoat)
          runtime.updateRowboats.value = updateRowboats
          runtime.boat.value = loadedBoat
        } catch (error) {
          disposeBoats()
          if (!cancelled && !runtime.disposed.value) emit('error', error)
        }
      },
      { immediate: true },
    )

    onUnmounted(() => {
      if (runtime.boat.value) runtime.boat.value = null
    })

    return () => null
  },
})
