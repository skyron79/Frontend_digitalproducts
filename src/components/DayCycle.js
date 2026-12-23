import * as THREE from 'three/webgpu'

const DAY_CYCLE_SECONDS = 300

export function createDayCycle(scene, fog) {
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
  const moon = new THREE.Mesh(
    new THREE.SphereGeometry(1.5, 24, 16),
    new THREE.MeshBasicNodeMaterial({ color: 0xd9e6ff, toneMapped: false }),
  )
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
  const skyWeights = [1, 0, 0]
  const frameLighting = { waterLightDirection, waterLightColor, night: 1 }

  function getSkyWeights(elapsed) {
    const phase = (elapsed % DAY_CYCLE_SECONDS) / DAY_CYCLE_SECONDS
    if (phase < 0.08) {
      skyWeights[0] = 1
      skyWeights[1] = 0
      skyWeights[2] = 0
    } else if (phase < 0.2) {
      const blend = THREE.MathUtils.smoothstep(phase, 0.08, 0.2)
      skyWeights[0] = 1 - blend
      skyWeights[1] = blend
      skyWeights[2] = 0
    } else if (phase < 0.45) {
      skyWeights[0] = 0
      skyWeights[1] = 1
      skyWeights[2] = 0
    } else if (phase < 0.58) {
      const blend = THREE.MathUtils.smoothstep(phase, 0.45, 0.58)
      skyWeights[0] = 0
      skyWeights[1] = 1 - blend
      skyWeights[2] = blend
    } else if (phase < 0.88) {
      skyWeights[0] = 0
      skyWeights[1] = 0
      skyWeights[2] = 1
    } else {
      const blend = THREE.MathUtils.smoothstep(phase, 0.88, 0.98)
      skyWeights[0] = blend
      skyWeights[1] = 0
      skyWeights[2] = 1 - blend
    }

    return skyWeights
  }

  return {
    sun,
    getSkyWeights,
    update(elapsed, camera) {
      const cycleAngle = (elapsed / DAY_CYCLE_SECONDS) * Math.PI * 2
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

      waterLightDirection.copy(night > 0.5 ? moonDirection : sunDirection)
      waterLightColor.copy(sun.color).lerp(moonLight.color, night)
      frameLighting.night = night
      return frameLighting
    },
    dispose() {
      scene.remove(hemisphere, sun, sun.target, moonLight, moonLight.target, moon)
      moon.geometry.dispose()
      moon.material.dispose()
    },
  }
}
