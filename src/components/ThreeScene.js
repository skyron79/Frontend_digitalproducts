import { defineComponent, h, onMounted, onUnmounted, ref } from 'vue'
import * as THREE from 'three/webgpu'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { createOcean } from '../water/ocean.ts'

export default defineComponent({
  name: 'ThreeScene',
  setup() {
    const canvasRef = ref(null)
    const errorMessage = ref('')
    let renderer
    let animationFrame
    let ocean
    let controls
    let testSphere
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
      camera.position.set(0, 8, 20)
      camera.lookAt(0, 0, -120)

      renderer = new THREE.WebGPURenderer({
        canvas: canvasRef.value,
        antialias: true,
      })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      renderer.setSize(window.innerWidth, window.innerHeight)

      cleanup = () => {
        disposed = true
        cancelAnimationFrame(animationFrame)
        window.removeEventListener('resize', handleResize)
        if (testSphere) {
          scene.remove(testSphere)
          testSphere.geometry.dispose()
          testSphere.material.dispose()
          testSphere = undefined
        }
        if (ocean) {
          ocean.dispose()
          ocean = undefined
        }
        if (controls) {
          controls.dispose()
          controls = undefined
        }
        renderer.dispose()
      }

      const initialize = async () => {
        await renderer.init()
        if (disposed) return

        ocean = createOcean(scene, camera, renderer)
        const sphereGeometry = new THREE.SphereGeometry(3, 48, 32)
        const sphereMaterial = new THREE.MeshStandardMaterial({
          color: 0xff7654,
          roughness: 0.38,
        })
        testSphere = new THREE.Mesh(sphereGeometry, sphereMaterial)
        testSphere.position.set(0, 0, -10)
        scene.add(testSphere)

        controls = new OrbitControls(camera, canvasRef.value)
        controls.target.set(0, 0, -120)
        controls.enableDamping = true
        controls.dampingFactor = 0.06
        controls.enablePan = false
        controls.minDistance = 12
        controls.maxDistance = 180
        controls.minPolarAngle = Math.PI / 4
        controls.maxPolarAngle = Math.PI / 2 - 0.02
        controls.update()

        handleResize = () => {
          camera.aspect = window.innerWidth / window.innerHeight
          camera.updateProjectionMatrix()
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
          renderer.setSize(window.innerWidth, window.innerHeight)
        }
        window.addEventListener('resize', handleResize)

        const animate = (time) => {
          ocean.update(time / 1000)
          controls.update()
          renderer.render(scene, camera)
          animationFrame = requestAnimationFrame(animate)
        }
        animationFrame = requestAnimationFrame(animate)
      }

      void initialize().catch((error) => {
        console.error('Unable to initialize the ocean scene.', error)
        cleanup()
        errorMessage.value = 'De oceaan kon niet worden geladen. Controleer de browserconsole.'
      })
    })

    onUnmounted(() => cleanup())

    return () => h('div', { class: 'scene-container' }, [
      h('canvas', {
        ref: canvasRef,
        'aria-label': 'Anime-oceaan. Sleep om te draaien en scroll om te zoomen.',
      }),
      errorMessage.value
        ? h('p', { class: 'scene-error', role: 'alert' }, errorMessage.value)
        : null,
    ])
  },
})
