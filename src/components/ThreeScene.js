import { defineComponent, h, onMounted, onUnmounted, ref } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import { createOcean } from '../water/ocean.ts'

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
  name: 'ThreeScene',
  setup() {
    const canvasRef = ref(null)
    const errorMessage = ref('')
    let renderer
    let animationFrame
    let ocean
    let boat
    let boatModel
    let cleanup = () => {}

    onMounted(() => {
      let disposed = false
      let handleResize = () => {}
      const pressedKeys = new Set()
      const controlKeys = new Set([
        'z', 'w', 's', 'q', 'd',
        'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
      ])
      const handleKeyDown = (event) => {
        const key = event.key.toLowerCase()
        if (controlKeys.has(key)) {
          event.preventDefault()
          pressedKeys.add(key)
        }
      }
      const handleKeyUp = (event) => {
        pressedKeys.delete(event.key.toLowerCase())
      }
      const clearPressedKeys = () => pressedKeys.clear()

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
      const cameraOffset = new THREE.Vector3(0, 6, 12)
      camera.position.copy(cameraOffset)
      camera.lookAt(0, 1, 0)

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
        window.removeEventListener('keydown', handleKeyDown)
        window.removeEventListener('keyup', handleKeyUp)
        window.removeEventListener('blur', clearPressedKeys)
        pressedKeys.clear()
        if (boat) {
          scene.remove(boat)
          boat = undefined
        }
        if (boatModel) {
          disposeModel(boatModel)
          boatModel = undefined
        }
        if (ocean) {
          ocean.dispose()
          ocean = undefined
        }
        renderer.dispose()
      }

      const initialize = async () => {
        await renderer.init()
        if (disposed) return

        ocean = createOcean(scene, camera, renderer)
        boat = new THREE.Group()
        boat.position.set(0, 20, -10)
        scene.add(boat)

        const manager = new THREE.LoadingManager()
        manager.setURLModifier((url) => url.replace('/Textures/', '/textures/'))
        const loader = new GLTFLoader(manager)
        const gltf = await loader.loadAsync(publicAsset('models/boat-sail-a.glb'))
        if (disposed) {
          disposeModel(gltf.scene)
          return
        }

        boatModel = gltf.scene
        boatModel.rotation.y = Math.PI
        boat.add(boatModel)
        camera.position.copy(boat.position).add(cameraOffset)
        camera.lookAt(boat.position.x, boat.position.y + 1, boat.position.z)

        handleResize = () => {
          camera.aspect = window.innerWidth / window.innerHeight
          camera.updateProjectionMatrix()
          renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
          renderer.setSize(window.innerWidth, window.innerHeight)
        }
        window.addEventListener('resize', handleResize)
        window.addEventListener('keydown', handleKeyDown)
        window.addEventListener('keyup', handleKeyUp)
        window.addEventListener('blur', clearPressedKeys)

        const clock = new THREE.Clock()
        const desiredCameraPosition = new THREE.Vector3()
        const boatForward = new THREE.Vector3()
        let speed = 0
        let elapsed = 0
        const animate = (time) => {
          const delta = Math.min(clock.getDelta(), 0.05)
          elapsed += delta

          const forward = pressedKeys.has('z')
            || pressedKeys.has('w')
            || pressedKeys.has('arrowup')
          const reverse = pressedKeys.has('s') || pressedKeys.has('arrowdown')
          const left = pressedKeys.has('q') || pressedKeys.has('arrowleft')
          const right = pressedKeys.has('d') || pressedKeys.has('arrowright')
          const throttle = Number(forward) - Number(reverse)
          const steering = Number(right) - Number(left)

          speed += throttle * 4 * delta
          if (throttle === 0) speed *= Math.exp(-0.7 * delta)
          speed = THREE.MathUtils.clamp(speed, -3, 8)

          const turningStrength = Math.min(Math.abs(speed) / 2, 1)
          boat.rotation.y -= steering * 0.9 * turningStrength * Math.sign(speed) * delta
          boatForward.set(0, 0, -1).applyQuaternion(boat.quaternion)
          boat.position.addScaledVector(boatForward, speed * delta)
          boat.position.y = -0.4ssssssssss5 + Math.sin(elapsed * 1.8) * 0.04
          boat.rotation.z = THREE.MathUtils.damp(
            boat.rotation.z,
            -steering * 0.08,
            4,
            delta,
          )

          desiredCameraPosition
            .copy(cameraOffset)
            .applyQuaternion(boat.quaternion)
            .add(boat.position)
          camera.position.lerp(
            desiredCameraPosition,
            1 - Math.exp(-5 * delta),
          )
          camera.lookAt(boat.position.x, boat.position.y + 1, boat.position.z)

          ocean.update(time / 1000)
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

    return () => h('div', { class: 'scene-container' }, [
      h('canvas', {
        ref: canvasRef,
        'aria-label': 'Anime-oceaan. Bestuur de boot met ZQSD of de pijltjestoetsen.',
      }),
      errorMessage.value
        ? h('p', { class: 'scene-error', role: 'alert' }, errorMessage.value)
        : null,
    ])
  },
})
