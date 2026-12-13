/** 120Hz fixed-timestep loop, hit-stop freeze frames, and camera springs. */

export const FIXED_DT = 1 / 120;
export const MAX_FRAME_DELTA = 0.05;

export class HitStopController {
  constructor() {
    this.remaining = 0;
  }

  trigger(seconds = 0.065) {
    this.remaining = Math.max(this.remaining, seconds);
  }

  consume(dt) {
    if (this.remaining <= 0) return false;
    this.remaining = Math.max(0, this.remaining - dt);
    return true;
  }
}

export class CameraSpring {
  constructor() {
    this.offsetX = 0;
    this.offsetY = 0;
    this.velX = 0;
    this.velY = 0;
  }

  impulse(ix, iy) {
    this.velX += ix;
    this.velY += iy;
  }

  step(dt) {
    const stiffness = 240;
    const damping = 18;
    const ax = -stiffness * this.offsetX - damping * this.velX;
    const ay = -stiffness * this.offsetY - damping * this.velY;
    this.velX += ax * dt;
    this.velY += ay * dt;
    this.offsetX += this.velX * dt;
    this.offsetY += this.velY * dt;
  }
}

export function easeOutCubic(t) {
  const inv = 1 - Math.min(1, Math.max(0, t));
  return 1 - inv * inv * inv;
}

export class FixedTimestepLoop {
  constructor(onFixedStep, onRender) {
    this.onFixedStep = onFixedStep;
    this.onRender = onRender;
    this.accumulator = 0;
    this.lastTime = 0;
    this.rafId = 0;
    this.running = false;
    this.elapsed = 0;
    this.hitStop = new HitStopController();
    this.camera = new CameraSpring();
  }

  start() {
    if (this.running) return;
    this.running = true;
    this.lastTime = performance.now();
    const tick = (now) => {
      if (!this.running) return;
      const frameDt = Math.min(MAX_FRAME_DELTA, Math.max(0, (now - this.lastTime) / 1000));
      this.lastTime = now;
      this.accumulator += frameDt;
      while (this.accumulator >= FIXED_DT) {
        this.accumulator -= FIXED_DT;
        this.elapsed += FIXED_DT;
        this.camera.step(FIXED_DT);
        if (!this.hitStop.consume(FIXED_DT)) {
          this.onFixedStep(FIXED_DT, this.elapsed);
        }
      }
      this.onRender(this.elapsed, this.camera);
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  stop() {
    this.running = false;
    if (this.rafId) cancelAnimationFrame(this.rafId);
  }
}
