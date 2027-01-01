import { defineComponent, watch } from 'vue'
import * as THREE from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { publicAsset } from '../assets.ts'
import { WAVE_SETTINGS } from '../water/waveMotion.ts'
import {
  applyToonMaterial,
  disposeModel,
  scalePropPosition,
} from './modelUtils.js'

const STATIC_CLEARANCE = 0
const MAX_WAVE_HEIGHT = WAVE_SETTINGS.first.height + WAVE_SETTINGS.second.height
const SHORELINE_WIDTH = 0.28
const SHORELINE_HEIGHT = MAX_WAVE_HEIGHT + STATIC_CLEARANCE + 0.002

const ISLAND_VARIANTS = [
  {
    name: 'sandbar',
    scale: [1.35, 1.7],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [-1.4, 0], scale: 0.9 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [2.2, 0.8], scale: 0.76 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [0, 2.7], scale: 0.72 },
      { file: 'rocks/rocks-sand-a.glb', position: [-2.6, -1.3], scale: 0.36 },
      { file: 'rocks/rocks-b.glb', position: [2.8, -1.5], scale: 0.32 },
      { file: 'vegetation/palm-straight.glb', position: [-1.45, 0], scale: 0.74 },
      { file: 'vegetation/palm-bend.glb', position: [1.8, 0.7], scale: 0.68 },
    ],
  },
  {
    name: 'rocky',
    scale: [1.65, 2.05],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [-0.65, 0], scale: 0.9 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [1.6, 0.45], scale: 0.92 },
      { file: 'rocks/rocks-sand-a.glb', position: [-3.1, -0.9], scale: 0.48 },
      { file: 'rocks/rocks-b.glb', position: [3.05, 0.7], scale: 0.42 },
      { file: 'vegetation/palm-bend.glb', position: [1.05, 0.1], scale: 0.72 },
    ],
  },
  {
    name: 'lush',
    scale: [2.05, 2.55],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [0, 0], scale: 0.96 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [-2.15, 0.1], scale: 1.02 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [1.9, 0.9], scale: 0.98 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [0.1, 2.45], scale: 0.68 },
      { file: 'rocks/rocks-sand-b.glb', position: [-3.65, 1.3], scale: 0.36 },
      { file: 'rocks/rocks-c.glb', position: [3.65, -1.15], scale: 0.38 },
      { file: 'vegetation/palm-detailed-bend.glb', position: [-1.85, 0.1], scale: 0.7 },
      { file: 'vegetation/palm-detailed-straight.glb', position: [1.7, 0.65], scale: 0.7 },
      { file: 'vegetation/palm-bend.glb', position: [0.1, 2.35], scale: 0.66 },
    ],
  },
  {
    name: 'mixed',
    scale: [1.8, 2.25],
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [-1.9, 0], scale: 0.84 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [1.7, 0.3], scale: 0.98 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [0.25, 2.25], scale: 0.68 },
      { file: 'rocks/rocks-b.glb', position: [-3.35, -1], scale: 0.37 },
      { file: 'rocks/rocks-sand-c.glb', position: [3.15, 1.4], scale: 0.39 },
      { file: 'vegetation/palm-straight.glb', position: [-1.75, 0.1], scale: 0.68 },
      { file: 'vegetation/palm-detailed-bend.glb', position: [1.65, 0.35], scale: 0.68 },
    ],
  },
  {
    name: 'outcrop',
    scale: [1.45, 1.85],
    pieces: [
      { file: 'vegetation/patch-grass-foliage.glb', position: [-0.8, 0.2], scale: 0.9 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [1.35, -0.15], scale: 0.74 },
      { file: 'rocks/rocks-a.glb', position: [-2.85, -0.8], scale: 0.45 },
      { file: 'rocks/rocks-sand-c.glb', position: [2.85, 0.95], scale: 0.43 },
      { file: 'rocks/rocks-b.glb', position: [0.1, 2.75], scale: 0.36 },
      { file: 'vegetation/palm-bend.glb', position: [0.7, 0], scale: 0.66 },
    ],
  },
]

const LUSH_VARIANT = ISLAND_VARIANTS.find(({ name }) => name === 'lush')
const START_ISLAND = {
  ...ISLAND_VARIANTS.find(({ name }) => name === 'sandbar'),
  name: 'start-sandbar',
  scale: [2.4, 2.8],
}
const LARGE_ISLAND = {
  ...LUSH_VARIANT,
  name: 'large-lush',
  scale: [3.05, 3.35],
  pieces: [
    ...LUSH_VARIANT.pieces,
    { file: 'vegetation/patch-grass-foliage.glb', position: [-3.15, -1.6], scale: 0.72 },
    { file: 'vegetation/patch-sand-foliage.glb', position: [3.1, -1.3], scale: 0.62 },
    { file: 'rocks/rocks-sand-a.glb', position: [0, -3.35], scale: 0.32 },
    { file: 'vegetation/palm-straight.glb', position: [0.1, -2.2], scale: 0.62 },
  ],
}

