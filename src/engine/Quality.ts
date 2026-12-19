export function webglAvailable(): boolean {
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
}

/** Software renderers and very old integrated chips start in low-power mode. */
export function weakGpu(gl: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const name = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
  return /swiftshader|llvmpipe|basic render|software|hd graphics [2-5]\d{2,3}\b|mali-[t4]|adreno \(tm\) [2-4]/i.test(name);
}

/** Watches 3 visible seconds. The limit sits below 30 FPS because browsers cap there on battery saver. */
export class FpsProbe {
  private t = 0;
  private n = 0;
  /** Skip the first moments, while shaders compile. */
  private warm = 0.6;
  done = false;
  constructor(private cb: (slow: boolean) => void) {}
  tick(dt: number) {
    if (this.done || document.hidden || dt > 0.5) return;
    this.t += dt; this.n++;
    if (this.warm > 0) { this.warm -= dt; this.t = this.n = 0; return; }
    if (this.t >= 3) { this.done = true; this.cb(this.n / this.t < 25); }
  }
}
