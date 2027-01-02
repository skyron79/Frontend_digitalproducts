import { defineComponent, h, onMounted, onUnmounted, shallowRef } from 'vue'
import * as THREE from 'three/webgpu'
import BoatControls from './BoatControls.js'
import BoatLoader from './BoatLoader.js'
import BottleLoader from './BottleLoader.js'
import CameraControls from './CameraControls.js'
import { createDayCycle } from './DayCycle.js'
import { createMessageBottleController } from './messageBottleController.js'
import PropLoader from './PropLoader.js'
import { createSkybox } from './Skybox.js'
import { renderSceneOverlays } from './SceneOverlays.js'
import { createOcean } from '../water/ocean.ts'
import { toonOutlinePass } from 'three/tsl'
import backgroundMusicUrl from '../sound effects/background music.mp3'
import oceanWindUrl from '../sound effects/ocean wind.mp3'
import oceanWavesUrl from '../sound effects/ocean waves.mp3'
import seagullUrl from '../sound effects/seagull.mp3'
import windBreezeUrl from '../sound effects/wind breeze.mp3'
import waterLappingUrl from '../sound effects/water lapping.mp3'
import glassClinkUrl from '../sound effects/glass clink_1.mp3'
import engineStartUrl from '../sound effects/engine_start.mp3'
import engineMidUrl from '../sound effects/engine_mid.mp3'
import engineStopUrl from '../sound effects/engine_stop.mp3'

const MAX_PIXEL_RATIO = 1.5
const LOW_PIXEL_RATIO = 0.75
const LOW_FPS_THRESHOLD = 45
const RECOVERY_FPS_THRESHOLD = 55
const LOW_FOR_SECONDS = 3
const RECOVERY_FOR_SECONDS = 5
const NEARBY_DISTANCE = 120
const WATER_LAPPING_NEAR_DISTANCE = 4
const WATER_LAPPING_FAR_DISTANCE = 32
const WATER_LAPPING_FAR_LEVEL = 0.08
const WATER_LAPPING_NEAR_LEVEL = 0.65

