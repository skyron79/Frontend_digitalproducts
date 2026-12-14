import { defineComponent, h, onMounted, onUnmounted, shallowRef } from 'vue'
import * as THREE from 'three/webgpu'
import { SkyMesh } from 'three/addons/objects/SkyMesh.js'
import BoatControls from './BoatControls.js'
import BoatLoader from './BoatLoader.js'
import BottleLoader from './BottleLoader.js'
import CameraControls from './CameraControls.js'
import { createOcean } from '../water/ocean.ts'

const DAY_CYCLE_SECONDS = 300

export default defineComponent({
  name: 'ThreeScene',
  setup() {
    const canvasRef = shallowRef(null)
    const errorMessage = shallowRef('')
    const introVisible = shallowRef(true)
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
      forwardSpeed: shallowRef(0),
      wakeCurvature: shallowRef(0),
    }
    let renderer
    let animationFrame
    let ocean
    let sky
    let moon
    let cleanup = () => {}

    const startScene = () => {
      introVisible.value = false
    }

    const handleStartKeydown = (event) => {
      if (!introVisible.value || event.code !== 'Space') return
      event.preventDefault()
      startScene()
    }

    onMounted(() => {
      let disposed = false
      let handleResize = () => {}

      window.addEventListener('keydown', handleStartKeydown)

      const scene = new THREE.Scene()
      const fog = new THREE.Fog(0x9bd8f3, 20, 150)
      scene.fog = fog

      sky = new SkyMesh()
      sky.scale.setScalar(10000)
      sky.cloudCoverage.value = 0.4
      sky.cloudDensity.value = 0.4
      scene.add(sky)

      const hemisphere = new THREE.HemisphereLight(0xbdeeff, 0x0b2540, 1.3)
      scene.add(hemisphere)

      const sun = new THREE.DirectionalLight(0xffffff, 3)
      sun.castShadow = true
      sun.shadow.mapSize.set(1024, 1024)
      sun.shadow.camera.left = -80
      sun.shadow.camera.right = 80
      sun.shadow.camera.top = 80
      sun.shadow.camera.bottom = -80
      sun.shadow.camera.near = 1
      sun.shadow.camera.far = 300
      sun.shadow.bias = -0.0001
      sun.shadow.normalBias = 0.03
      scene.add(sun, sun.target)

      const moonLight = new THREE.DirectionalLight(0x9bbcff, 0)
      scene.add(moonLight, moonLight.target)
      const moonGeometry = new THREE.SphereGeometry(1.5, 24, 16)
      const moonMaterial = new THREE.MeshBasicNodeMaterial({
        color: 0xd9e6ff,
        toneMapped: false,
      })
      moon = new THREE.Mesh(moonGeometry, moonMaterial)
      scene.add(moon)

      const sunDirection = new THREE.Vector3()
      const moonDirection = new THREE.Vector3()
      const waterLightDirection = new THREE.Vector3()
      const waterLightColor = new THREE.Color()
      const nightFogColor = new THREE.Color(0x071226)
      const dawnFogColor = new THREE.Color(0xc87861)
      const dayFogColor = new THREE.Color(0x9bd8f3)
      const warmSunColor = new THREE.Color(0xffa55c)
      const daylightSunColor = new THREE.Color(0xffffff)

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
      renderer.shadowMap.enabled = true
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 0.8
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
        if (sky) {
          scene.remove(sky)
          sky.geometry.dispose()
          sky.material.dispose()
          sky = undefined
        }
        if (moon) {
          scene.remove(moon)
          moon.geometry.dispose()
          moon.material.dispose()
          moon = undefined
        }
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
        const boatForward = new THREE.Vector3()
        const wakePosition = new THREE.Vector2()
        const wakeTargetDirection = new THREE.Vector2()
        const wakeDirection = new THREE.Vector2(0, -1)
        let wakeDirectionInitialized = false
        let wakeCurvature = 0
        const animate = (time) => {
          const delta = Math.min(clock.getDelta(), 0.05)
          elapsed += delta

          const cycleAngle = (elapsed / DAY_CYCLE_SECONDS) * Math.PI * 2
          sunDirection.set(Math.cos(cycleAngle), Math.sin(cycleAngle), 0.2).normalize()
          sky.sunPosition.value.copy(sunDirection)
          sun.position.copy(sunDirection).multiplyScalar(100)
          moonDirection.copy(sunDirection).negate()
          moonLight.position.copy(moonDirection).multiplyScalar(100)
          moon.position.copy(camera.position).addScaledVector(moonDirection, 300)

          const daylight = THREE.MathUtils.smoothstep(sunDirection.y, -0.12, 0.25)
          const night = 1 - daylight
          const horizon = 1 - THREE.MathUtils.smoothstep(
            Math.abs(sunDirection.y),
            0.05,
            0.55,
          )
          sun.intensity = THREE.MathUtils.lerp(0.08, 3, daylight)
          sun.color.copy(warmSunColor).lerp(daylightSunColor, daylight)
          moonLight.intensity = 0.75 * night
          moon.visible = night > 0.05 && moonDirection.y > 0
          hemisphere.intensity = THREE.MathUtils.lerp(0.42, 1.3, daylight)
          fog.color.copy(nightFogColor).lerp(dayFogColor, daylight)
          fog.color.lerp(dawnFogColor, horizon * 0.45)

          runtime.updateBoat.value?.(delta, elapsed)
          runtime.updateCamera.value?.()
          const boat = runtime.boat.value
          if (boat) {
            boatForward.set(0, 0, -1).applyQuaternion(boat.quaternion).setY(0).normalize()
            wakePosition.set(
              boat.position.x - boatForward.x * 2,
              boat.position.z - boatForward.z * 2,
            )
            wakeTargetDirection.set(boatForward.x, boatForward.z)
            if (!wakeDirectionInitialized) {
              wakeDirection.copy(wakeTargetDirection)
              wakeDirectionInitialized = true
            } else {
              const angleDelta = Math.atan2(
                wakeDirection.x * wakeTargetDirection.y
                  - wakeDirection.y * wakeTargetDirection.x,
                wakeDirection.dot(wakeTargetDirection),
              )
              const easedAngle = angleDelta * (1 - Math.exp(-3.5 * delta))
              const cosine = Math.cos(easedAngle)
              const sine = Math.sin(easedAngle)
              const x = wakeDirection.x * cosine - wakeDirection.y * sine
              const y = wakeDirection.x * sine + wakeDirection.y * cosine
              wakeDirection.set(x, y).normalize()
            }
            wakeCurvature = THREE.MathUtils.damp(
              wakeCurvature,
              runtime.wakeCurvature.value,
              3.5,
              delta,
            )
            ocean.setWake(
              wakePosition,
              wakeDirection,
              runtime.forwardSpeed.value / 5,
              wakeCurvature,
            )
          } else {
            wakeDirectionInitialized = false
            wakeCurvature = 0
            ocean.setWake(wakePosition, wakeDirection, 0, 0)
          }
          waterLightDirection.copy(night > 0.5 ? moonDirection : sunDirection)
          waterLightColor.copy(sun.color).lerp(moonLight.color, night)
          ocean.update(
            time / 1000,
            waterLightDirection,
            waterLightColor,
            THREE.MathUtils.lerp(1, 0.4, night),
          )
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

    onUnmounted(() => {
      window.removeEventListener('keydown', handleStartKeydown)
      cleanup()
    })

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
      h(BoatControls, { runtime, enabled: !introVisible.value }),
      h(CameraControls, { runtime }),
      introVisible.value
        ? h('div', {
          class: 'start-overlay',
          role: 'region',
          'aria-labelledby': 'start-title',
        }, [
          h('div', { class: 'start-card' }, [
            h('h1', { id: 'start-title' }, 'Toss a bottle'),
            h(
              'p',
              { class: 'start-description' },
              'Iedereen heeft wel iets wat die vroeger graag had willen weten. Met deze website willen we die ervaringen en adviezen verzamelen en met elkaar delen. Zo kan je misschien iets leren uit het verhaal van iemand anders.',
            ),
            h(
              'p',
              { class: 'start-description' },
              'Wat zou jij tegen je jongere zelf willen zeggen? Schrijf je advies op, stop die in een fles en gooi ze in de oceaan. Vaar daarna met je bootje rond en ontdek de boodschappen van anderen!',
            ),
            h(
              'p',
              { class: 'start-instructions' },
              'Druk op spatie om te beginnen. Daarna bestuur je de boot met ZQSD of de pijltjestoetsen.',
            ), 
          ]),
        ])
        : null,
      errorMessage.value
        ? h('p', { class: 'scene-error', role: 'alert' }, errorMessage.value)
        : null,
    ])
  },
})
