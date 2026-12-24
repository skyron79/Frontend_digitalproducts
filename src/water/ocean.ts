import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { WaterCtx } from './nodes/types';
import { buildWaterMaterial, createTextureRegistry } from './WaterMaterial';
import { applyPreset } from './presets';
import { createWaterUniforms } from './uniforms';
import { applyWaveSettings, updateWaveSurface, WAVE_SETTINGS } from './waveMotion';

export interface Ocean {
  mesh: THREE.Mesh;
  setWake: (
    position: THREE.Vector2,
    direction: THREE.Vector2,
    strength: number,
    curvature: number,
  ) => void;
  update: (
    timeSeconds: number,
    lightDirection: THREE.Vector3,
    lightColor: THREE.Color,
    lightIntensity: number,
  ) => void;
  sampleSurface: (
    x: number,
    z: number,
    timeSeconds: number,
    position: THREE.Vector3,
    normal: THREE.Vector3,
  ) => void;
  dispose: () => void;
}

export function createOcean(
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  renderer: THREE.WebGPURenderer,
): Ocean {
  const uniforms = createWaterUniforms();
  const textures = createTextureRegistry();
  const time = uniform(0);
  const geometry = new THREE.PlaneGeometry(400, 400, 512, 512);
  const mesh = new THREE.Mesh(geometry);
  mesh.rotation.x = -Math.PI / 2;
  mesh.frustumCulled = false;
  scene.add(mesh);

  if (!applyPreset(uniforms, textures.set, 'anime')) {
    throw new Error('The anime water preset is missing.');
  }

  uniforms.ENABLEWAVE.value = 1;
  applyWaveSettings(uniforms);
  const wave1Height = WAVE_SETTINGS.first.height;
  const wave2Height = WAVE_SETTINGS.second.height;
  const lightDirection = uniform(new THREE.Vector3(0.45, 0.8, 0.4));
  const lightColor = uniform(new THREE.Color(0xffffff));
  const lightIntensity = uniform(1);
  const wakePosition = uniform(new THREE.Vector2());
  const wakeDirection = uniform(new THREE.Vector2(0, 1));
  const wakeStrength = uniform(0);
  const wakeCurvature = uniform(0);
  const waveStates = [
    { name: 'small', wave1Strength: 0.55, wave2Strength: 0.5 },
  ] as const;
  const randomTransitionDuration = () => 4 + Math.random() * 5;
  const randomHoldDuration = () => 10 + Math.random() * 12;
  let currentStateIndex = Math.min(1, waveStates.length - 1);
  let startWaveStrength = 1;
  let targetWaveStrength = 1;
  let startWave2Strength = 1;
  let targetWave2Strength = 1;
  let waveInitialized = false;
  let transitionStart = 0;
  let transitionDuration = randomTransitionDuration();
  let transitionEnd = 0;
  let stateEnd = randomHoldDuration();

  const updateWaveStrength = (timeSeconds: number) => {
    if (!waveInitialized) {
      transitionStart = timeSeconds;
      transitionEnd = transitionStart + transitionDuration;
      if (waveStates.length === 1) {
        const state = waveStates[0];
        currentStateIndex = 0;
        startWaveStrength = uniforms.Wave1_Height.value / wave1Height;
        startWave2Strength = uniforms.Wave2_Height.value / wave2Height;
        targetWaveStrength = state.wave1Strength;
        targetWave2Strength = state.wave2Strength;
        stateEnd = Number.POSITIVE_INFINITY;
      }
      waveInitialized = true;
    } else if (waveStates.length > 1 && timeSeconds >= stateEnd) {
      const possibleStates = waveStates
        .map((_, index) => index)
        .filter((index) => index !== currentStateIndex);
      currentStateIndex = possibleStates[
        Math.floor(Math.random() * possibleStates.length)
      ];
      const state = waveStates[currentStateIndex];

      startWaveStrength = uniforms.Wave1_Height.value / wave1Height;
      startWave2Strength = uniforms.Wave2_Height.value / wave2Height;
      targetWaveStrength = state.wave1Strength;
      targetWave2Strength = state.wave2Strength;
      transitionStart = timeSeconds;
      transitionDuration = randomTransitionDuration();
      transitionEnd = transitionStart + transitionDuration;
      stateEnd = transitionEnd + randomHoldDuration();
    }

    const progress = THREE.MathUtils.clamp(
      (timeSeconds - transitionStart) / transitionDuration,
      0,
      1,
    );
    const easedProgress = progress * progress * (3 - 2 * progress);
    const wave1Strength = startWaveStrength
      + (targetWaveStrength - startWaveStrength) * easedProgress;
    const wave2Strength = startWave2Strength
      + (targetWave2Strength - startWave2Strength) * easedProgress;
    uniforms.Wave1_Height.value = wave1Height * wave1Strength;
    uniforms.Wave2_Height.value = wave2Height * wave2Strength;
  };

  const context: WaterCtx = {
    u: uniforms,
    time,
    tex: textures.get,
    mesh,
    scene,
    renderer,
    camera,
    lightDirection,
    lightColor,
    lightIntensity,
    wakePosition,
    wakeDirection,
    wakeStrength,
    wakeCurvature,
  };
  const material = buildWaterMaterial(context);
  mesh.material = material;

  return {
    mesh,
    setWake: (position, direction, strength, curvature) => {
      wakePosition.value.copy(position);
      wakeDirection.value.copy(direction).normalize();
      wakeStrength.value = THREE.MathUtils.clamp(strength, 0, 1);
      wakeCurvature.value = curvature;
    },
    update: (timeSeconds, direction, color, intensity) => {
      time.value = timeSeconds;
      lightDirection.value.copy(direction);
      lightColor.value.copy(color);
      lightIntensity.value = intensity;
      updateWaveStrength(timeSeconds);
      mesh.position.x = camera.position.x;
      mesh.position.z = camera.position.z;
    },
    sampleSurface: (x, z, timeSeconds, position, normal) => {
      updateWaveSurface(uniforms, x, z, timeSeconds, position, normal);
    },
    dispose: () => {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
      textures.dispose();
    },
  };
}
