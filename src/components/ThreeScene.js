import { defineComponent, h, onMounted, onUnmounted, shallowRef } from 'vue'
import * as THREE from 'three/webgpu'
import { texture, uniform, uv } from 'three/tsl'
import BoatControls from './BoatControls.js'
import BoatLoader from './BoatLoader.js'
import BottleLoader from './BottleLoader.js'
import CameraControls from './CameraControls.js'
import AdviceForm from './AdviceForm.vue'
import { API_BASE_URL } from '../api.js'
import { createOcean } from '../water/ocean.ts'
import morningSkyboxUrl from '../assets/skyboxes/skybox-morning.png'
import daySkyboxUrl from '../assets/skyboxes/skybox-day.png'
import nightSkyboxUrl from '../assets/skyboxes/skybox-night.png'
import featherWhiteUrl from '../assets/Feather_White.png'
import boatWhiteUrl from '../assets/Boat_White.png'
import startLogoUrl from '../assets/Toss a bottle _logo.png'
import ketnetLogoUrl from '../assets/Ketnet_logo.png'
import paperUrl from '../assets/Paper.png'

const DAY_CYCLE_SECONDS = 300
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
    const nearbyAdvice = shallowRef(null)
    const approvedMessages = shallowRef([])
    const selectedAdvice = shallowRef(null)
    const adviceReading = shallowRef(false)
    const oceanMessageError = shallowRef('')
    const runtime = {
      canvas: canvasRef,
      scene: shallowRef(null),
      camera: shallowRef(null),
      boat: shallowRef(null),
      bottles: shallowRef([]),
      repositionBottle: shallowRef(null),
      onBottleRead: shallowRef((message) => {
        if (!nearbyAdvice.value && !selectedAdvice.value) {
          nearbyAdvice.value = message
        }
      }),
      sampleWaterSurface: shallowRef(null),
      disposed: shallowRef(false),
      updateBoat: shallowRef(null),
      updateBottles: shallowRef(null),
      updateCamera: shallowRef(null),
      forwardSpeed: shallowRef(0),
      wakeCurvature: shallowRef(0),
    }
    let renderer
    let animationFrame
    let ocean
    let sky
    let skyboxTextures = []
    let moon
    let cleanup = () => {}
    let adviceNoticeTimeout

    const startScene = () => {
      introVisible.value = false
      choiceVisible.value = true
    }

    const loadApprovedMessages = async () => {
      oceanMessageError.value = ''

      try {
        const response = await fetch(`${API_BASE_URL}/api/v1/messages`, {
          headers: { Accept: 'application/json' },
        })
        const result = await response.json().catch(() => null)

        if (!response.ok) {
          throw new Error(result?.message || 'Adviezen konden niet worden geladen.')
        }

        const messages = Array.isArray(result?.data)
          ? result.data
          : Array.isArray(result)
            ? result
            : null
        if (!messages) {
          throw new Error('De ontvangen adviezen hebben een ongeldig formaat.')
        }

        approvedMessages.value = messages.filter((message) =>
          message?.status === 'approved'
          && typeof (message.text || message.message) === 'string'
          && (message.text || message.message).trim(),
        )
      } catch (requestError) {
        oceanMessageError.value = requestError instanceof Error
          ? requestError.message
          : 'Adviezen konden niet worden geladen.'
      }
    }

    const startSailing = () => {
      choiceVisible.value = false
      void loadApprovedMessages()
    }

    const startWritingAdvice = () => {
      adviceNotice.value = ''
      choiceVisible.value = false
      adviceVisible.value = true
    }

    const finishWritingAdvice = () => {
      adviceVisible.value = false
      adviceNotice.value = 'Bedankt! Je advies verschijnt in de oceaan na goedkeuring.'
      void loadApprovedMessages()
      window.clearTimeout(adviceNoticeTimeout)
      adviceNoticeTimeout = window.setTimeout(() => {
        adviceNotice.value = ''
      }, 6000)
    }

    const returnToChoices = () => {
      adviceVisible.value = false
      choiceVisible.value = true
    }

    const openNearbyAdvice = () => {
      selectedAdvice.value = nearbyAdvice.value
      nearbyAdvice.value = null
      adviceReading.value = false
    }

    const closeNearbyAdvice = () => {
      nearbyAdvice.value = null
    }

    const closeSelectedAdvice = () => {
      selectedAdvice.value = null
      adviceReading.value = false
    }

    const handleChoiceKeydown = (event, activate) => {
      if (event.key !== 'Enter' && event.code !== 'Space') return
      event.preventDefault()
      activate()
    }

    const renderOverlayBranding = () => h('footer', { class: 'overlay-branding' }, [
      h('img', { src: ketnetLogoUrl, alt: 'Ketnet' }),
      h('p', 'Tyron Zinga | Inne De Baerdemaeker'),
    ])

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
        if (sky) {
          scene.remove(sky)
          sky.geometry.dispose()
          sky.material.dispose()
          sky = undefined
        }
        for (const skyboxTexture of skyboxTextures) skyboxTexture.dispose()
        skyboxTextures = []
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

        const skyboxLoader = new THREE.TextureLoader()
        const loadedSkyboxes = await Promise.all([
          skyboxLoader.loadAsync(morningSkyboxUrl),
          skyboxLoader.loadAsync(daySkyboxUrl),
          skyboxLoader.loadAsync(nightSkyboxUrl),
        ])
        if (disposed) {
          for (const skyboxTexture of loadedSkyboxes) skyboxTexture.dispose()
          return
        }

        skyboxTextures = loadedSkyboxes
        for (const skyboxTexture of skyboxTextures) {
          skyboxTexture.colorSpace = THREE.SRGBColorSpace
        }

        const morningWeight = uniform(1)
        const dayWeight = uniform(0)
        const nightWeight = uniform(0)
        const skyMaterial = new THREE.MeshBasicNodeMaterial()
        skyMaterial.colorNode = texture(skyboxTextures[0], uv()).rgb.mul(morningWeight)
          .add(texture(skyboxTextures[1], uv()).rgb.mul(dayWeight))
          .add(texture(skyboxTextures[2], uv()).rgb.mul(nightWeight))
        skyMaterial.side = THREE.BackSide
        skyMaterial.depthWrite = false
        skyMaterial.depthTest = false
        skyMaterial.fog = false
        skyMaterial.toneMapped = false

        sky = new THREE.Mesh(
          new THREE.SphereGeometry(900, 48, 32),
          skyMaterial,
        )
        sky.frustumCulled = false
        sky.renderOrder = -1
        scene.add(sky)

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

          const cycleAngle = (elapsed / DAY_CYCLE_SECONDS) * Math.PI * 2
          const cyclePhase = (elapsed % DAY_CYCLE_SECONDS) / DAY_CYCLE_SECONDS
          let morningBlend = 0
          let dayBlend = 0
          let nightBlend = 0

          if (cyclePhase < 0.08) {
            morningBlend = 1
          } else if (cyclePhase < 0.2) {
            const blend = THREE.MathUtils.smoothstep(cyclePhase, 0.08, 0.2)
            morningBlend = 1 - blend
            dayBlend = blend
          } else if (cyclePhase < 0.45) {
            dayBlend = 1
          } else if (cyclePhase < 0.58) {
            const blend = THREE.MathUtils.smoothstep(cyclePhase, 0.45, 0.58)
            dayBlend = 1 - blend
            nightBlend = blend
          } else if (cyclePhase < 0.88) {
            nightBlend = 1
          } else {
            const blend = THREE.MathUtils.smoothstep(cyclePhase, 0.88, 0.98)
            nightBlend = 1 - blend
            morningBlend = blend
          }

          morningWeight.value = morningBlend
          dayWeight.value = dayBlend
          nightWeight.value = nightBlend
          sky.position.copy(camera.position)

          sunDirection.set(Math.cos(cycleAngle), Math.sin(cycleAngle), 0.2).normalize()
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
          runtime.updateBottles.value?.(time / 1000)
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
          && !nearbyAdvice.value
          && !selectedAdvice.value,
      }),
      h(CameraControls, { runtime }),
      introVisible.value
        ? h('div', {
          class: 'start-overlay',
          role: 'region',
          'aria-labelledby': 'start-title',
        }, [
          h('div', { class: 'start-card' }, [
            h('h1', { id: 'start-title', class: 'start-logo-heading' }, [
              h('img', {
                class: 'start-logo',
                src: startLogoUrl,
                alt: 'Toss a bottle',
              }),
            ]),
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
            h('button', {
              class: 'start-button',
              type: 'button',
              onClick: startScene,
            }, 'START '),
          ]),
          renderOverlayBranding(),
        ])
        : null,
      choiceVisible.value
        ? h('div', {
          class: 'start-overlay choice-overlay',
          role: 'region',
          'aria-labelledby': 'choice-title',
          'aria-describedby': 'choice-description',
        }, [
          h('div', { class: 'choice-content' }, [
            h('h2', { id: 'choice-title', class: 'choice-title' }, 'Kies jouw pad'),
            h('p', {
              id: 'choice-description',
              class: 'choice-description',
            }, 'Stuur een boodschap de oceaan in of ontdek wat anderen hebben achtergelaten.'),
            h('div', { class: 'choice-grid' }, [
              h('div', {
                class: 'choice-card',
                role: 'button',
                tabindex: 0,
                onClick: startWritingAdvice,
                onKeydown: (event) => handleChoiceKeydown(event, startWritingAdvice),
              }, [
                h('img', { class: 'choice-card-image', src: featherWhiteUrl, alt: '' }),
                h('h1', 'Advies schrijven'),
                h('p', 'Heb je zelf advies of levensles om te delen? Schrijf een boodschap, stop die in een fles en stuur ze de oceaan in, zodat iemand anders ze kan vinden.'),
              ]),
              h('div', {
                class: 'choice-card',
                role: 'button',
                tabindex: 0,
                onClick: startSailing,
                onKeydown: (event) => handleChoiceKeydown(event, startSailing),
              }, [
                h('img', { class: 'choice-card-image', src: boatWhiteUrl, alt: '' }),
                h('h1', 'Varen'),
                h('p', 'Verken een rustige oceaan vol boodschappen die wachten om ontdekt te worden. Vaar tussen de drijvende flessen en lees welk advies anderen aan hun jongere zelf zouden geven.'),
              ]),
            ]),
          ]),
          renderOverlayBranding(),
        ])
        : null,
      adviceVisible.value
        ? h(AdviceForm, {
          onBack: returnToChoices,
          onSubmitted: finishWritingAdvice,
        })
        : null,
      !introVisible.value && !choiceVisible.value && !adviceVisible.value
        ? h(
          'p',
          { class: 'scene-controls-hint' },
          'Bestuur met ZQSD of de pijltjestoetsen. Vaar dicht langs een fles om ze te openen.',
        )
        : null,
      nearbyAdvice.value
        ? h('div', {
          class: 'bottle-open-overlay',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-labelledby': 'bottle-open-title',
        }, [
          h('article', { class: 'bottle-open-card' }, [
            h('button', {
              class: 'advice-back',
              type: 'button',
              onClick: closeNearbyAdvice,
            }, [
              h('span', { 'aria-hidden': 'true' }, '←'),
              'Terug',
            ]),
            h('h2', { id: 'bottle-open-title' }, 'Je hebt een flesje gevonden'),
            h('div', { class: 'bottle-message-actions' }, [
              h('button', {
                class: 'start-button',
                type: 'button',
                onClick: openNearbyAdvice,
              }, 'Openen'),
            ]),
          ]),
        ])
        : null,
      selectedAdvice.value
        ? h('div', {
          class: 'bottle-paper-overlay',
          role: 'dialog',
          'aria-modal': 'true',
          'aria-label': 'Boodschap op papier',
        }, [
          h('article', { class: 'bottle-paper-card' }, [
            h('div', {
              class: 'bottle-paper',
              'aria-label': 'De boodschap op papier',
            }, [
              h('img', { src: paperUrl, alt: '', class: 'bottle-paper-image' }),
              !adviceReading.value
                ? h('div', { class: 'bottle-paper-actions' }, [
                  h('button', {
                    class: 'bottle-paper-action',
                    type: 'button',
                    onClick: () => { adviceReading.value = true },
                  }, 'Lezen'),
                  h('button', {
                    class: 'bottle-paper-action',
                    type: 'button',
                    onClick: closeSelectedAdvice,
                  }, 'Sluiten'),
                ])
                : null,
              h('div', { class: 'bottle-paper-content' }, [
                h('p', { class: 'bottle-paper-name' }, selectedAdvice.value.username),
                h('p', { class: 'bottle-paper-text' }, selectedAdvice.value.text),
              ]),
              adviceReading.value
                ? h('div', {
                  class: 'bottle-reading-overlay',
                  role: 'group',
                  'aria-label': 'Boodschap in leesmodus',
                }, [
                  h('button', {
                    class: 'advice-back',
                    type: 'button',
                    onClick: () => { adviceReading.value = false },
                  }, [
                    h('span', { 'aria-hidden': 'true' }, '←'),
                    'Terug',
                  ]),
                  h('h3', { class: 'bottle-reading-title' }, selectedAdvice.value.username),
                  h('p', { class: 'bottle-reading-text' }, selectedAdvice.value.text),
                ])
                : null,
            ]),
          ]),
        ])
        : null,
      adviceNotice.value && !adviceVisible.value
        ? h('p', {
          class: 'advice-success-notice',
          role: 'status',
          'aria-live': 'polite',
        }, adviceNotice.value)
        : null,
      oceanMessageError.value
        ? h('p', { class: 'scene-error', role: 'alert' }, oceanMessageError.value)
        : null,
      errorMessage.value
        ? h('p', { class: 'scene-error', role: 'alert' }, errorMessage.value)
        : null,
    ])
  },
})
