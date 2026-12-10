import { defineComponent, h, onMounted, onUnmounted, shallowRef } from 'vue'
import * as THREE from 'three/webgpu'
import BoatControls from './BoatControls.js'
import BoatLoader from './BoatLoader.js'
import BottleLoader from './BottleLoader.js'
import CameraControls from './CameraControls.js'
import { createOcean } from '../water/ocean.ts'

export default defineComponent({
  name: 'ThreeScene',
  setup() {
    const canvasRef = shallowRef(null)
    const errorMessage = shallowRef('')
    const runtime = {
      canvas: canvasRef,
      scene: shallowRef(null),
      camera: shallowRef(null),
      boat: shallowRef(null),
      bottle: shallowRef(null),
      sampleWaterSurface: shallowRef(null),
      disposed: shallowRef(false),
      updateBoat: shallowRef(null),
      updateBottle: shallowRef(null),
      updateCamera: shallowRef(null),
    }
    let renderer
    let animationFrame
    let ocean
    let cleanup = () => {}

    onMounted(() => {
      let disposed = false
      let handleResize = () => {}

      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0x9bd8f3)
      scene.fog = new THREE.Fog(0x9bd8f3, 20, 150)

      scene.add(new THREE.HemisphereLight(0xbdeeff, 0x0b2540, 1.5))
      const sun = new THREE.DirectionalLight(0xffffff, 3)
      sun.position.set(-5, 10, 7)
      scene.add(sun)

      const camera = new THREE.PerspectiveCamera(
        55,
        window.innerWidth / window.innerHeight,
        0.1,
        1200,
      )
      camera.position.set(0, 6, 12)
      camera.lookAt(0, 1, 0)

      renderer = new THREE.WebGPURenderer({
        canvas: canvasRef.value,
        antialias: true,
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(window.innerWidth, window.innerHeight)

      cleanup = () => {
        if (disposed) return
        disposed = true
        runtime.disposed.value = true
        cancelAnimationFrame(animationFrame)
        window.removeEventListener('resize', handleResize)
        if (ocean) {
          ocean.dispose()
          ocean = undefined
        }
        runtime.sampleWaterSurface.value = null
        renderer.dispose()
      }

      const initialize = async () => {
        await renderer.init()
        if (disposed) return

        ocean = createOcean(scene, camera, renderer)
        runtime.sampleWaterSurface.value = ocean.sampleSurface

        handleResize = () => {
          camera.aspect = window.innerWidth / window.innerHeight
          camera.updateProjectionMatrix()
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
          renderer.setSize(window.innerWidth, window.innerHeight)
        }
        window.addEventListener('resize', handleResize)
        runtime.scene.value = scene
        runtime.camera.value = camera

        const clock = new THREE.Clock()
        let elapsed = 0
        const animate = (time) => {
          const delta = Math.min(clock.getDelta(), 0.05)
          elapsed += delta

          runtime.updateBoat.value?.(delta, elapsed)
          runtime.updateCamera.value?.()
          ocean.update(time / 1000)
          runtime.updateBottle.value?.(time / 1000)
          renderer.render(scene, camera)
          animationFrame = requestAnimationFrame(animate)
        }
        animationFrame = requestAnimationFrame(animate)
      }

      void initialize().catch((error) => {
        if (disposed) return
        console.error('Unable to initialize the ocean scene.', error)
        cleanup()
        errorMessage.value = 'De scène kon niet worden geladen. Controleer de browserconsole.'
      })
    })

    onUnmounted(() => cleanup())

    const handleModelLoadError = (modelName, error) => {
      console.error(`Unable to load the ${modelName} model.`, error)
      cleanup()
      errorMessage.value = 'De scène kon niet worden geladen. Controleer de browserconsole.'
    }

    return () => h('div', { class: 'scene-container' }, [
      h('canvas', {
        ref: canvasRef,
        'aria-label': 'Anime-oceaan. Bestuur de boot met ZQSD of pijltjestoetsen en de camera met de muis.',
      }),
      h(BoatLoader, {
        runtime,
        onError: (error) => handleModelLoadError('boat', error),
      }),
      h(BottleLoader, {
        runtime,
        onError: (error) => handleModelLoadError('bottle', error),
      }),
      h(BoatControls, { runtime }),
      h(CameraControls, { runtime }),
      errorMessage.value
        ? h('p', { class: 'scene-error', role: 'alert' }, errorMessage.value)
        : null,
    ])
  },
})