const ISLAND_PLACEMENTS = [
  { x: 142, z: -23 },
  { x: 122, z: 30 },
  { x: 66, z: 87 },
  { x: 33, z: 126 },
  { x: -94, z: 104 },
  { x: -57, z: 56 },
  { x: -166, z: 3 },
  { x: -112, z: -92 },
  { x: -48, z: -121 },
  { x: 19, z: -92 },
  { x: 65, z: -155 },
  { x: 0, z: -175 },
  { x: -250, z: -40 },
  { x: -100, z: 210 },
  { x: 210, z: 250 },
  { x: 320, z: 0 },
  { x: 0, z: -340 },
  { x: -330, z: -200 },
  { x: 0, z: 300 },
  { x: -100, z: -180 },
  { x: -185, z: -250 },
  { x: -290, z: -285 },
  { x: -345, z: -35 },
  { x: -90, z: -35, scale: [0.85, 1.05] },
]

const LARGE_ISLAND_PLACEMENT = { x: 100, z: -68 }
const START_ISLAND_PLACEMENT = { x: 0, z: 42 }

const STRUCTURE_PLATFORM_FILE = 'structures/platform.glb'
const EXISTING_STRUCTURE_LAYOUTS = {
  sandbar: { file: 'structures/structure-roof.glb', position: [0, 2.7], scale: 0.58 },
  mixed: { file: 'structures/structure.glb', position: [0.25, 2.25], scale: 0.58 },
}
const STRUCTURE_ISLANDS = [
  {
    name: 'structure-outpost',
    center: { x: -275, z: 275 },
    scale: [2.7, 3],
    structure: { file: 'structures/structure-roof.glb', position: [0, 0], scale: 0.68 },
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [0, 0], scale: 1.1 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [-3.6, 1.4], scale: 0.82 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [3.6, -1.3], scale: 0.76 },
      { file: 'rocks/rocks-sand-a.glb', position: [-5.4, -2.8], scale: 0.42 },
      { file: 'rocks/rocks-c.glb', position: [5.4, 2.6], scale: 0.42 },
      { file: 'vegetation/palm-straight.glb', position: [-4, -3.1], scale: 0.58 },
      { file: 'vegetation/palm-bend.glb', position: [4, 3.1], scale: 0.56 },
    ],
  },
  {
    name: 'structure-platform',
    center: { x: 285, z: -280 },
    scale: [2.65, 2.95],
    structure: { file: 'structures/structure.glb', position: [0, 0], scale: 0.7 },
    pieces: [
      { file: 'vegetation/patch-sand-foliage.glb', position: [0, 0], scale: 1.08 },
      { file: 'vegetation/patch-grass-foliage.glb', position: [-3.7, -1.2], scale: 0.78 },
      { file: 'vegetation/patch-sand-foliage.glb', position: [3.7, 1.1], scale: 0.74 },
      { file: 'rocks/rocks-sand-b.glb', position: [-5.5, 2.7], scale: 0.42 },
      { file: 'rocks/rocks-b.glb', position: [5.4, -2.6], scale: 0.4 },
      { file: 'vegetation/palm-bend.glb', position: [-4.1, 3.1], scale: 0.56 },
      { file: 'vegetation/palm-straight.glb', position: [4, -3.2], scale: 0.58 },
    ],
  },
]

const BARREL_MODEL_FILE = 'misc/barrel.glb'
const BARREL_ISLAND_INDICES = new Set([0, 2, 5, 8, 10, 12, 15, 17, 19, 21])
const ISLAND_BARREL_POSITIONS = {
  sandbar: [[0.4, 3.5], [-0.2, 2.2]],
  rocky: [[-1.25, 0.9], [0, -1.4]],
  lush: [[0.2, -1], [0.5, 1.4]],
  mixed: [[0.25, 2.9], [-0.3, -1]],
  outcrop: [[-0.8, 1], [1.6, -0.8]],
}

