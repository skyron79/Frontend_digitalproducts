import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { WaterCtx } from './nodes/types';
import { BOAT_RIPPLE } from './nodes/boatRipples';
import { buildWaterMaterial, createTextureRegistry } from './WaterMaterial';
import { applyPreset } from './presets';
import { createWaterUniforms } from './uniforms';
import type { WaterUniforms } from './uniforms';

export interface Ocean {
  mesh: THREE.Mesh;
  update: (
    timeSeconds: number,
    boatPosition?: THREE.Vector3,
    boatWaveStrength?: number,
  ) => void;
  sampleSurface: (x: number, z: number, timeSeconds: number) => OceanSurfaceSample;
  dispose: () => void;
}

export interface OceanSurfaceSample {
  height: number;
  slopeX: number;
  slopeZ: number;
}

function smoothstep(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function smoothstepSlope(edge0: number, edge1: number, x: number) {
  const t = THREE.MathUtils.clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t > 0 && t < 1 ? 6 * t * (1 - t) / (edge1 - edge0) : 0;
}

function sampleGerstnerWave(
  x: number,
  z: number,
  timeSeconds: number,
  length: number,
  height: number,
  speed: number,
  sharpness: number,
  direction: THREE.Vector3,
): OceanSurfaceSample {
  const directionX = direction.x;
  const directionY = direction.y;
  const directionZ = -direction.z;
  const directionLength = Math.max(
    Math.hypot(directionX, directionY, directionZ),
    1e-6,
  );
  const dx = directionX / directionLength;
  const dy = directionY / directionLength;
  const dz = directionZ / directionLength;
  const waveNumber = 6.283185 / Math.max(Math.abs(length), 1e-6);
  const angularSpeed = Math.sqrt(waveNumber * 9.8);
  const phase = (x * dx + z * dz) * waveNumber
    - angularSpeed * timeSeconds * speed;
  const sine = Math.sin(phase);
  const cosine = Math.cos(phase);
  const denominator = waveNumber * height;
  const safeDenominator = Math.abs(denominator) < 1e-6
    ? (denominator < 0 ? -1e-6 : 1e-6)
    : denominator;
  const q = sharpness / safeDenominator;
  const verticalOffset = cosine * height - dy * sine * q * height;
  const slopeScale = -waveNumber * height * sine
    - dy * q * height * waveNumber * cosine;

  return {
    height: verticalOffset,
    slopeX: slopeScale * dx,
    slopeZ: slopeScale * dz,
  };
}

function sampleBoatRipple(
  x: number,
  z: number,
  timeSeconds: number,
  boatPosition: THREE.Vector3,
  strength: number,
): OceanSurfaceSample {
  const offsetX = x - boatPosition.x;
  const offsetZ = z - boatPosition.z;
  const radius = Math.hypot(offsetX, offsetZ);
  const waveNumber = 6.283185 / BOAT_RIPPLE.wavelength;
  const angularSpeed = waveNumber * BOAT_RIPPLE.propagationSpeed;
  const phase = radius * waveNumber - timeSeconds * angularSpeed;
  const innerFade = smoothstep(
    BOAT_RIPPLE.innerRadius,
    BOAT_RIPPLE.innerFadeRadius,
    radius,
  );
  const outerFade = 1 - smoothstep(
    BOAT_RIPPLE.outerRadius,
    BOAT_RIPPLE.outerFadeRadius,
    radius,
  );
  const envelope = innerFade * outerFade;
  const envelopeSlope = smoothstepSlope(
    BOAT_RIPPLE.innerRadius,
    BOAT_RIPPLE.innerFadeRadius,
    radius,
  ) * outerFade - innerFade * smoothstepSlope(
    BOAT_RIPPLE.outerRadius,
    BOAT_RIPPLE.outerFadeRadius,
    radius,
  );
  const amplitude = BOAT_RIPPLE.amplitude * strength;
  const sine = Math.sin(phase);
  const radialSlope = amplitude * (
    waveNumber * Math.cos(phase) * envelope + sine * envelopeSlope
  );
  const safeRadius = Math.max(radius, 1e-5);

  return {
    height: amplitude * sine * envelope,
    slopeX: radialSlope * offsetX / safeRadius,
    slopeZ: radialSlope * offsetZ / safeRadius,
  };
}

function sampleSurface(
  uniforms: WaterUniforms,
  boatPosition: THREE.Vector3,
  boatWaveStrength: number,
  x: number,
  z: number,
  timeSeconds: number,
): OceanSurfaceSample {
  const firstWave = sampleGerstnerWave(
    x,
    z,
    timeSeconds,
    uniforms.Wave1_Length.value,
    uniforms.Wave1_Height.value,
    uniforms.Wave1_Speed.value,
    uniforms.Wave1_Sharpness.value,
    uniforms.Wave1_Direction.value,
  );
  const secondWave = sampleGerstnerWave(
    x,
    z,
    timeSeconds,
    uniforms.Wave2_Length.value,
    uniforms.Wave2_Height.value,
    uniforms.Wave2_Speed.value,
    uniforms.Wave2_Sharpness.value,
    uniforms.Wave2_Direction.value,
  );
  const ripple = sampleBoatRipple(
    x,
    z,
    timeSeconds,
    boatPosition,
    boatWaveStrength,
  );
  const waveEnabled = uniforms.ENABLEWAVE.value;

  return {
    height: (firstWave.height + secondWave.height + ripple.height) * waveEnabled,
    slopeX: (firstWave.slopeX + secondWave.slopeX + ripple.slopeX) * waveEnabled,
    slopeZ: (firstWave.slopeZ + secondWave.slopeZ + ripple.slopeZ) * waveEnabled,
  };
}

export function createOcean(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGPURenderer,
): Ocean {
  const uniforms = createWaterUniforms();
  const textures = createTextureRegistry();
  const time = uniform(0);
  const boatPosition = uniform(new THREE.Vector3());
  const boatWaveStrength = uniform(0);
  const geometry = new THREE.PlaneGeometry(400, 400, 512, 512);
  const mesh = new THREE.Mesh(geometry);
  mesh.rotation.x = -Math.PI / 2;
  mesh.frustumCulled = false;
  scene.add(mesh);

  if (!applyPreset(uniforms, textures.set, 'anime')) {
    throw new Error('The anime water preset is missing.');
  }

  uniforms.ENABLEWAVE.value = 1;
  uniforms.Wave1_Length.value = 2;
  uniforms.Wave2_Length.value = 2;
  const wave1Height = 0.03;
  const wave2Height = 0.0175;
  const randomWaveStrength = () => 0.65 + Math.random() * 0.95;
  const randomTransitionDuration = () => 8 + Math.random() * 8;
  let waveStrength = 1;
  let startWaveStrength = waveStrength;
  let targetWaveStrength = randomWaveStrength();
  let waveInitialized = false;
  let transitionStart = 0;
  let transitionDuration = randomTransitionDuration();
  let transitionEnd = 0;

  const updateWaveStrength = (timeSeconds: number) => {
    if (!waveInitialized) {
      transitionStart = timeSeconds;
      transitionEnd = transitionStart + transitionDuration;
      waveInitialized = true;
    } else if (timeSeconds >= transitionEnd) {
      startWaveStrength = waveStrength;
      transitionStart = timeSeconds;
      targetWaveStrength = randomWaveStrength();
      transitionDuration = randomTransitionDuration();
      transitionEnd = transitionStart + transitionDuration;
    }

    const progress = Math.min((timeSeconds - transitionStart) / transitionDuration, 1);
    const easedProgress = progress * progress * (3 - 2 * progress);
    waveStrength = startWaveStrength
      + (targetWaveStrength - startWaveStrength) * easedProgress;
    uniforms.Wave1_Height.value = wave1Height * waveStrength;
    uniforms.Wave2_Height.value = wave2Height * waveStrength;
  };

  const context: WaterCtx = {
    u: uniforms,
    time,
    tex: textures.get,
    mesh,
    scene,
    renderer,
    camera,
    boatPosition,
    boatWaveStrength,
    sunDirection: uniform(new THREE.Vector3(0.45, 0.8, 0.4)),
    sunColor: uniform(new THREE.Color(0xffffff)),
    sunIntensity: uniform(1),
  };
  const material = buildWaterMaterial(context);
  mesh.material = material;

  return {
    mesh,
    update: (timeSeconds, currentBoatPosition, currentBoatWaveStrength = 0) => {
      time.value = timeSeconds;
      if (currentBoatPosition) boatPosition.value.copy(currentBoatPosition);
      boatWaveStrength.value = currentBoatWaveStrength;
      updateWaveStrength(timeSeconds);
      mesh.position.x = camera.position.x;
      mesh.position.z = camera.position.z;
    },
    sampleSurface: (x, z, timeSeconds) =>
      sampleSurface(
        uniforms,
        boatPosition.value,
        boatWaveStrength.value,
        x,
        z,
        timeSeconds,
      ),
    dispose: () => {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
      textures.dispose();
    },
  };
}
