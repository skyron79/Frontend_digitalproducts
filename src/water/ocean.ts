import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl';
import type { WaterCtx } from './nodes/types';
import { buildWaterMaterial, createTextureRegistry } from './WaterMaterial';
import { applyPreset } from './presets';
import { createWaterUniforms } from './uniforms';

export interface Ocean {
  mesh: THREE.Mesh;
  update: (timeSeconds: number) => void;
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
  uniforms.Wave1_Height.value = 0.03;
  uniforms.Wave2_Height.value = 0.0175;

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
      mesh.position.x = camera.position.x;
      mesh.position.z = camera.position.z;
    },
    dispose: () => {
      scene.remove(mesh);
      geometry.dispose();
      material.dispose();
      textures.dispose();
    },
  };
}