const OCEAN_ROCK_PLACEMENTS = [
  { file: 'rocks/rocks-sand-a.glb', position: [34, -42], scale: 1.7 },
  { file: 'rocks/rocks-b.glb', position: [47, -51], scale: 1.55 },
  { file: 'rocks/rocks-sand-b.glb', position: [-40, -48], scale: 1.75 },
  { file: 'rocks/rocks-c.glb', position: [-54, -37], scale: 1.6 },
  { file: 'rocks/rocks-sand-c.glb', position: [0, 52], scale: 1.75 },
  { file: 'rocks/rocks-a.glb', position: [15, 68], scale: 1.6 },
  { file: 'rocks/rocks-sand-a.glb', position: [65, -5], scale: 1.65 },
  { file: 'rocks/rocks-sand-b.glb', position: [-80, 15], scale: 1.7 },
  { file: 'rocks/rocks-sand-c.glb', position: [-15, 95], scale: 1.7 },
  { file: 'rocks/rocks-b.glb', position: [-25, 113], scale: 1.6 },
  { file: 'rocks/rocks-a.glb', position: [174, -86], scale: 1.9 },
  { file: 'rocks/rocks-b.glb', position: [190, -80], scale: 1.65 },
  { file: 'rocks/rocks-c.glb', position: [161, -69], scale: 1.7 },
  { file: 'rocks/rocks-a.glb', position: [188, 34], scale: 1.9 },
  { file: 'rocks/rocks-b.glb', position: [207, 47], scale: 1.6 },
  { file: 'rocks/rocks-c.glb', position: [4, 165], scale: 1.8 },
  { file: 'rocks/rocks-a.glb', position: [-15, 180], scale: 1.65 },
  { file: 'rocks/rocks-b.glb', position: [-170, 72], scale: 1.8 },
  { file: 'rocks/rocks-c.glb', position: [-151, 91], scale: 1.6 },
  { file: 'rocks/rocks-a.glb', position: [-176, -76], scale: 1.8 },
  { file: 'rocks/rocks-b.glb', position: [142, -207], scale: 1.75 },
  { file: 'rocks/rocks-c.glb', position: [199, -48], scale: 1.7 },
]

const SHIP_CLEARANCE_ZONES = [
  { x: -190, z: -165, radius: 32 },
  { x: 0, z: -245, radius: 32 },
  { x: 190, z: -165, radius: 32 },
  { x: -220, z: 120, radius: 32 },
  { x: 145, z: -120, radius: 32 },
  { x: 220, z: 120, radius: 32 },
]

const OCEAN_ROCK_SUBMERGENCE = 0.5
const OCEAN_ROCK_CLEARANCE = 12
const START_CLEARANCE = 32

const MODEL_FILES = [
  ...new Set([
    ...[...ISLAND_VARIANTS, LARGE_ISLAND]
      .flatMap((island) => island.pieces.map((piece) => piece.file)),
    ...STRUCTURE_ISLANDS.flatMap((island) => island.pieces.map((piece) => piece.file)),
    STRUCTURE_PLATFORM_FILE,
    ...Object.values(EXISTING_STRUCTURE_LAYOUTS).map(({ file }) => file),
    ...STRUCTURE_ISLANDS.map(({ structure }) => structure.file),
    BARREL_MODEL_FILE,
  ]),
]

function randomBetween(min, max) {
  return min + Math.random() * (max - min)
}

function convexHull(points) {
  const sorted = [...points]
    .sort((first, second) => first.x - second.x || first.z - second.z)
    .filter((point, index, all) => (
      index === 0
      || Math.abs(point.x - all[index - 1].x) > 1e-5
      || Math.abs(point.z - all[index - 1].z) > 1e-5
    ))
  if (sorted.length < 3) return sorted

  const cross = (origin, first, second) => (
    (first.x - origin.x) * (second.z - origin.z)
      - (first.z - origin.z) * (second.x - origin.x)
  )
  const lower = []
  for (const point of sorted) {
    while (lower.length >= 2 && cross(lower.at(-2), lower.at(-1), point) <= 0) {
      lower.pop()
    }
    lower.push(point)
  }

  const upper = []
  for (const point of [...sorted].reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2), upper.at(-1), point) <= 0) {
      upper.pop()
    }
    upper.push(point)
  }

  lower.pop()
  upper.pop()
  return lower.concat(upper)
}

function getHorizontalConvexHull(model) {
  const points = []
  const point = new THREE.Vector3()
  model.updateMatrixWorld(true)
  model.traverse((source) => {
    if (!source.isMesh) return
    const positions = source.geometry.getAttribute('position')
    for (let index = 0; index < positions.count; index += 1) {
      point.fromBufferAttribute(positions, index).applyMatrix4(source.matrixWorld)
      points.push({ x: point.x, z: point.z })
    }
  })
  return convexHull(points)
}

