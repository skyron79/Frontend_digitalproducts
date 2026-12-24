import * as THREE from 'three/webgpu';
import type { WaterUniforms } from './uniforms';

// Adjust these values to tune the ocean's two Gerstner waves.
//change the values over time 
const randomDirection = () => {
  const angle = Math.random() * 25* Math.PI;
  return new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
}

console.log('Random direction for wave 1:', randomDirection());

export const WAVE_SETTINGS = {
  first: {
    length: 4,
    height: 0.05,
    speed: 0.5,
    direction: {x: randomDirection().x, y: randomDirection().y, z: randomDirection().z},
  },
  second: {
    length: 2,
    height: 0.015,
    speed: 1.3,
    direction: { x: randomDirection().x, y: randomDirection().y, z: randomDirection().z },
  },
} as const;

export function applyWaveSettings(uniforms: WaterUniforms) {
  uniforms.Wave1_Length.value = WAVE_SETTINGS.first.length;
  uniforms.Wave1_Height.value = WAVE_SETTINGS.first.height;
  uniforms.Wave1_Speed.value = WAVE_SETTINGS.first.speed;
  uniforms.Wave1_Direction.value.set(
    WAVE_SETTINGS.first.direction.x,
    WAVE_SETTINGS.first.direction.y,
    WAVE_SETTINGS.first.direction.z,
  );
  uniforms.Wave2_Length.value = WAVE_SETTINGS.second.length;
  uniforms.Wave2_Height.value = WAVE_SETTINGS.second.height;
  uniforms.Wave2_Speed.value = WAVE_SETTINGS.second.speed;
  uniforms.Wave2_Direction.value.set(
    WAVE_SETTINGS.second.direction.x,
    WAVE_SETTINGS.second.direction.y,
    WAVE_SETTINGS.second.direction.z,
  );
}

function safeDenominator(value: number) {
  const sign = value < 0 ? -1 : 1;
  return sign * Math.max(Math.abs(value), 1e-6);
}

function sampleWave(
  length: number,
  height: number,
  speed: number,
  direction: THREE.Vector3,
  sharpness: number,
  x: number,
  z: number,
  time: number,
) {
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
  const waveNumber = (2 * Math.PI) / safeDenominator(length);
  const frequency = Math.sqrt(waveNumber * 9.8);
  const phase = (x * dx + z * dz) * waveNumber - frequency * (time * speed);
  const sine = Math.sin(phase);
  const cosine = Math.cos(phase);
  const waveAmplitude = waveNumber * height;
  const sharpnessFactor = sharpness / safeDenominator(waveAmplitude);

  return {
    displacementX: -dx * sine * sharpnessFactor * height,
    displacementY: cosine * height - dy * sine * sharpnessFactor * height,
    displacementZ: -dz * sine * sharpnessFactor * height,
    normalX: dx * sine * waveAmplitude,
    normalY: 1 - sharpnessFactor * cosine * waveAmplitude,
    normalZ: dz * sine * waveAmplitude,
  };
}

export function updateWaveSurface(
  uniforms: WaterUniforms,
  x: number,
  z: number,
  time: number,
  position: THREE.Vector3,
  normal: THREE.Vector3,
) {
  const enabled = uniforms.ENABLEWAVE.value;
  if (enabled === 0) {
    position.set(x, 0, z);
    normal.set(0, 1, 0);
    return;
  }

  const firstWave = sampleWave(
    uniforms.Wave1_Length.value,
    uniforms.Wave1_Height.value,
    uniforms.Wave1_Speed.value,
    uniforms.Wave1_Direction.value,
    uniforms.Wave1_Sharpness.value,
    x,
    z,
    time,
  );
  const secondWave = sampleWave(
    uniforms.Wave2_Length.value,
    uniforms.Wave2_Height.value,
    uniforms.Wave2_Speed.value,
    uniforms.Wave2_Direction.value,
    uniforms.Wave2_Sharpness.value,
    x,
    z,
    time,
  );

  position.set(
    x + (firstWave.displacementX + secondWave.displacementX) * enabled,
    (firstWave.displacementY + secondWave.displacementY) * enabled,
    z + (firstWave.displacementZ + secondWave.displacementZ) * enabled,
  );
  normal.set(
    firstWave.normalX + secondWave.normalX,
    firstWave.normalY + secondWave.normalY,
    firstWave.normalZ + secondWave.normalZ,
  ).normalize();
  normal.set(
    normal.x * enabled,
    1 + (normal.y - 1) * enabled,
    normal.z * enabled,
  ).normalize();
}
