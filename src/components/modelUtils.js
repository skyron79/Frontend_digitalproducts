import * as THREE from 'three/webgpu'

export const PROP_POSITION_SCALE = 0.75

export function scalePropPosition(x, z) {
  return {
    x: x * PROP_POSITION_SCALE,
    z: z * PROP_POSITION_SCALE,
  }
}

export function applyToonMaterial(model) {
  const toonMaterials = new Map()
  const getToonMaterial = (material) => {
    if (!toonMaterials.has(material)) {
      toonMaterials.set(
        material,
        new THREE.MeshToonNodeMaterial().copy(material),
      )
    }
    return toonMaterials.get(material)
  }

  model.traverse((object) => {
    if (!object.isMesh) return
    object.material = Array.isArray(object.material)
      ? object.material.map(getToonMaterial)
      : getToonMaterial(object.material)
  })
}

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

function closestPointOnSegment(point, start, end, result) {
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
  result.x = start.x + edgeX * projection
  result.z = start.z + edgeZ * projection
  const distanceX = point.x - result.x
  const distanceZ = point.z - result.z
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

function pushCircleOutOfPolygon(position, radius, collider) {
  const nearestBoundsX = THREE.MathUtils.clamp(position.x, collider.minX, collider.maxX)
  const nearestBoundsZ = THREE.MathUtils.clamp(position.z, collider.minZ, collider.maxZ)
  if (
    (position.x - nearestBoundsX) ** 2 + (position.z - nearestBoundsZ) ** 2
    >= radius ** 2
  ) return false

  const nearestPoint = { x: 0, z: 0 }
  const candidate = { x: 0, z: 0 }
  let nearestDistanceSquared = Infinity
  let nearestEdgeStart
  let nearestEdgeEnd
  for (let index = 0; index < collider.vertices.length; index += 1) {
    const start = collider.vertices[index]
    const end = collider.vertices[(index + 1) % collider.vertices.length]
    const distanceSquared = closestPointOnSegment(position, start, end, candidate)
    if (distanceSquared >= nearestDistanceSquared) continue
    nearestDistanceSquared = distanceSquared
    nearestPoint.x = candidate.x
    nearestPoint.z = candidate.z
    nearestEdgeStart = start
    nearestEdgeEnd = end
  }

  const inside = isPointInsidePolygon(position, collider.vertices)
  if (!inside && nearestDistanceSquared >= radius ** 2) return false

  const distance = Math.sqrt(nearestDistanceSquared)
  let normalX = position.x - nearestPoint.x
  let normalZ = position.z - nearestPoint.z
  if (distance < 1e-6) {
    let signedArea = 0
    for (let index = 0; index < collider.vertices.length; index += 1) {
      const current = collider.vertices[index]
      const next = collider.vertices[(index + 1) % collider.vertices.length]
      signedArea += current.x * next.z - next.x * current.z
    }
    const edgeX = nearestEdgeEnd.x - nearestEdgeStart.x
    const edgeZ = nearestEdgeEnd.z - nearestEdgeStart.z
    const edgeLength = Math.hypot(edgeX, edgeZ) || 1
    const winding = Math.sign(signedArea) || 1
    normalX = winding * edgeZ / edgeLength
    normalZ = -winding * edgeX / edgeLength
  } else {
    normalX /= distance
    normalZ /= distance
    if (inside) {
      normalX = -normalX
      normalZ = -normalZ
    }
  }

  const pushDistance = inside ? radius + distance : radius - distance
  position.x += normalX * pushDistance
  position.z += normalZ * pushDistance
  return true
}

function pushCircleOutOfShip(position, radius, collider) {
  const dx = position.x - collider.x
  const dz = position.z - collider.z
  const cosine = Math.cos(collider.rotation)
  const sine = Math.sin(collider.rotation)
  const localX = cosine * dx - sine * dz
  const localZ = sine * dx + cosine * dz
  const nearestX = THREE.MathUtils.clamp(localX, -collider.halfWidthX, collider.halfWidthX)
  const nearestZ = THREE.MathUtils.clamp(localZ, -collider.halfWidthZ, collider.halfWidthZ)
  let normalX = localX - nearestX
  let normalZ = localZ - nearestZ
  const distance = Math.hypot(normalX, normalZ)
  const inside = Math.abs(localX) <= collider.halfWidthX
    && Math.abs(localZ) <= collider.halfWidthZ

  if (inside) {
    const distanceToXEdge = collider.halfWidthX - Math.abs(localX)
    const distanceToZEdge = collider.halfWidthZ - Math.abs(localZ)
    if (distanceToXEdge < distanceToZEdge) {
      normalX = (Math.sign(localX) || 1) * (distanceToXEdge + radius)
      normalZ = 0
    } else {
      normalX = 0
      normalZ = (Math.sign(localZ) || 1) * (distanceToZEdge + radius)
    }
  } else {
    if (distance >= radius) return false
    normalX = normalX / distance * (radius - distance)
    normalZ = normalZ / distance * (radius - distance)
  }

  position.x += normalX * cosine + normalZ * sine
  position.z += -normalX * sine + normalZ * cosine
  return true
}

function pushCircleOutOfObject(position, radius, object) {
  const objectRadius = object.userData.collisionRadius ?? 0
  const requiredDistance = radius + objectRadius
  const dx = position.x - object.position.x
  const dz = position.z - object.position.z
  const distance = Math.hypot(dx, dz)
  if (distance >= requiredDistance) return false

  const normalX = distance < 1e-6 ? 1 : dx / distance
  const normalZ = distance < 1e-6 ? 0 : dz / distance
  const pushDistance = requiredDistance - distance
  position.x += normalX * pushDistance
  position.z += normalZ * pushDistance
  return true
}

export function resolveCircleCollisions(
  position,
  radius,
  islandColliders,
  shipColliders,
  circularObjects = [],
) {
  const originalX = position.x
  const originalZ = position.z
  for (let pass = 0; pass < 4; pass += 1) {
    let corrected = false
    for (const collider of islandColliders) {
      if (collider.type === 'polygon') {
        corrected = pushCircleOutOfPolygon(position, radius, collider) || corrected
      }
    }
    for (const collider of shipColliders) {
      corrected = pushCircleOutOfShip(position, radius, collider) || corrected
    }
    for (const object of circularObjects) {
      corrected = pushCircleOutOfObject(position, radius, object) || corrected
    }
    if (!corrected) break
  }
  return { x: position.x - originalX, z: position.z - originalZ }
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