function getBaseContours(model) {
  model.updateMatrixWorld(true)
  const edgeMap = new Map()
  const pointMap = new Map()
  const precision = 10000
  const keyFor = (point) => (
    `${Math.round(point.x * precision)}:${Math.round(point.z * precision)}`
  )

  const addEdge = (first, second) => {
    const firstKey = keyFor(first)
    const secondKey = keyFor(second)
    const edgeKey = firstKey < secondKey
      ? `${firstKey}|${secondKey}`
      : `${secondKey}|${firstKey}`
    const edge = edgeMap.get(edgeKey)
    pointMap.set(firstKey, { x: first.x, z: first.z })
    pointMap.set(secondKey, { x: second.x, z: second.z })

    if (edge) {
      edge.count += 1
      return
    }

    edgeMap.set(edgeKey, {
      aKey: firstKey,
      bKey: secondKey,
      count: 1,
    })
  }

  const trianglePoints = [
    new THREE.Vector3(),
    new THREE.Vector3(),
    new THREE.Vector3(),
  ]

  model.traverse((source) => {
    if (!source.isMesh) return

    const geometry = source.geometry
    const positions = geometry.getAttribute('position')
    const indices = geometry.index?.array
    const indexCount = indices?.length ?? positions.count
    const meshBounds = new THREE.Box3().setFromObject(source)

    for (let index = 0; index + 2 < indexCount; index += 3) {
      for (let vertex = 0; vertex < 3; vertex += 1) {
        const sourceIndex = indices ? indices[index + vertex] : index + vertex
        trianglePoints[vertex]
          .fromBufferAttribute(positions, sourceIndex)
          .applyMatrix4(source.matrixWorld)
      }

      if (trianglePoints.some((point) => (
        Math.abs(point.y - meshBounds.min.y) > 1e-4
      ))) continue

      addEdge(trianglePoints[0], trianglePoints[1])
      addEdge(trianglePoints[1], trianglePoints[2])
      addEdge(trianglePoints[2], trianglePoints[0])
    }
  })

  const boundaryEdges = [...edgeMap.values()].filter(({ count }) => count === 1)
  const adjacentEdges = new Map()
  for (const [index, edge] of boundaryEdges.entries()) {
    for (const key of [edge.aKey, edge.bKey]) {
      const adjacent = adjacentEdges.get(key) ?? []
      adjacent.push(index)
      adjacentEdges.set(key, adjacent)
    }
  }

  const unvisited = new Set(boundaryEdges.map((_, index) => index))
  const contours = []
  while (unvisited.size > 0) {
    const firstIndex = unvisited.values().next().value
    const firstEdge = boundaryEdges[firstIndex]
    const startKey = firstEdge.aKey
    let currentKey = firstEdge.bKey
    const contour = [pointMap.get(startKey)]
    unvisited.delete(firstIndex)

    while (currentKey !== startKey && contour.length <= boundaryEdges.length) {
      contour.push(pointMap.get(currentKey))
      const nextIndex = adjacentEdges
        .get(currentKey)
        ?.find((edgeIndex) => unvisited.has(edgeIndex))
      if (nextIndex === undefined) break

      unvisited.delete(nextIndex)
      const nextEdge = boundaryEdges[nextIndex]
      currentKey = nextEdge.aKey === currentKey
        ? nextEdge.bKey
        : nextEdge.aKey
    }

    if (currentKey !== startKey || contour.length < 3) continue

    const signedArea = contour.reduce((area, point, index) => {
      const next = contour[(index + 1) % contour.length]
      return area + point.x * next.z - next.x * point.z
    }, 0)
    if (signedArea < 0) contour.reverse()
    contours.push(contour)
  }

  return contours
}

function getIslandVariants() {
  const remaining = [...ISLAND_VARIANTS]
  const selected = []

  while (selected.length < ISLAND_PLACEMENTS.length) {
    if (remaining.length === 0) remaining.push(...ISLAND_VARIANTS)
    const lastName = selected.at(-1)?.name
    let candidates = remaining
      .map((island, index) => ({ island, index }))
      .filter(({ island }) => island.name !== lastName)
    if (candidates.length === 0) {
      candidates = remaining.map((island, index) => ({ island, index }))
    }
    const choice = candidates[Math.floor(Math.random() * candidates.length)]
    selected.push(remaining.splice(choice.index, 1)[0])
  }

  return selected
}

function addInstances(model, instances, scene, sceneObjects, up) {
  model.updateMatrixWorld(true)
  const bounds = new THREE.Box3().setFromObject(model)
  const position = new THREE.Vector3()
  const scale = new THREE.Vector3()
  const rotation = new THREE.Quaternion()
  const instanceTransform = new THREE.Matrix4()

  model.traverse((source) => {
    if (!source.isMesh) return

    const batch = new THREE.InstancedMesh(
      source.geometry,
      source.material,
      instances.length,
    )
    batch.castShadow = true
    batch.receiveShadow = true

    for (const [index, instance] of instances.entries()) {
      const [x, z] = instance.position
      const bottomOffset = instance.bottomOffset ?? STATIC_CLEARANCE
      const y = MAX_WAVE_HEIGHT + bottomOffset
        - bounds.min.y * instance.scale
      position.set(x, y, z)
      scale.setScalar(instance.scale)
      rotation.setFromAxisAngle(up, instance.rotation)
      instanceTransform
        .compose(position, rotation, scale)
        .multiply(source.matrixWorld)
      batch.setMatrixAt(index, instanceTransform)
    }

    batch.instanceMatrix.needsUpdate = true
    batch.computeBoundingBox()
    batch.computeBoundingSphere()
    scene.add(batch)
    sceneObjects.push(batch)
  })
}

