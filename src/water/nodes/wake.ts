import { float, positionWorld } from 'three/tsl';
import type { WaterCtx } from './types';

export function buildWake(ctx: WaterCtx) {
  const relative = positionWorld.xz.sub(ctx.wakePosition);
  const direction = ctx.wakeDirection.normalize();
  const behind = relative.dot(direction).negate();
  const lateral = relative.x.mul(direction.y).sub(relative.y.mul(direction.x));

  const curvedLateral = lateral.sub(
    ctx.wakeCurvature.mul(behind.mul(behind)).mul(0.5),
  );
  const wakeWidth = behind.max(0).mul(0.22).add(0.18);
  const armDistance = curvedLateral.abs().sub(wakeWidth).abs();
  const arms = float(1).sub(armDistance.smoothstep(0.05, 0.25));
  const wakeLength = float(4).add(ctx.wakeStrength.mul(12));
  const tailFade = float(1).sub(behind.div(wakeLength).saturate());
  const rearFade = behind.smoothstep(0, 0.35);
  const mask = arms.mul(tailFade).mul(rearFade).mul(ctx.wakeStrength);

  return { mask };
}
