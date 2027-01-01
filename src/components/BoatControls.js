import { defineComponent, onMounted, onUnmounted } from 'vue'
import * as THREE from 'three/webgpu'

export default defineComponent({
  name: 'BoatControls',
  props: {
    runtime: {
      type: Object,
      required: true,
    },
    enabled: {
      type: Boolean,
      default: true,
    },
  },
  setup(props) {
    const { runtime } = props
    const pressedKeys = new Set()
    const controlKeys = new Set([
      'z', 'w', 's', 'q', 'd',
      'arrowup', 'arrowdown', 'arrowleft', 'arrowright',
    ])
    const boatForward = new THREE.Vector3()
    const collisionDirection = new THREE.Vector3()
    const staticColliderGroups = [runtime.islandColliders, runtime.shipColliders]
    let speed = 0

    const handleKeyDown = (event) => {
      const key = event.key.toLowerCase()
      if (!props.enabled || !controlKeys.has(key)) return
      event.preventDefault()
      pressedKeys.add(key)
      runtime.setEngineInput.value?.(pressedKeys.size > 0)
    }
    const handleKeyUp = (event) => {
      pressedKeys.delete(event.key.toLowerCase())
      runtime.setEngineInput.value?.(pressedKeys.size > 0)
    }
    const clearPressedKeys = () => {
      pressedKeys.clear()
      runtime.setEngineInput.value?.(false)
    }

    const resolvePolygonCollision = (boat, collider, boatRadius) => {
      let inside = true
      let nearestDistanceSquared = Infinity
      let nearestX = 0
      let nearestZ = 0
      let nearestNormalX = 0
      let nearestNormalZ = 0
      const vertices = collider.vertices

      for (let index = 0; index < vertices.length; index += 1) {
        const start = vertices[index]
        const end = vertices[(index + 1) % vertices.length]
        const edgeX = end.x - start.x
        const edgeZ = end.z - start.z
        const edgeLengthSquared = edgeX * edgeX + edgeZ * edgeZ
        const fromStartX = boat.position.x - start.x
        const fromStartZ = boat.position.z - start.z
        if (edgeX * fromStartZ - edgeZ * fromStartX < 0) inside = false

        const projection = THREE.MathUtils.clamp(
          (fromStartX * edgeX + fromStartZ * edgeZ) / edgeLengthSquared,
          0,
          1,
        )
        const pointX = start.x + edgeX * projection
        const pointZ = start.z + edgeZ * projection
        const distanceX = boat.position.x - pointX
        const distanceZ = boat.position.z - pointZ
        const distanceSquared = distanceX * distanceX + distanceZ * distanceZ
        if (distanceSquared >= nearestDistanceSquared) continue

        nearestDistanceSquared = distanceSquared
        nearestX = pointX
        nearestZ = pointZ
        const edgeLength = Math.sqrt(edgeLengthSquared)
        nearestNormalX = edgeZ / edgeLength
        nearestNormalZ = -edgeX / edgeLength
      }

      const distance = Math.sqrt(nearestDistanceSquared)
      if (!inside && distance >= boatRadius) return null

      let normalX = nearestNormalX
      let normalZ = nearestNormalZ
      let penetration = boatRadius - distance
      if (inside) {
        penetration = boatRadius + distance
      } else if (distance > 1e-6) {
        normalX = (boat.position.x - nearestX) / distance
        normalZ = (boat.position.z - nearestZ) / distance
      }

      boat.position.x += normalX * penetration
      boat.position.z += normalZ * penetration
      return { normalX, normalZ }
    }

    const resolveStaticCollisions = (boat) => {
      const boatRadius = boat.userData.collisionRadius ?? 1.5
      for (let pass = 0; pass < 3; pass += 1) {
        let corrected = false
        for (const colliderGroup of staticColliderGroups) {
          for (const collider of colliderGroup.value) {
            if (collider.type === 'polygon') {
              const collision = resolvePolygonCollision(boat, collider, boatRadius)
              if (!collision) continue
              collisionDirection.set(collision.normalX, 0, collision.normalZ)
              const impactDirection = boatForward.x * collisionDirection.x
                + boatForward.z * collisionDirection.z
              if (speed * impactDirection < 0) speed *= 0.35
              corrected = true
              continue
            }

            const dx = boat.position.x - collider.x
            const dz = boat.position.z - collider.z
            const cosine = Math.cos(collider.rotation)
            const sine = Math.sin(collider.rotation)
            let localX = cosine * dx - sine * dz
            let localZ = sine * dx + cosine * dz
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
            let normalX = localX - nearestX
            let normalZ = localZ - nearestZ
            const distanceSquared = normalX * normalX + normalZ * normalZ
            if (distanceSquared >= boatRadius * boatRadius) continue

            let penetration
            if (distanceSquared < 1e-6) {
              const distanceToXEdge = collider.halfWidthX - Math.abs(localX)
              const distanceToZEdge = collider.halfWidthZ - Math.abs(localZ)
              if (distanceToXEdge < distanceToZEdge) {
                normalX = Math.sign(localX) || 1
                normalZ = 0
                penetration = distanceToXEdge + boatRadius
              } else {
                normalX = 0
                normalZ = Math.sign(localZ) || 1
                penetration = distanceToZEdge + boatRadius
              }
            } else {
              const distance = Math.sqrt(distanceSquared)
              normalX /= distance
              normalZ /= distance
              penetration = boatRadius - distance
            }
            localX += normalX * penetration
            localZ += normalZ * penetration
            boat.position.x = collider.x + localX * cosine + localZ * sine
            boat.position.z = collider.z - localX * sine + localZ * cosine
            collisionDirection.set(
              normalX * cosine + normalZ * sine,
              0,
              -normalX * sine + normalZ * cosine,
            )

            const impactDirection = boatForward.x * collisionDirection.x
              + boatForward.z * collisionDirection.z
            if (speed * impactDirection < 0) speed *= 0.35
            corrected = true
          }
        }
        if (!corrected) break
      }
    }

    const updateBoat = (delta, elapsed) => {
      const boat = runtime.boat.value
      if (!boat) {
        runtime.forwardSpeed.value = 0
        return
      }

      const forward = pressedKeys.has('z')
        || pressedKeys.has('w')
        || pressedKeys.has('arrowup')
      const reverse = pressedKeys.has('s') || pressedKeys.has('arrowdown')
      const left = pressedKeys.has('q') || pressedKeys.has('arrowleft')
      const right = pressedKeys.has('d') || pressedKeys.has('arrowright')
      const throttle = Number(forward) - Number(reverse)
      const steering = Number(right) - Number(left)

      speed += throttle * 4 * delta
      if (throttle === 0) speed *= Math.exp(-0.7 * delta)
      speed = THREE.MathUtils.clamp(speed, -3, 8)

      const turningStrength = Math.min(Math.abs(speed) / 2, 1)
      const yawRate = -steering * 0.9 * turningStrength * Math.sign(speed)
      runtime.wakeCurvature.value = speed > 0
        ? THREE.MathUtils.clamp(yawRate / speed, -0.15, 0.15)
        : 0
      boat.rotation.y += yawRate * delta
      boatForward.set(0, 0, -1).applyQuaternion(boat.quaternion)
      boat.position.addScaledVector(boatForward, speed * delta)
      resolveStaticCollisions(boat)
      boat.position.y = -0.45 + Math.sin(elapsed * 1.8) * 0.04
      runtime.forwardSpeed.value = Math.max(speed, 0)
      boat.rotation.z = THREE.MathUtils.damp(
        boat.rotation.z,
        -steering * 0.2 * turningStrength * Math.sign(speed),
        4,
        delta,
      )

      const repositionBottle = runtime.repositionBottle.value
      let nearbyBottle = null
      let nearestBottleDistanceSquared = Infinity
      for (const bottle of runtime.bottles.value) {
        if (!bottle.userData.spawned) continue

        const dx = bottle.position.x - boat.position.x
        const dz = bottle.position.z - boat.position.z
        const distanceSquared = dx * dx + dz * dz
        const collisionDistance = (boat.userData.collisionRadius ?? 1.5)
          + (bottle.userData.collisionRadius ?? 0.25)
        const readDistance = collisionDistance + 1.25

        if (distanceSquared > readDistance ** 2) {
          bottle.userData.readArmed = true
        }

        if (
          bottle.userData.message
          && bottle.userData.readArmed
          && distanceSquared <= readDistance ** 2
          && distanceSquared < nearestBottleDistanceSquared
        ) {
          nearbyBottle = bottle
          nearestBottleDistanceSquared = distanceSquared
        }

        if (!bottle.userData.collisionArmed) {
          if (distanceSquared > (collisionDistance + 1.5) ** 2) {
            bottle.userData.collisionArmed = true
          }
          continue
        }

        if (!repositionBottle || Math.abs(speed) < 0.25 || distanceSquared > collisionDistance ** 2) {
          continue
        }

        collisionDirection.set(dx, 0, dz)
        if (collisionDirection.lengthSq() < 1e-6) {
          collisionDirection.set(0, 0, -1).applyQuaternion(boat.quaternion).setY(0).normalize()
          if (speed < 0) collisionDirection.negate()
        } else {
          collisionDirection.normalize()
        }

        const pushDistance = collisionDistance + 0.5 + Math.abs(speed) * 0.6
        repositionBottle(
          bottle,
          boat.position.x + collisionDirection.x * pushDistance,
          boat.position.z + collisionDirection.z * pushDistance,
          Math.abs(speed),
        )
        bottle.userData.collisionArmed = false
      }
      runtime.onBottleProximity.value?.(
        nearbyBottle,
        nearbyBottle?.userData.message ?? null,
      )

      const repositionBuoy = runtime.repositionBuoy.value
      for (const buoy of runtime.buoys.value) {
        const dx = buoy.position.x - boat.position.x
        const dz = buoy.position.z - boat.position.z
        const distanceSquared = dx * dx + dz * dz
        const collisionDistance = (boat.userData.collisionRadius ?? 1.5)
          + (buoy.userData.collisionRadius ?? 0.5)

        if (
          !repositionBuoy
          || Math.abs(speed) < 0.25
          || distanceSquared >= collisionDistance ** 2
        ) {
          continue
        }

        collisionDirection.set(dx, 0, dz)
        if (collisionDirection.lengthSq() < 1e-6) {
          collisionDirection.set(0, 0, -1)
            .applyQuaternion(boat.quaternion)
            .setY(0)
            .normalize()
          if (speed < 0) collisionDirection.negate()
        } else {
          collisionDirection.normalize()
        }

        const distance = Math.sqrt(distanceSquared)
        const pushDistance = collisionDistance - distance + Math.abs(speed) * delta + 0.1
        repositionBuoy(
          buoy,
          buoy.position.x + collisionDirection.x * pushDistance,
          buoy.position.z + collisionDirection.z * pushDistance,
        )
      }

      const repositionBarrel = runtime.repositionBarrel.value
      for (const barrel of runtime.barrels.value) {
        const dx = barrel.position.x - boat.position.x
        const dz = barrel.position.z - boat.position.z
        const distanceSquared = dx * dx + dz * dz
        const collisionDistance = (boat.userData.collisionRadius ?? 1.5)
          + (barrel.userData.collisionRadius ?? 0.75)

        if (
          !repositionBarrel
          || Math.abs(speed) < 0.25
          || distanceSquared >= collisionDistance ** 2
        ) {
          continue
        }

        collisionDirection.set(dx, 0, dz)
        if (collisionDirection.lengthSq() < 1e-6) {
          collisionDirection.set(0, 0, -1)
            .applyQuaternion(boat.quaternion)
            .setY(0)
            .normalize()
          if (speed < 0) collisionDirection.negate()
        } else {
          collisionDirection.normalize()
        }

        const distance = Math.sqrt(distanceSquared)
        const pushDistance = collisionDistance - distance + Math.abs(speed) * delta + 0.1
        repositionBarrel(
          barrel,
          barrel.position.x + collisionDirection.x * pushDistance,
          barrel.position.z + collisionDirection.z * pushDistance,
        )
      }
    }

    onMounted(() => {
      runtime.updateBoat.value = updateBoat
      window.addEventListener('keydown', handleKeyDown)
      window.addEventListener('keyup', handleKeyUp)
      window.addEventListener('blur', clearPressedKeys)
    })

    onUnmounted(() => {
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', clearPressedKeys)
      pressedKeys.clear()
      runtime.setEngineInput.value?.(false)
      runtime.forwardSpeed.value = 0
      runtime.wakeCurvature.value = 0
      if (runtime.updateBoat.value === updateBoat) runtime.updateBoat.value = null
    })

    return () => null
  },
})