function transformHull(hull, position, scale, rotation) {
  const cosine = Math.cos(rotation)
  const sine = Math.sin(rotation)
  return hull.map((point) => ({
    x: position[0] + (point.x * cosine + point.z * sine) * scale,
    z: position[1] + (-point.x * sine + point.z * cosine) * scale,
  }))
}

function sampleGroundHeight(surface, x, z, raycaster, origin, down) {
  const bounds = new THREE.Box3().setFromObject(surface.model)
  const instance = new THREE.Group()
  instance.position.set(
    surface.position[0],
    MAX_WAVE_HEIGHT + STATIC_CLEARANCE - bounds.min.y * surface.scale,
    surface.position[1],
  )
  instance.rotation.y = surface.rotation
  instance.scale.setScalar(surface.scale)
  instance.add(surface.model.clone(true))
  instance.updateMatrixWorld(true)

  origin.set(x, instance.position.y + 10, z)
  raycaster.set(origin, down)
  return raycaster.intersectObject(instance, true)[0]?.point.y ?? null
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

function segmentsIntersect(firstStart, firstEnd, secondStart, secondEnd) {
  const cross = (origin, first, second) => (
    (first.x - origin.x) * (second.z - origin.z)
      - (first.z - origin.z) * (second.x - origin.x)
  )
  const onSegment = (start, point, end) => (
    point.x >= Math.min(start.x, end.x) - 1e-8
    && point.x <= Math.max(start.x, end.x) + 1e-8
    && point.z >= Math.min(start.z, end.z) - 1e-8
    && point.z <= Math.max(start.z, end.z) + 1e-8
  )
  const firstSide = cross(firstStart, firstEnd, secondStart)
  const secondSide = cross(firstStart, firstEnd, secondEnd)
  const thirdSide = cross(secondStart, secondEnd, firstStart)
  const fourthSide = cross(secondStart, secondEnd, firstEnd)
  if (Math.abs(firstSide) <= 1e-8 && onSegment(firstStart, secondStart, firstEnd)) return true
  if (Math.abs(secondSide) <= 1e-8 && onSegment(firstStart, secondEnd, firstEnd)) return true
  if (Math.abs(thirdSide) <= 1e-8 && onSegment(secondStart, firstStart, secondEnd)) return true
  if (Math.abs(fourthSide) <= 1e-8 && onSegment(secondStart, firstEnd, secondEnd)) return true
  return (
    (firstSide > 0 && secondSide < 0 || firstSide < 0 && secondSide > 0)
    && (thirdSide > 0 && fourthSide < 0 || thirdSide < 0 && fourthSide > 0)
  )
}

function polygonsWithinDistance(first, second, clearance) {
  if (
    isPointInsidePolygon(first[0], second)
    || isPointInsidePolygon(second[0], first)
  ) return true

  const clearanceSquared = clearance * clearance
  for (let firstIndex = 0; firstIndex < first.length; firstIndex += 1) {
    const firstStart = first[firstIndex]
    const firstEnd = first[(firstIndex + 1) % first.length]
    for (let secondIndex = 0; secondIndex < second.length; secondIndex += 1) {
      const secondStart = second[secondIndex]
      const secondEnd = second[(secondIndex + 1) % second.length]
      if (segmentsIntersect(firstStart, firstEnd, secondStart, secondEnd)) return true
      if (
        pointSegmentDistanceSquared(firstStart, secondStart, secondEnd) <= clearanceSquared
        || pointSegmentDistanceSquared(secondStart, firstStart, firstEnd) <= clearanceSquared
      ) return true
    }
  }
  return false
}

function addCollider(vertices, colliders, debugObjects, debugVisible) {
  if (vertices.length < 3) return
  const bounds = vertices.reduce((result, point) => ({
    minX: Math.min(result.minX, point.x),
    maxX: Math.max(result.maxX, point.x),
    minZ: Math.min(result.minZ, point.z),
    maxZ: Math.max(result.maxZ, point.z),
  }), {
    minX: Infinity,
    maxX: -Infinity,
    minZ: Infinity,
    maxZ: -Infinity,
  })
  colliders.push({ type: 'polygon', vertices, ...bounds })

  const points = vertices.map(({ x, z }) => (
    new THREE.Vector3(x, MAX_WAVE_HEIGHT + STATIC_CLEARANCE + 0.55, z)
  ))
  points.push(points[0].clone())
  const line = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints(points),
    new THREE.LineBasicMaterial({ color: 0xff493d, depthTest: false }),
  )
  line.renderOrder = 10
  line.frustumCulled = false
  line.visible = debugVisible
  debugObjects.push(line)
}

