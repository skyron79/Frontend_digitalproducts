import * as THREE from 'three/webgpu'
import { texture, uniform, uv } from 'three/tsl'
import morningSkyboxUrl from '../assets/skyboxes/skybox-morning.png'
import daySkyboxUrl from '../assets/skyboxes/skybox-day.png'
import nightSkyboxUrl from '../assets/skyboxes/skybox-night.png'

export async function createSkybox(scene) {
  const textures = await Promise.all([
    new THREE.TextureLoader().loadAsync(morningSkyboxUrl),
    new THREE.TextureLoader().loadAsync(daySkyboxUrl),
    new THREE.TextureLoader().loadAsync(nightSkyboxUrl),
  ])
  for (const skyboxTexture of textures) {
    skyboxTexture.colorSpace = THREE.SRGBColorSpace
  }

  const weights = [uniform(1), uniform(0), uniform(0)]
  const material = new THREE.MeshBasicNodeMaterial()
  material.colorNode = texture(textures[0], uv()).rgb.mul(weights[0])
    .add(texture(textures[1], uv()).rgb.mul(weights[1]))
    .add(texture(textures[2], uv()).rgb.mul(weights[2]))
  material.side = THREE.BackSide
  material.depthWrite = false
  material.depthTest = false
  material.fog = false
  material.toneMapped = false

  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(900, 48, 32),
    material,
  )
  mesh.frustumCulled = false
  mesh.renderOrder = -1
  scene.add(mesh)

  return {
    mesh,
    setWeights(morning, day, night) {
      weights[0].value = morning
      weights[1].value = day
      weights[2].value = night
    },
    dispose() {
      scene.remove(mesh)
      mesh.geometry.dispose()
      material.dispose()
      for (const skyboxTexture of textures) skyboxTexture.dispose()
    },
  }
}
