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

function pointSegmentDistanceSquared(point, start, end) {
  const edgeX = end.x - start.x
  const edgeZ = end.z - start.z
  const edgeLengthSquared = edgeX * edgeX + edgeZ * edgeZ
  const projection = edgeLengthSquared === 0
    ? 0
    : THREE.MathUtils.clamp(
      ((point.x - start.x) * edgeX + (point.z - start.z) * edgeZ)
        / edgeLengthSquared,
      0,
      1,
    )
  const distanceX = point.x - (start.x + edgeX * projection)
  const distanceZ = point.z - (start.z + edgeZ * projection)
  return distanceX * distanceX + distanceZ * distanceZ
}

function isPointInsidePolygon(point, vertices) {
  let inside = false
  for (let index = 0, previous = vertices.length - 1; index < vertices.length; previous = index, index += 1) {
    const currentVertex = vertices[index]
    const previousVertex = vertices[previous]
    const crosses = (currentVertex.z > point.z) !== (previousVertex.z > point.z)
      && point.x < (previousVertex.x - currentVertex.x)
        * (point.z - currentVertex.z)
        / (previousVertex.z - currentVertex.z)
        + currentVertex.x
    if (crosses) inside = !inside
  }
  return inside
}

export function isClearOfIslandColliders(position, radius, colliders, clearance) {
  const requiredDistance = radius + clearance
  const requiredDistanceSquared = requiredDistance * requiredDistance
  for (const collider of colliders) {
    if (collider.type !== 'polygon') continue
    const nearestX = THREE.MathUtils.clamp(position.x, collider.minX, collider.maxX)
    const nearestZ = THREE.MathUtils.clamp(position.z, collider.minZ, collider.maxZ)
    const boundsDistanceX = position.x - nearestX
    const boundsDistanceZ = position.z - nearestZ
    if (boundsDistanceX ** 2 + boundsDistanceZ ** 2 >= requiredDistanceSquared) continue
    if (isPointInsidePolygon(position, collider.vertices)) return false

    let distanceSquared = Infinity
    for (let index = 0; index < collider.vertices.length; index += 1) {
      distanceSquared = Math.min(
        distanceSquared,
        pointSegmentDistanceSquared(
          position,
          collider.vertices[index],
          collider.vertices[(index + 1) % collider.vertices.length],
        ),
      )
    }
    if (distanceSquared < requiredDistanceSquared) return false
  }
  return true
}

export function isClearOfShips(position, radius, colliders, clearance) {
  const requiredDistance = radius + clearance
  for (const collider of colliders) {
    const dx = position.x - collider.x
    const dz = position.z - collider.z
    const cosine = Math.cos(collider.rotation)
    const sine = Math.sin(collider.rotation)
    const localX = cosine * dx - sine * dz
    const localZ = sine * dx + cosine * dz
    const nearestX = THREE.MathUtils.clamp(
      localX,
      -collider.halfWidthX,
      collider.halfWidthX,
    )
    const nearestZ = THREE.MathUtils.clamp(
      localZ,
      -collider.halfWidthZ,
      collider.halfWidthZ,
    )
    const distanceX = localX - nearestX
    const distanceZ = localZ - nearestZ
    if (distanceX ** 2 + distanceZ ** 2 < requiredDistance ** 2) return false
  }
  return true
}
