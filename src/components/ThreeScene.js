import { defineComponent, h, onMounted, onUnmounted, shallowRef } from 'vue'
import * as THREE from 'three/webgpu'
import BoatControls from './BoatControls.js'
import BoatLoader from './BoatLoader.js'
import BottleLoader from './BottleLoader.js'
import BuoyLoader from './BuoyLoader.js'
import BarrelLoader from './BarrelLoader.js'
import CameraControls from './CameraControls.js'
import { createDayCycle } from './DayCycle.js'
import { createMessageBottleController } from './messageBottleController.js'
import IslandLoader from './IslandLoader.js'
import { createSkybox } from './Skybox.js'
import ShipLoader from './ShipLoader.js'
import { renderSceneOverlays } from './SceneOverlays.js'
import { createOcean } from '../water/ocean.ts'

const MAX_PIXEL_RATIO = 1.5
const LOW_PIXEL_RATIO = 0.75
const LOW_FPS_THRESHOLD = 45
const RECOVERY_FPS_THRESHOLD = 55
const LOW_FOR_SECONDS = 3
const RECOVERY_FOR_SECONDS = 5
const NEARBY_DISTANCE = 120

export default defineComponent({
  name: 'ThreeScene',
  setup() {
    const canvasRef = shallowRef(null)
    const errorMessage = shallowRef('')
    const introVisible = shallowRef(true)
    const choiceVisible = shallowRef(false)
    const adviceVisible = shallowRef(false)
    const adviceNotice = shallowRef('')
    const adviceReturnToSailing = shallowRef(false)
    const nearbyAdvice = shallowRef(null)
    const nearbyAdviceCandidate = shallowRef(null)
    const selectedAdvice = shallowRef(null)
    const adviceReading = shallowRef(false)
    const runtime = {
      canvas: canvasRef,
      scene: shallowRef(null),
      camera: shallowRef(null),
      boat: shallowRef(null),
      bottles: shallowRef([]),
      buoys: shallowRef([]),
      barrels: shallowRef([]),
      islandColliders: shallowRef([]),
      showIslandColliders: shallowRef(false),
      shipColliders: shallowRef([]),
      repositionBottle: shallowRef(null),
      repositionBuoy: shallowRef(null),
      repositionBarrel: shallowRef(null),
      sinkBottle: shallowRef(null),
      onBottleRead: shallowRef((message) => {
        if (!nearbyAdvice.value && !selectedAdvice.value) {
          nearbyAdviceCandidate.value = message
        }
      }),
      sampleWaterSurface: shallowRef(null),
      disposed: shallowRef(false),
      updateBoat: shallowRef(null),
      updateBottles: shallowRef(null),
      updateBuoys: shallowRef(null),
      updateBarrels: shallowRef(null),
      updateShips: shallowRef(null),
      updateRowboats: shallowRef(null),
      updateCamera: shallowRef(null),
      forwardSpeed: shallowRef(0),
      wakeCurvature: shallowRef(0),
    }
    const {
      approvedMessages,
      error: oceanMessageError,
      load: loadApprovedMessages,
      storeReadId,
    } = createMessageBottleController(runtime)
    let renderer
    let animationFrame
    let ocean
    let skybox
    let dayCycle
    let cleanup = () => {}
    let adviceNoticeTimeout

    const startScene = () => {
      introVisible.value = false
      choiceVisible.value = true
    }

    const startSailing = () => {
      choiceVisible.value = false
      void loadApprovedMessages()
    }

    const openAdviceForm = (returnToSailing) => {
      adviceNotice.value = ''
      adviceReturnToSailing.value = returnToSailing
      choiceVisible.value = false
      adviceVisible.value = true
    }

    const startWritingAdvice = () => openAdviceForm(false)
    const startWritingAdviceFromSailing = () => openAdviceForm(true)

    const finishWritingAdvice = () => {
      adviceVisible.value = false
      adviceReturnToSailing.value = false
      adviceNotice.value = 'Bedankt! Je advies verschijnt in de oceaan na goedkeuring.'
      void loadApprovedMessages()
      window.clearTimeout(adviceNoticeTimeout)
      adviceNoticeTimeout = window.setTimeout(() => {
        adviceNotice.value = ''
      }, 6000)
    }

    const returnFromAdvice = () => {
      adviceVisible.value = false
      choiceVisible.value = !adviceReturnToSailing.value
      adviceReturnToSailing.value = false
    }

    const openNearbyAdvice = () => {
      selectedAdvice.value = nearbyAdvice.value
      nearbyAdvice.value = null
      nearbyAdviceCandidate.value = null
      adviceReading.value = false
    }

    const closeNearbyAdvice = () => {
      nearbyAdvice.value = null
      nearbyAdviceCandidate.value = null
    }

    const closeSelectedAdvice = () => {
      storeReadId(selectedAdvice.value?.id)
      selectedAdvice.value = null
      adviceReading.value = false
    }

    const handleBottleKeydown = (event) => {
      if (event.code !== 'Space' && event.key !== ' ') return
      if (
        introVisible.value
        || choiceVisible.value
        || adviceVisible.value
        || selectedAdvice.value
      ) return

      if (nearbyAdviceCandidate.value) {
        event.preventDefault()
        nearbyAdvice.value = nearbyAdviceCandidate.value
        nearbyAdviceCandidate.value = null
      }
    }

    const handleChoiceKeydown = (event, activate) => {
      if (event.key !== 'Enter' && event.code !== 'Space') return
      event.preventDefault()
      activate()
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
      window.addEventListener('keydown', handleBottleKeydown)

      const scene = new THREE.Scene()
      const fog = new THREE.Fog(0x9bd8f3, 20, 150)
      scene.fog = fog
      dayCycle = createDayCycle(scene, fog)
      const { sun } = dayCycle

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
      let pixelRatio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
      renderer.setPixelRatio(pixelRatio)
      renderer.setSize(window.innerWidth, window.innerHeight)
      let lowQuality = false
      let lowQualitySeconds = 0
      let recoverySeconds = 0
      let fpsMeasurementSeconds = 0
      let fpsFrameCount = 0
      let currentFps = 60
      const cullingFrustum = new THREE.Frustum()
      const cullingMatrix = new THREE.Matrix4()
      const cullingBox = new THREE.Box3()
      const cullingSphere = new THREE.Sphere()

      const applyQuality = (quality) => {
        if (quality === lowQuality) return
        lowQuality = quality
        pixelRatio = lowQuality
          ? LOW_PIXEL_RATIO
          : Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
        renderer.setPixelRatio(pixelRatio)
        sun.shadow.mapSize.setScalar(lowQuality ? 512 : 1024)
        if (sun.shadow.map) {
          sun.shadow.map.dispose()
          sun.shadow.map = null
        }
      }

      const updateAdaptiveQuality = (delta) => {
        fpsMeasurementSeconds += delta
        fpsFrameCount += 1
        if (fpsMeasurementSeconds < 1) return

        currentFps = fpsFrameCount / fpsMeasurementSeconds
        fpsFrameCount = 0
        fpsMeasurementSeconds = 0

        if (currentFps < LOW_FPS_THRESHOLD) {
          lowQualitySeconds += 1
          recoverySeconds = 0
        } else if (currentFps > RECOVERY_FPS_THRESHOLD) {
          recoverySeconds += 1
          lowQualitySeconds = 0
        } else {
          lowQualitySeconds = 0
          recoverySeconds = 0
        }

        if (!lowQuality && lowQualitySeconds >= LOW_FOR_SECONDS) {
          applyQuality(true)
        } else if (lowQuality && recoverySeconds >= RECOVERY_FOR_SECONDS) {
          applyQuality(false)
        }
      }

      const updateNearbyCulling = () => {
        cullingMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
        cullingFrustum.setFromProjectionMatrix(cullingMatrix)

        const updateObjectCulling = (object) => {
          if (!object) return
          const distance = object.position.distanceTo(camera.position)
          cullingBox.setFromObject(object)
          cullingBox.getBoundingSphere(cullingSphere)
          object.visible = distance <= NEARBY_DISTANCE
            && cullingFrustum.intersectsSphere(cullingSphere)
        }

        updateObjectCulling(runtime.boat.value)
        for (const bottle of runtime.bottles.value) updateObjectCulling(bottle)
        for (const buoy of runtime.buoys.value) updateObjectCulling(buoy)
        for (const barrel of runtime.barrels.value) updateObjectCulling(barrel)
      }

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
        if (skybox) {
          skybox.dispose()
          skybox = undefined
        }
        if (dayCycle) {
          dayCycle.dispose()
          dayCycle = undefined
        }
        renderer.dispose()
      }

      const initialize = async () => {
        await renderer.init()
        if (disposed) return

        skybox = await createSkybox(scene)
        if (disposed) {
          skybox.dispose()
          skybox = undefined
          return
        }

        ocean = createOcean(scene, camera, renderer)
        runtime.sampleWaterSurface.value = ocean.sampleSurface

        handleResize = () => {
          camera.aspect = window.innerWidth / window.innerHeight
          camera.updateProjectionMatrix()
          pixelRatio = lowQuality
            ? LOW_PIXEL_RATIO
            : Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO)
          renderer.setPixelRatio(pixelRatio)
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
          updateAdaptiveQuality(delta)

          skybox.setWeights(...dayCycle.getSkyWeights(elapsed))
          skybox.mesh.position.copy(camera.position)
          const { waterLightDirection, waterLightColor, night } = dayCycle.update(
            elapsed,
            camera,
          )

          runtime.updateBoat.value?.(delta, elapsed)
          runtime.updateShips.value?.(time / 1000)
          runtime.updateRowboats.value?.(time / 1000)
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
          ocean.update(
            time / 1000,
            waterLightDirection,
            waterLightColor,
            THREE.MathUtils.lerp(1, 0.4, night),
          )
          runtime.updateBottles.value?.(time / 1000)
          runtime.updateBuoys.value?.(time / 1000)
          runtime.updateBarrels.value?.(time / 1000)
          camera.updateMatrixWorld()
          updateNearbyCulling()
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
      window.removeEventListener('keydown', handleBottleKeydown)
      window.clearTimeout(adviceNoticeTimeout)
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
      h(IslandLoader, {
        runtime,
        onError: (error) => handleModelLoadError('islands', error),
      }),
      h(ShipLoader, {
        runtime,
        onError: (error) => handleModelLoadError('ships', error),
      }),
      h(BottleLoader, {
        runtime,
        messages: approvedMessages.value,
        onError: (error) => handleModelLoadError('bottle', error),
      }),
      h(BuoyLoader, {
        runtime,
        onError: (error) => handleModelLoadError('buoys', error),
      }),
      h(BarrelLoader, {
        runtime,
        onError: (error) => handleModelLoadError('barrels', error),
      }),
      h(BoatControls, {
        runtime,
        enabled: !introVisible.value
          && !choiceVisible.value
          && !adviceVisible.value
          && !nearbyAdvice.value
          && !selectedAdvice.value,
      }),
      h(CameraControls, { runtime }),
      ...renderSceneOverlays({
          introVisible: introVisible.value,
          choiceVisible: choiceVisible.value,
          adviceVisible: adviceVisible.value,
          adviceNotice: adviceNotice.value,
          adviceReading: adviceReading.value,
          nearbyAdvice: nearbyAdvice.value,
          selectedAdvice: selectedAdvice.value,
          oceanMessageError: oceanMessageError.value,
          errorMessage: errorMessage.value,
      }, {
          start: startScene,
          writeAdvice: startWritingAdvice,
          writeAdviceFromSailing: startWritingAdviceFromSailing,
          startSailing,
          handleChoiceKeydown,
          returnFromAdvice,
          finishWritingAdvice,
          closeNearbyAdvice,
          openNearbyAdvice,
          closeSelectedAdvice,
          readAdvice: () => { adviceReading.value = true },
          stopReading: () => { adviceReading.value = false },
      }),
    ])
  },
})
