import { float, smoothstep, vec2, vec3 } from 'three/tsl';
import type { WaterCtx } from './types';

export const BOAT_RIPPLE = {
  amplitude: 0.08,
  wavelength: 2.8,
  propagationSpeed: 1.25,
  innerRadius: 0.65,
  innerFadeRadius: 1.2,
  outerRadius: 6.2,
  outerFadeRadius: 8,
} as const;

const WAVE_NUMBER = 6.283185 / BOAT_RIPPLE.wavelength;
const ANGULAR_SPEED = WAVE_NUMBER * BOAT_RIPPLE.propagationSpeed;

export function buildBoatRipples(ctx: WaterCtx, position: any) {
  const offset = vec2(
    position.x.sub(ctx.boatPosition.x),
    position.z.sub(ctx.boatPosition.z),
  );
  const radius = offset.length();
  const phase = radius.mul(WAVE_NUMBER).sub(ctx.time.mul(ANGULAR_SPEED));
  const innerT = radius
    .sub(BOAT_RIPPLE.innerRadius)
    .div(BOAT_RIPPLE.innerFadeRadius - BOAT_RIPPLE.innerRadius)
    .saturate();
  const outerT = radius
    .sub(BOAT_RIPPLE.outerRadius)
    .div(BOAT_RIPPLE.outerFadeRadius - BOAT_RIPPLE.outerRadius)
    .saturate();
  const innerFade = smoothstep(
    float(BOAT_RIPPLE.innerRadius),
    float(BOAT_RIPPLE.innerFadeRadius),
    radius,
  );
  const outerFade = float(1).sub(smoothstep(
    float(BOAT_RIPPLE.outerRadius),
    float(BOAT_RIPPLE.outerFadeRadius),
    radius,
  ));
  const envelope = innerFade.mul(outerFade);
  const envelopeSlope = innerT
    .mul(float(1).sub(innerT))
    .mul(6 / (BOAT_RIPPLE.innerFadeRadius - BOAT_RIPPLE.innerRadius))
    .mul(outerFade)
    .sub(
      innerFade
        .mul(outerT)
        .mul(float(1).sub(outerT))
        .mul(6 / (BOAT_RIPPLE.outerFadeRadius - BOAT_RIPPLE.outerRadius)),
    );
  const strength = ctx.boatWaveStrength.mul(ctx.u.ENABLEWAVE);
  const sine = phase.sin();
  const amplitude = strength.mul(BOAT_RIPPLE.amplitude);
  const radialSlope = amplitude.mul(
    phase.cos().mul(WAVE_NUMBER).mul(envelope)
      .add(sine.mul(envelopeSlope)),
  );
  const safeRadius = radius.max(1e-5);

  return {
    height: amplitude.mul(sine).mul(envelope),
    normal: vec3(
      radialSlope.mul(offset.x.div(safeRadius)).negate(),
      0,
      radialSlope.mul(offset.y.div(safeRadius)).negate(),
    ),
    crestMask: sine
      .smoothstep(float(0.55), float(0.95))
      .mul(envelope)
      .mul(strength),
  };
}
