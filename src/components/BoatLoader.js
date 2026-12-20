import { defineComponent, onUnmounted, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import { disposeModel, getHorizontalCollisionRadius } from './modelUtils.js'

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

    watch(
      () => runtime.scene.value,
      async (scene, _, onCleanup) => {
        if (!scene) return

        let cancelled = false
        let boatModel
        onCleanup(() => {
          cancelled = true
          if (loadedBoat) {
            scene.remove(loadedBoat)
            if (runtime.boat.value === loadedBoat) runtime.boat.value = null
            loadedBoat = undefined
          }
          if (boatModel) disposeModel(boatModel)
        })

        const manager = new THREE.LoadingManager()
        manager.setURLModifier((url) => url.replace('/Textures/', '/textures/'))
        const loader = new GLTFLoader(manager)

        try {
          const gltf = await loader.loadAsync(publicAsset('models/boat-sail-a.glb'))
          if (cancelled || runtime.disposed.value) {
            disposeModel(gltf.scene)
            return
          }

          boatModel = gltf.scene
          boatModel.rotation.y = Math.PI
          boatModel.traverse((object) => {
            if (object.isMesh) {
              object.castShadow = true
              object.receiveShadow = true
            }
          })
          loadedBoat = new THREE.Group()
          loadedBoat.position.set(0, 20, -10)
          loadedBoat.add(boatModel)
          loadedBoat.userData.collisionRadius = getHorizontalCollisionRadius(loadedBoat) * 0.85
          scene.add(loadedBoat)
          runtime.boat.value = loadedBoat
        } catch (error) {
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
