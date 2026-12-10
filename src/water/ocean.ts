import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { WaterCtx } from './nodes/types';
import { buildWaterMaterial, createTextureRegistry } from './WaterMaterial';
import { applyPreset } from './presets';
import { createWaterUniforms } from './uniforms';
import { updateWaveSurface } from './waveMotion';

export interface Ocean {
  mesh: THREE.Mesh;
  update: (timeSeconds: number) => void;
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
    sunDirection: uniform(new THREE.Vector3(0.45, 0.8, 0.4)),
    sunColor: uniform(new THREE.Color(0xffffff)),
    sunIntensity: uniform(1),
  };
  const material = buildWaterMaterial(context);
  mesh.material = material;

  return {
    mesh,
    update: (timeSeconds) => {
      time.value = timeSeconds;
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
