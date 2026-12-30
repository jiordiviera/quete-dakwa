export type Point2 = { x: number; z: number };

export const WALK = 1.5, RUN = 4.5;
export const BIKE_MAX = 11, BIKE_REVERSE = 1.5;

/** Intègre la rampe et le palier, y compris si la cible est atteinte en cours d'image. */
export function ramp(speed: number, target: number, rate: number, dt: number) {
  const change = target - speed;
  const time = Math.min(dt, Math.abs(change) / rate);
  const end = time < dt ? target : speed + Math.sign(change) * rate * time;
  return { speed: end, distance: (speed + end) * .5 * time + target * (dt - time) };
}

export function approachVelocity(velocity: Point2, target: Point2, dt: number) {
  const dx = target.x - velocity.x, dz = target.z - velocity.z;
  const change = Math.hypot(dx, dz);
  const slowing = target.x * dx + target.z * dz < 0 || (target.x === 0 && target.z === 0);
  const step = ramp(0, change, slowing ? 12 : 8, dt);
  const factor = change ? step.speed / change : 0;
  const integral = change ? step.distance / change : 0;
  return {
    velocity: { x: velocity.x + dx * factor, z: velocity.z + dz * factor },
    displacement: { x: velocity.x * dt + dx * integral, z: velocity.z * dt + dz * integral },
  };
}

export function driveSpeed(speed: number, throttle: number, brake: boolean, dt: number) {
  if (brake) return ramp(speed, 0, 10, dt);
  const target = throttle * (throttle < 0 ? BIKE_REVERSE : BIKE_MAX);
  if (!throttle) return ramp(speed, 0, 2.4, dt);
  if (speed * target < 0) {
    const stoppingTime = Math.min(dt, Math.abs(speed) / 8);
    const stop = ramp(speed, 0, 8, stoppingTime);
    if (stoppingTime === dt) return stop;
    const restart = ramp(0, target, throttle < 0 ? 2.5 : 4.5, dt - stoppingTime);
    return { speed: restart.speed, distance: stop.distance + restart.distance };
  }
  return ramp(speed, target, Math.abs(target) < Math.abs(speed) ? 2.4 : throttle < 0 ? 2.5 : 4.5, dt);
}
