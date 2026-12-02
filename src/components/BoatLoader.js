import { defineComponent, onUnmounted, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'

function disposeModel(model) {
  model.traverse((object) => {
    if (!object.isMesh) return
    object.geometry.dispose()
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material]
    for (const material of materials) {
      for (const value of Object.values(material)) {
        if (value?.isTexture) value.dispose()
      }
      material.dispose()
    }
  })
}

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
          loadedBoat = new THREE.Group()
          loadedBoat.position.set(0, 0, -10)
          loadedBoat.add(boatModel)
          scene.add(loadedBoat)
          const boatBounds = new THREE.Box3().setFromObject(boatModel)
          runtime.boatWaterlineOffset.value = -boatBounds.min.y - 0.08
          loadedBoat.position.y = runtime.boatWaterlineOffset.value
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