function offsetPolygon(vertices, distance) {
  return vertices.map((vertex, index) => {
    const previous = vertices[(index + vertices.length - 1) % vertices.length]
    const next = vertices[(index + 1) % vertices.length]
    const previousEdge = { x: vertex.x - previous.x, z: vertex.z - previous.z }
    const nextEdge = { x: next.x - vertex.x, z: next.z - vertex.z }
    const previousLength = Math.hypot(previousEdge.x, previousEdge.z)
    const nextLength = Math.hypot(nextEdge.x, nextEdge.z)
    const previousNormal = {
      x: previousEdge.z / previousLength,
      z: -previousEdge.x / previousLength,
    }
    const nextNormal = {
      x: nextEdge.z / nextLength,
      z: -nextEdge.x / nextLength,
    }
    const miterX = previousNormal.x + nextNormal.x
    const miterZ = previousNormal.z + nextNormal.z
    const miterLength = Math.hypot(miterX, miterZ)
    const directionX = miterX / miterLength
    const directionZ = miterZ / miterLength
    const projection = Math.max(
      directionX * nextNormal.x + directionZ * nextNormal.z,
      0.25,
    )
    const offset = Math.min(distance / projection, distance * 4)

    return {
      x: vertex.x + directionX * offset,
      z: vertex.z + directionZ * offset,
    }
  })
}

function addIslandShoreline(
  instances,
  scene,
  material,
  shorelineObjects,
) {
  const positions = []
  const indices = []

  for (const { contours, position, scale, rotation } of instances) {
    for (const contour of contours) {
      const vertices = transformHull(contour, position, scale, rotation)
      const outerVertices = offsetPolygon(vertices, SHORELINE_WIDTH)
      const start = positions.length / 3

      for (const [index, vertex] of vertices.entries()) {
        const outer = outerVertices[index]
        positions.push(
          vertex.x, SHORELINE_HEIGHT, vertex.z,
          outer.x, SHORELINE_HEIGHT, outer.z,
        )
      }

      for (let index = 0; index < vertices.length; index += 1) {
        const next = (index + 1) % vertices.length
        const inner = start + index * 2
        const outer = inner + 1
        const nextInner = start + next * 2
        const nextOuter = nextInner + 1
        indices.push(inner, nextInner, nextOuter, inner, nextOuter, outer)
      }
    }
  }

  if (positions.length === 0) return

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setIndex(indices)
  const shoreline = new THREE.Mesh(geometry, material)
  shoreline.renderOrder = 1
  shoreline.frustumCulled = false
  scene.add(shoreline)
  shorelineObjects.push(shoreline)
}

