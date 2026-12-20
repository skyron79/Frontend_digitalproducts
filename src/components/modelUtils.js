import * as THREE from 'three/webgpu'

export function disposeModel(model) {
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

export function getHorizontalCollisionRadius(object) {
  const bounds = new THREE.Box3().setFromObject(object)
  const maxX = Math.max(
    Math.abs(bounds.min.x - object.position.x),
    Math.abs(bounds.max.x - object.position.x),
  )
  const maxZ = Math.max(
    Math.abs(bounds.min.z - object.position.z),
    Math.abs(bounds.max.z - object.position.z),
  )
  return Math.hypot(maxX, maxZ)
}
