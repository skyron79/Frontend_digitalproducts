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

export function getHorizontalCollisionBounds(object) {
  const bounds = new THREE.Box3().setFromObject(object)

  return {
    centerX: (bounds.min.x + bounds.max.x) / 2 - object.position.x,
    centerZ: (bounds.min.z + bounds.max.z) / 2 - object.position.z,
    halfWidthX: (bounds.max.x - bounds.min.x) / 2,
    halfWidthZ: (bounds.max.z - bounds.min.z) / 2,
  }
}

export function getHorizontalCollisionRadius(object) {
  const bounds = getHorizontalCollisionBounds(object)
  const maxX = Math.abs(bounds.centerX) + bounds.halfWidthX
  const maxZ = Math.abs(bounds.centerZ) + bounds.halfWidthZ
  return Math.hypot(maxX, maxZ)
}