export default defineComponent({
  name: 'IslandLoader',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
  },
  emits: ['error'],
  setup(props, { emit }) {
    const { runtime } = props
    const up = new THREE.Vector3(0, 1, 0)
    const groundRaycaster = new THREE.Raycaster()
    const groundRayOrigin = new THREE.Vector3()
    const groundRayDirection = new THREE.Vector3(0, -1, 0)
    let debugObjects = []

    watch(
      () => runtime.showIslandColliders.value,
      (visible) => {
        for (const object of debugObjects) object.visible = visible
      },
    )

    watch(
      () => runtime.scene.value,
      async (scene, _, onCleanup) => {
        if (!scene) return

        let cancelled = false
        const sceneObjects = []
        debugObjects = []
        const shorelineObjects = []
        const shorelineMaterial = new THREE.MeshBasicMaterial({
          color: 0xe9fcff,
          transparent: true,
          opacity: 0.68,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        })
        const sourceModels = []
        const islandColliders = []
        const disposeIslands = () => {
          if (runtime.islandColliders.value === islandColliders) {
            runtime.islandColliders.value = []
          }
          for (const object of sceneObjects.splice(0)) scene.remove(object)
          for (const shoreline of shorelineObjects.splice(0)) {
            scene.remove(shoreline)
            shoreline.geometry.dispose()
          }
          shorelineMaterial.dispose()
          for (const object of debugObjects.splice(0)) {
            scene.remove(object)
            object.geometry.dispose()
            object.material.dispose()
          }
          for (const model of sourceModels.splice(0)) disposeModel(model)
        }

        onCleanup(() => {
          cancelled = true
          disposeIslands()
        })

        const manager = new THREE.LoadingManager()
        manager.setURLModifier((url) => url.replace('/Textures/', '/textures/'))
        const loader = new GLTFLoader(manager)

        try {
          const results = await Promise.allSettled(
            MODEL_FILES.map(async (file) => ({
              file,
              model: (await loader.loadAsync(
                publicAsset(`models/props/${file}`),
              )).scene,
            })),
          )
          const loaded = results
            .filter((result) => result.status === 'fulfilled')
            .map((result) => result.value)

          if (cancelled || runtime.disposed.value) {
            for (const { model } of loaded) disposeModel(model)
            return
          }

          sourceModels.push(...loaded.map(({ model }) => model))
          const failed = results.find((result) => result.status === 'rejected')
          if (failed) throw failed.reason

          const models = new Map(loaded.map(({ file, model }) => [file, model]))
          for (const model of models.values()) applyToonMaterial(model)
          const hulls = new Map(
            loaded.map(({ file, model }) => [file, getHorizontalConvexHull(model)]),
          )
          const baseContours = new Map(
            loaded
              .filter(({ file }) => file.startsWith('vegetation/patch-'))
              .map(({ file, model }) => [file, getBaseContours(model)]),
          )
          const instancesByFile = new Map(
            [...models.keys()].map((file) => [file, []]),
          )

          const placedIslands = getIslandVariants().map((island, index) => {
            const placement = ISLAND_PLACEMENTS[index]
            return {
              island: placement.scale
                ? { ...island, scale: placement.scale }
                : island,
              center: scalePropPosition(placement.x, placement.z),
            }
          })
          placedIslands.push({
            island: START_ISLAND,
            center: START_ISLAND_PLACEMENT,
          })
          placedIslands.push({
            island: LARGE_ISLAND,
            center: scalePropPosition(
              LARGE_ISLAND_PLACEMENT.x,
              LARGE_ISLAND_PLACEMENT.z,
            ),
          })
          for (const { center, ...island } of STRUCTURE_ISLANDS) {
            placedIslands.push({
              island,
              center: scalePropPosition(center.x, center.z),
            })
          }

          for (const [islandIndex, { island, center }] of placedIslands.entries()) {
            const islandScale = randomBetween(island.scale[0], island.scale[1])
            const islandRotation = randomBetween(-Math.PI, Math.PI)
            const cosine = Math.cos(islandRotation)
            const sine = Math.sin(islandRotation)
            const basePoints = []
            const baseSurfaces = []
            const shorelineInstances = []
            const obstacleHulls = []
            const rockHulls = []
            const treeClearances = []

            for (const piece of island.pieces) {
              const [localX, localZ] = piece.position
              const localScale = islandScale * piece.scale * randomBetween(0.9, 1.1)
              const position = [
                center.x + (localX * cosine + localZ * sine) * islandScale,
                center.z + (-localX * sine + localZ * cosine) * islandScale,
              ]
              const rotation = islandRotation
                + randomBetween(-0.2, 0.2)
              const hull = hulls.get(piece.file)
              if (piece.file.startsWith('vegetation/patch-')) {
                const worldHull = transformHull(hull, position, localScale, rotation)
                basePoints.push(...worldHull)
                shorelineInstances.push({
                  contours: baseContours.get(piece.file),
                  position,
                  scale: localScale,
                  rotation,
                })
                baseSurfaces.push({
                  vertices: worldHull,
                  model: models.get(piece.file),
                  position,
                  scale: localScale,
                  rotation,
                })
              } else if (piece.file.startsWith('rocks/')) {
                const worldHull = transformHull(hull, position, localScale, rotation)
                obstacleHulls.push(worldHull)
                rockHulls.push(worldHull)
              } else if (piece.file.startsWith('vegetation/palm-')) {
                treeClearances.push({
                  x: position[0],
                  z: position[1],
                  radius: localScale * 0.45,
                })
              }
              instancesByFile.get(piece.file).push({
                position,
                scale: localScale,
                rotation,
              })
            }

            if (BARREL_ISLAND_INDICES.has(islandIndex)) {
              for (const [localX, localZ] of ISLAND_BARREL_POSITIONS[island.name] ?? []) {
                const position = [
                  center.x + (localX * cosine + localZ * sine) * islandScale,
                  center.z + (-localX * sine + localZ * cosine) * islandScale,
                ]
                const scale = 0.55 * randomBetween(0.9, 1.1)
                const rotation = randomBetween(-Math.PI, Math.PI)
                const hull = transformHull(
                  hulls.get(BARREL_MODEL_FILE),
                  position,
                  scale,
                  rotation,
                )
                const support = baseSurfaces.find((surface) => (
                  hull.every((point) => isPointInsidePolygon(point, surface.vertices))
                ))
                if (
                  !support
                  || obstacleHulls.some((obstacle) => polygonsWithinDistance(hull, obstacle, 0.25))
                ) continue

                const groundY = sampleGroundHeight(
                  support,
                  position[0],
                  position[1],
                  groundRaycaster,
                  groundRayOrigin,
                  groundRayDirection,
                )
                if (groundY === null) continue

                instancesByFile.get(BARREL_MODEL_FILE).push({
                  position,
                  scale,
                  rotation,
                  bottomOffset: groundY - MAX_WAVE_HEIGHT,
                })
                obstacleHulls.push(hull)
                break
              }
            }

            const structureLayout = island.structure ?? EXISTING_STRUCTURE_LAYOUTS[island.name]
            if (structureLayout) {
              const [localX, localZ] = structureLayout.position
              const position = [
                center.x + (localX * cosine + localZ * sine) * islandScale,
                center.z + (-localX * sine + localZ * cosine) * islandScale,
              ]
              const scale = structureLayout.scale * islandScale
              const rotation = islandRotation + randomBetween(-0.12, 0.12)
              const platformHull = transformHull(
                hulls.get(STRUCTURE_PLATFORM_FILE),
                position,
                scale,
                rotation,
              )
              const structureHull = transformHull(
                hulls.get(structureLayout.file),
                position,
                scale,
                rotation,
              )
              const assemblyHull = convexHull([...platformHull, ...structureHull])
              const support = baseSurfaces.find((surface) => (
                assemblyHull.every((point) => isPointInsidePolygon(point, surface.vertices))
              ))
              const structureRadius = Math.max(
                ...assemblyHull.map((point) => Math.hypot(
                  point.x - position[0],
                  point.z - position[1],
                )),
              )
              const overlapsTree = treeClearances.some((tree) => (
                Math.hypot(position[0] - tree.x, position[1] - tree.z)
                  < structureRadius + tree.radius + 0.25
              ))
              if (
                support
                && !overlapsTree
                && !obstacleHulls.some((obstacle) => (
                  polygonsWithinDistance(assemblyHull, obstacle, 0.35)
                ))
              ) {
                const groundY = sampleGroundHeight(
                  support,
                  position[0],
                  position[1],
                  groundRaycaster,
                  groundRayOrigin,
                  groundRayDirection,
                )
                if (groundY !== null) {
                  const platformBounds = new THREE.Box3().setFromObject(
                    models.get(STRUCTURE_PLATFORM_FILE),
                  )
                  instancesByFile.get(STRUCTURE_PLATFORM_FILE).push({
                    position,
                    scale,
                    rotation,
                    bottomOffset: groundY - MAX_WAVE_HEIGHT,
                  })
                  instancesByFile.get(structureLayout.file).push({
                    position,
                    scale,
                    rotation,
                    bottomOffset: groundY
                      + (platformBounds.max.y - platformBounds.min.y) * scale
                      - MAX_WAVE_HEIGHT,
                  })
                }
              }
            }

            const islandHull = convexHull(basePoints)
            addIslandShoreline(
              shorelineInstances,
              scene,
              shorelineMaterial,
              shorelineObjects,
            )
            addCollider(
              islandHull,
              islandColliders,
              debugObjects,
              runtime.showIslandColliders.value,
            )
            for (const hull of rockHulls) {
              addCollider(
                hull,
                islandColliders,
                debugObjects,
                runtime.showIslandColliders.value,
              )
            }
          }

          const islandColliderCount = islandColliders.length
          const shipHulls = SHIP_CLEARANCE_ZONES.map(({ x, z, radius }) => {
            const center = scalePropPosition(x, z)
            return Array.from({ length: 16 }, (_, index) => {
              const angle = (index / 16) * Math.PI * 2
              return {
                x: center.x + Math.cos(angle) * radius,
                z: center.z + Math.sin(angle) * radius,
              }
            })
          })
          for (const rock of OCEAN_ROCK_PLACEMENTS) {
            const scaledPosition = scalePropPosition(
              rock.position[0],
              rock.position[1],
            )
            const position = [scaledPosition.x, scaledPosition.z]
            const scale = rock.scale * randomBetween(0.9, 1.1)
            const rotation = randomBetween(-Math.PI, Math.PI)
            const hull = transformHull(
              hulls.get(rock.file),
              position,
              scale,
              rotation,
            )
            if (hull.length < 3) {
              throw new Error(`Unable to build a collision hull for ${rock.file}.`)
            }
            const isNearStart = Math.hypot(position[0], position[1] + 10)
              < START_CLEARANCE
            const overlapsIsland = islandColliders.slice(0, islandColliderCount).some((collider) => (
              collider.type === 'polygon'
              && polygonsWithinDistance(hull, collider.vertices, OCEAN_ROCK_CLEARANCE)
            ))
            const overlapsRock = islandColliders.slice(islandColliderCount).some((collider) => (
              polygonsWithinDistance(hull, collider.vertices, 2)
            ))
            const overlapsShip = shipHulls.some((shipHull) => (
              polygonsWithinDistance(hull, shipHull, OCEAN_ROCK_CLEARANCE)
            ))
            if (isNearStart || overlapsIsland || overlapsRock || overlapsShip) continue

            instancesByFile.get(rock.file).push({
              position,
              scale,
              rotation,
              bottomOffset: -OCEAN_ROCK_SUBMERGENCE,
            })
            addCollider(
              hull,
              islandColliders,
              debugObjects,
              runtime.showIslandColliders.value,
            )
          }

          for (const [file, instances] of instancesByFile) {
            addInstances(models.get(file), instances, scene, sceneObjects, up)
          }
          for (const object of debugObjects) scene.add(object)
          runtime.islandColliders.value = islandColliders
        } catch (error) {
          disposeIslands()
          if (!cancelled && !runtime.disposed.value) emit('error', error)
        }
      },
      { immediate: true },
    )

    return () => null
  },
})