function createWindLines(scene) {
  const ambientParticleCount = 48
  const boatParticleCount = 40
  const particleCount = ambientParticleCount + boatParticleCount
  const segmentsPerParticle = 5
  const positions = new Float32Array(particleCount * segmentsPerParticle * 6)
  const geometry = new THREE.BufferGeometry()
  const positionAttribute = new THREE.BufferAttribute(positions, 3)
  positionAttribute.setUsage(THREE.DynamicDrawUsage)
  geometry.setAttribute('position', positionAttribute)

  const ambientParticles = Array.from({ length: ambientParticleCount }, () => ({
    x: Math.random() * 70 - 35,
    y: Math.random() * 8 - 4,
    z: Math.random() * 50 - 30,
    length: Math.random() * 0.8 + 0.6,
    radius: Math.random() * 0.15 + 0.1,
    speed: Math.random() * 1.5 + 2,
    twirlSpeed: Math.random() * 0.8 + 0.7,
    turns: Math.random() * 0.5 + 0.75,
    phase: Math.random() * Math.PI * 2,
  }))
  const boatParticles = Array.from({ length: boatParticleCount }, () => ({
    along: Math.random() * 8 - 4,
    side: Math.random() * 5 - 2.5,
    height: Math.random() * 1.4 - 0.7,
    length: Math.random() * 0.8 + 0.6,
    radius: Math.random() * 0.12 + 0.08,
    twirlSpeed: Math.random() * 0.8 + 0.7,
    turns: Math.random() * 0.5 + 0.75,
    phase: Math.random() * Math.PI * 2,
  }))
  const material = new THREE.LineBasicMaterial({
    color: 0xd9f2ff,
    transparent: true,
    opacity: 0.14,
    depthWrite: false,
  })
  const lines = new THREE.LineSegments(geometry, material)
  lines.frustumCulled = false
  scene.add(lines)

  return {
    update(camera, delta, elapsed, boat, forwardSpeed, boatForward) {
      lines.position.copy(camera.position)
      for (let index = 0; index < ambientParticleCount; index += 1) {
        const particle = ambientParticles[index]
        particle.x += particle.speed * delta
        if (particle.x > 36) {
          particle.x = -36
          particle.y = Math.random() * 8 - 4
          particle.z = Math.random() * 50 - 30
        }

        for (let segment = 0; segment < segmentsPerParticle; segment += 1) {
          const start = segment / segmentsPerParticle
          const end = (segment + 1) / segmentsPerParticle
          const startAngle = elapsed * particle.twirlSpeed
            + particle.phase + start * particle.turns * Math.PI * 2
          const endAngle = elapsed * particle.twirlSpeed
            + particle.phase + end * particle.turns * Math.PI * 2
          const offset = (index * segmentsPerParticle + segment) * 6
          positions[offset] = particle.x + start * particle.length
            + Math.cos(startAngle) * particle.radius * 0.3
          positions[offset + 1] = particle.y + Math.cos(startAngle) * particle.radius
          positions[offset + 2] = particle.z + Math.sin(startAngle) * particle.radius
          positions[offset + 3] = particle.x + end * particle.length
            + Math.cos(endAngle) * particle.radius * 0.3
          positions[offset + 4] = particle.y + Math.cos(endAngle) * particle.radius
          positions[offset + 5] = particle.z + Math.sin(endAngle) * particle.radius
        }
      }

      const activeBoatParticles = boat
        ? Math.round(THREE.MathUtils.clamp(forwardSpeed / 8, 0, 1) * boatParticleCount)
        : 0
      const boatRightX = -boatForward.z
      const boatRightZ = boatForward.x
      for (let index = 0; index < activeBoatParticles; index += 1) {
        const particle = boatParticles[index]
        particle.along -= (1.5 + forwardSpeed * 0.8) * delta
        if (particle.along < -4.5) {
          particle.along = 4.5
          particle.side = Math.random() * 5 - 2.5
          particle.height = Math.random() * 1.4 - 0.7
        }

        for (let segment = 0; segment < segmentsPerParticle; segment += 1) {
          const start = segment / segmentsPerParticle
          const end = (segment + 1) / segmentsPerParticle
          const startAngle = elapsed * particle.twirlSpeed
            + particle.phase + start * particle.turns * Math.PI * 2
          const endAngle = elapsed * particle.twirlSpeed
            + particle.phase + end * particle.turns * Math.PI * 2
          const startAlong = particle.along + start * particle.length
            + Math.cos(startAngle) * particle.radius * 0.3
          const endAlong = particle.along + end * particle.length
            + Math.cos(endAngle) * particle.radius * 0.3
          const startSide = particle.side + Math.sin(startAngle) * particle.radius
          const endSide = particle.side + Math.sin(endAngle) * particle.radius
          const offset = ((ambientParticleCount + index) * segmentsPerParticle + segment) * 6
          positions[offset] = boat.position.x + boatForward.x * startAlong
            + boatRightX * startSide - camera.position.x
          positions[offset + 1] = boat.position.y + particle.height
            + Math.cos(startAngle) * particle.radius - camera.position.y
          positions[offset + 2] = boat.position.z + boatForward.z * startAlong
            + boatRightZ * startSide - camera.position.z
          positions[offset + 3] = boat.position.x + boatForward.x * endAlong
            + boatRightX * endSide - camera.position.x
          positions[offset + 4] = boat.position.y + particle.height
            + Math.cos(endAngle) * particle.radius - camera.position.y
          positions[offset + 5] = boat.position.z + boatForward.z * endAlong
            + boatRightZ * endSide - camera.position.z
        }
      }

      geometry.setDrawRange(
        0,
        (ambientParticleCount + activeBoatParticles) * segmentsPerParticle * 2,
      )
      positionAttribute.needsUpdate = true
    },
    dispose() {
      scene.remove(lines)
      geometry.dispose()
      material.dispose()
    },
  }
}

export default defineComponent({
  name: 'ThreeScene',
  setup() {
    const canvasRef = shallowRef(null)
    const audioVolume = shallowRef(0.6)
    const errorMessage = shallowRef('')
    const introVisible = shallowRef(true)
    const choiceVisible = shallowRef(false)
    const adviceVisible = shallowRef(false)
    const adviceNotice = shallowRef('')
    const nearbyAdviceCandidate = shallowRef(null)
    const selectedAdvice = shallowRef(null)
    const adviceReading = shallowRef(false)
    const runtime = {
      canvas: canvasRef,
      scene: shallowRef(null),
      camera: shallowRef(null),
      boat: shallowRef(null),
      cameraFollowBoat: shallowRef(false),
      cameraReady: shallowRef(false),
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
      onBottleProximity: shallowRef((bottle, message) => {
        if (selectedAdvice.value) return
        const candidateBottle = bottle || null
        const currentBottle = nearbyAdviceCandidate.value?.bottle || null
        if (currentBottle === candidateBottle) return
        nearbyAdviceCandidate.value = candidateBottle
          ? { bottle: candidateBottle, message }
          : null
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
      engineInputActive: shallowRef(false),
      setEngineInput: shallowRef(null),
      wakeCurvature: shallowRef(0),
    }
    const {
      approvedMessages,
      error: oceanMessageError,
      load: loadApprovedMessages,
      storeReadId,
    } = createMessageBottleController(runtime)
    let renderer
    let renderPipeline
    let animationFrame
    let ocean
    let skybox
    let dayCycle
    let windLines
    let cleanup = () => {}
    let adviceNoticeTimeout
    let audioStarted = false
    const oceanWavesAudio = new Audio(oceanWavesUrl)
    const seagullAudio = new Audio(seagullUrl)
    const sceneAudio = [
      { audio: new Audio(backgroundMusicUrl), level: 0.35 },
      { audio: new Audio(oceanWindUrl), level: 0.10 },
      { audio: oceanWavesAudio, level: 0.2 },
      { audio: seagullAudio, level: 0.15 },
      { audio: new Audio(windBreezeUrl), level: 0.25 },
    ]
    const homepageAudio = [oceanWavesAudio, seagullAudio]
    const waterLappingAudio = new Audio(waterLappingUrl)
    waterLappingAudio.loop = true
    const glassClinkAudio = new Audio(glassClinkUrl)
    const engineStartAudio = new Audio(engineStartUrl)
    const engineMidAudio = new Audio(engineMidUrl)
    const engineStopAudio = new Audio(engineStopUrl)
    engineMidAudio.loop = true
    let engineState = 'stopped'
    let engineIdleSeconds = 0
    let waterLappingLevel = WATER_LAPPING_FAR_LEVEL
    let waterLappingPlayPending = false
    let bottleWasNear = false
    const allSceneAudio = [...sceneAudio.map(({ audio }) => audio), waterLappingAudio]
    const audioToStop = [
      ...allSceneAudio,
      glassClinkAudio,
      engineStartAudio,
      engineMidAudio,
      engineStopAudio,
    ]
    for (const { audio } of sceneAudio) audio.loop = true
    const playBottleClink = () => {
      glassClinkAudio.currentTime = 0
      void glassClinkAudio.play().catch((error) => {
        console.error('Unable to play the bottle proximity sound.', error)
      })
    }

    const updateAudioVolume = (volume) => {
      audioVolume.value = volume
      for (const { audio, level } of sceneAudio) {
        audio.volume = volume * level
      }
      waterLappingAudio.volume = volume * waterLappingLevel
      glassClinkAudio.volume = volume * 0.2
      engineStartAudio.volume = volume * 0.4
      engineMidAudio.volume = volume * 0.4
      engineStopAudio.volume = volume * 0.4
    }

    const playEngineOngoing = () => {
      if (engineState !== 'starting') return
      engineState = 'ongoing'
      engineMidAudio.currentTime = 0
      void engineMidAudio.play().catch((error) => {
        if (engineState === 'ongoing') engineState = 'stopped'
        console.error('Unable to play the ongoing engine sound.', error)
      })
    }
    const finishEngineStop = () => {
      if (engineState === 'stopping') engineState = 'stopped'
    }
    engineStartAudio.addEventListener('ended', playEngineOngoing)
    engineStopAudio.addEventListener('ended', finishEngineStop)

    const startEngine = () => {
      if (engineState === 'starting' || engineState === 'ongoing') return

      engineStopAudio.pause()
      engineStopAudio.currentTime = 0
      engineStartAudio.currentTime = 0
      engineState = 'starting'
      void engineStartAudio.play().catch((error) => {
        if (engineState === 'starting') engineState = 'stopped'
        console.error('Unable to play the engine start sound.', error)
      })
    }
    const stopEngine = () => {
      if (engineState === 'stopped' || engineState === 'stopping') return

      engineStartAudio.pause()
      engineMidAudio.pause()
      engineStartAudio.currentTime = 0
      engineMidAudio.currentTime = 0
      engineStopAudio.currentTime = 0
      engineState = 'stopping'
      void engineStopAudio.play().catch((error) => {
        if (engineState === 'stopping') engineState = 'stopped'
        console.error('Unable to play the engine stop sound.', error)
      })
    }
    runtime.setEngineInput.value = (active) => {
      runtime.engineInputActive.value = active
      if (active) {
        engineIdleSeconds = 0
        startEngine()
      }
    }
    const updateEngineAudio = (delta) => {
      if (runtime.engineInputActive.value) {
        engineIdleSeconds = 0
        return
      }
      if (engineState !== 'starting' && engineState !== 'ongoing') return

      engineIdleSeconds += delta
      if (engineIdleSeconds >= 10) {
        engineIdleSeconds = 0
        stopEngine()
      }
    }

    const resumeWaterLapping = () => {
      if (!waterLappingAudio.paused || waterLappingPlayPending) return
      waterLappingPlayPending = true
      void waterLappingAudio.play()
        .catch((error) => {
          console.error('Unable to play the water-lapping sound.', error)
        })
        .finally(() => {
          waterLappingPlayPending = false
        })
    }

    const startAudio = () => {
      if (audioStarted) return
      audioStarted = true
      updateAudioVolume(audioVolume.value)
      for (const audio of allSceneAudio) {
        if (!audio.paused) continue
        void audio.play().catch((error) => {
          audioStarted = false
          console.error('Unable to play scene audio.', error)
        })
      }
    }

    const startHomepageAudio = () => {
      updateAudioVolume(audioVolume.value)
      for (const audio of homepageAudio) {
        if (!audio.paused) continue
        void audio.play().catch((error) => {
          if (error instanceof DOMException && error.name === 'NotAllowedError') return
          console.error('Unable to play homepage ambient audio.', error)
        })
      }
    }

    const handleHomepageAudioUnlock = () => {
      if (introVisible.value) startHomepageAudio()
    }

    const removeHomepageAudioUnlockListeners = () => {
      window.removeEventListener('pointerdown', handleHomepageAudioUnlock)
      window.removeEventListener('keydown', handleHomepageAudioUnlock)
    }

    const updateWaterLapping = (delta) => {
      const boat = runtime.boat.value
      let closestDistance = Infinity
      if (boat) {
        for (const bottle of runtime.bottles.value) {
          if (!bottle.userData.spawned) continue
          const dx = bottle.position.x - boat.position.x
          const dz = bottle.position.z - boat.position.z
          closestDistance = Math.min(closestDistance, Math.hypot(dx, dz))
        }
      }

      if (!Number.isFinite(closestDistance)) {
        bottleWasNear = false
        waterLappingLevel = THREE.MathUtils.damp(waterLappingLevel, 0, 2.5, delta)
        waterLappingAudio.volume = audioVolume.value * waterLappingLevel
        if (waterLappingLevel <= 0.005) waterLappingAudio.pause()
        return
      }

      resumeWaterLapping()
      const proximity = 1 - THREE.MathUtils.smoothstep(
        closestDistance,
        WATER_LAPPING_NEAR_DISTANCE,
        WATER_LAPPING_FAR_DISTANCE,
      )
      const isNearBottle = closestDistance <= WATER_LAPPING_NEAR_DISTANCE
      if (isNearBottle && !bottleWasNear) playBottleClink()
      bottleWasNear = isNearBottle

      const targetLevel = THREE.MathUtils.lerp(
        WATER_LAPPING_FAR_LEVEL,
        WATER_LAPPING_NEAR_LEVEL,
        proximity,
      )
      waterLappingLevel = THREE.MathUtils.damp(waterLappingLevel, targetLevel, 2.5, delta)
      waterLappingAudio.volume = audioVolume.value * waterLappingLevel
    }

    const startScene = () => {
      removeHomepageAudioUnlockListeners()
      startAudio()
      introVisible.value = false
      choiceVisible.value = true
    }

    const startSailing = () => {
      startAudio()
      choiceVisible.value = false
      runtime.cameraFollowBoat.value = true
      void loadApprovedMessages()
    }

    const startWritingAdvice = () => {
      startAudio()
      adviceNotice.value = ''
      choiceVisible.value = false
      adviceVisible.value = true
    }

    const finishWritingAdvice = () => {
      adviceVisible.value = false
      startSailing()
      adviceNotice.value = 'Bedankt! Je advies verschijnt in de oceaan na goedkeuring.'
      window.clearTimeout(adviceNoticeTimeout)
      adviceNoticeTimeout = window.setTimeout(() => {
        adviceNotice.value = ''
      }, 6000)
    }

    const returnToChoices = () => {
      adviceVisible.value = false
      choiceVisible.value = true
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
        const { bottle, message } = nearbyAdviceCandidate.value
        bottle.userData.readArmed = false
        selectedAdvice.value = message
        nearbyAdviceCandidate.value = null
        adviceReading.value = false
      }
    }

    const handleStartKeydown = (event) => {
      if (!introVisible.value || event.code !== 'Space') return
      event.preventDefault()
      startScene()
    }

    onMounted(() => {
      let disposed = false
      let handleResize = () => {}

      startHomepageAudio()
      window.addEventListener('pointerdown', handleHomepageAudioUnlock)
      window.addEventListener('keydown', handleHomepageAudioUnlock)
      window.addEventListener('keydown', handleStartKeydown)
      window.addEventListener('keydown', handleBottleKeydown)

      const scene = new THREE.Scene()
      const fog = new THREE.Fog(0x9bd8f3, 35, 210)
      scene.fog = fog
      dayCycle = createDayCycle(scene, fog)
      const { sun } = dayCycle

      const camera = new THREE.PerspectiveCamera(
        30,
        window.innerWidth / window.innerHeight,
        0.1,
        1200, 
      ) 
      camera.position.set(15, 15, 22)
      camera.lookAt(15, -5, 42)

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
        if (windLines) {
          windLines.dispose()
          windLines = undefined
        }
        renderPipeline?.dispose()
        renderPipeline = undefined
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
        windLines = createWindLines(scene)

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
        renderPipeline = new THREE.RenderPipeline(
          renderer,
          toonOutlinePass(scene, camera, new THREE.Color(0x000000), 0.0015),
        )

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
          updateEngineAudio(delta)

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
          windLines.update(
            camera,
            delta,
            elapsed,
            boat,
            runtime.forwardSpeed.value,
            boatForward,
          )
          runtime.updateBottles.value?.(time / 1000)
          runtime.updateBuoys.value?.(time / 1000)
          runtime.updateBarrels.value?.(time / 1000)
          updateWaterLapping(delta)
          camera.updateMatrixWorld()
          updateNearbyCulling()
          renderPipeline.render()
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
      removeHomepageAudioUnlockListeners()
      window.removeEventListener('keydown', handleStartKeydown)
      window.removeEventListener('keydown', handleBottleKeydown)
      window.clearTimeout(adviceNoticeTimeout)
      runtime.setEngineInput.value = null
      runtime.engineInputActive.value = false
      engineStartAudio.removeEventListener('ended', playEngineOngoing)
      engineStopAudio.removeEventListener('ended', finishEngineStop)
      for (const audio of audioToStop) {
        audio.pause()
        audio.currentTime = 0
      }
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
      h(PropLoader, {
        runtime,
        onError: ({ modelName, error }) => handleModelLoadError(modelName, error),
      }),
      h(BottleLoader, {
        runtime,
        messages: approvedMessages.value,
        onError: (error) => handleModelLoadError('bottle', error),
      }),
      h(BoatControls, {
        runtime,
        enabled: !introVisible.value
          && !choiceVisible.value
          && !adviceVisible.value
          && !selectedAdvice.value
          && runtime.cameraReady.value,
      }),
      h(CameraControls, { runtime }),
      ...renderSceneOverlays({
          introVisible: introVisible.value,
          choiceVisible: choiceVisible.value,
          adviceVisible: adviceVisible.value,
          adviceNotice: adviceNotice.value,
          adviceReading: adviceReading.value,
          nearbyAdviceCandidate: nearbyAdviceCandidate.value,
          selectedAdvice: selectedAdvice.value,
          oceanMessageError: oceanMessageError.value,
          errorMessage: errorMessage.value,
          volume: audioVolume.value,
      }, {
          start: startScene,
          writeAdvice: startWritingAdvice,
          startSailing,
          returnToChoices,
          finishWritingAdvice,
          closeSelectedAdvice,
          readAdvice: () => { adviceReading.value = true },
          stopReading: () => { adviceReading.value = false },
          setVolume: updateAudioVolume,
      }),
    ])
  },
})
