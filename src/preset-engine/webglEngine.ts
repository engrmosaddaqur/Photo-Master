import { PresetParameters } from '../types/editor';

export interface GpuEngineCapabilities {
  webgl2Supported: boolean;
  rendererLabel: string;
  maxTextureSize: number;
}

let cachedGlCaps: GpuEngineCapabilities | null = null;
let sharedGlCanvas: HTMLCanvasElement | null = null;
let sharedGl: WebGL2RenderingContext | null = null;
let sharedProgram: WebGLProgram | null = null;
let sharedVao: WebGLVertexArrayObject | null = null;
let gpuAccelerationEnabled = true;

export function isGpuAccelerationEnabled(): boolean {
  return gpuAccelerationEnabled;
}

export function setGpuAccelerationEnabled(enabled: boolean): void {
  gpuAccelerationEnabled = enabled;
}

const VERTEX_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const FRAGMENT_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform float u_exposure;
uniform float u_brightness;
uniform float u_contrast;
uniform float u_highlights;
uniform float u_shadows;
uniform float u_temperature;
uniform float u_tint;
uniform float u_vibrance;
uniform float u_saturation;
uniform float u_hue;
uniform float u_fade;
uniform float u_vignette;
uniform float u_whites;
uniform float u_blacks;

vec3 rgb2hsl(vec3 c) {
  float maxc = max(c.r, max(c.g, c.b));
  float minc = min(c.r, min(c.g, c.b));
  float l = (maxc + minc) * 0.5;
  if (maxc == minc) return vec3(0.0, 0.0, l);
  float d = maxc - minc;
  float s = l > 0.5 ? d / (2.0 - maxc - minc) : d / (maxc + minc);
  float h = 0.0;
  if (maxc == c.r) h = (c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0);
  else if (maxc == c.g) h = (c.b - c.r) / d + 2.0;
  else h = (c.r - c.g) / d + 4.0;
  return vec3(h / 6.0, s, l);
}

float hue2rgb(float p, float q, float t) {
  if (t < 0.0) t += 1.0;
  if (t > 1.0) t -= 1.0;
  if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  if (hsl.y == 0.0) return vec3(hsl.z);
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(
    hue2rgb(p, q, hsl.x + 1.0 / 3.0),
    hue2rgb(p, q, hsl.x),
    hue2rgb(p, q, hsl.x - 1.0 / 3.0)
  );
}

void main() {
  vec4 texel = texture(u_tex, vec2(v_uv.x, 1.0 - v_uv.y));
  vec3 c = texel.rgb;

  // Exposure + Brightness in linear-like space
  float expGain = pow(2.0, u_exposure / 35.0);
  c = c * expGain + vec3(u_brightness / 220.0);

  // Temperature & Tint
  c.r += u_temperature * 0.0022;
  c.b -= u_temperature * 0.0022;
  c.g += u_tint * 0.0018;

  // Whites & Blacks
  c = (c - vec3(u_blacks * -0.0018)) / max(0.25, 1.0 - (u_whites * 0.0025));

  // Highlights & Shadows
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  float shadowMask = clamp(1.0 - lum * 1.4, 0.0, 1.0);
  float highMask = clamp((lum - 0.35) * 1.5, 0.0, 1.0);
  c += vec3(u_shadows * 0.0032 * shadowMask);
  c += vec3(u_highlights * 0.0030 * highMask);

  // Contrast pivot
  float cf = (100.0 + u_contrast * 1.25) / 100.0;
  c = (c - 0.5) * max(0.2, cf) + 0.5;

  // Hue & Saturation & Vibrance
  if (abs(u_hue) > 0.5) {
    vec3 hsl = rgb2hsl(clamp(c, 0.0, 1.0));
    hsl.x = fract(hsl.x + u_hue / 360.0);
    c = hsl2rgb(hsl);
  }
  float lum2 = dot(c, vec3(0.299, 0.587, 0.114));
  float maxCh = max(c.r, max(c.g, c.b));
  float minCh = min(c.r, min(c.g, c.b));
  float satAmt = maxCh - minCh;
  float vibBoost = 1.0 + (u_vibrance / 100.0) * (1.0 - clamp(satAmt * 1.4, 0.0, 1.0));
  float satGain = clamp((1.0 + u_saturation / 100.0) * vibBoost, 0.0, 2.5);
  c = mix(vec3(lum2), c, satGain);

  // Fade lift
  if (u_fade > 0.0) {
    float lift = (u_fade / 100.0) * 0.22;
    c = max(c, vec3(lift));
  }

  // Radial Vignette
  if (u_vignette > 0.0) {
    vec2 dv = v_uv - 0.5;
    float dist = length(dv) * 1.414;
    float vig = 1.0 - smoothstep(0.35, 1.12, dist) * (u_vignette / 100.0) * 1.15;
    c *= clamp(vig, 0.15, 1.0);
  }

  outColor = vec4(clamp(c, 0.0, 1.0), texel.a);
}`;

export function detectGpuCapabilities(): GpuEngineCapabilities {
  if (cachedGlCaps) return cachedGlCaps;
  if (typeof document === 'undefined') {
    cachedGlCaps = { webgl2Supported: false, rendererLabel: 'CPU 16-bit Float', maxTextureSize: 4096 };
    return cachedGlCaps;
  }
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) {
      cachedGlCaps = { webgl2Supported: false, rendererLabel: 'CPU 16-bit Float', maxTextureSize: 4096 };
      return cachedGlCaps;
    }
    const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const label = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'WebGL2 Hardware Shader';
    cachedGlCaps = { webgl2Supported: true, rendererLabel: label, maxTextureSize: maxTex };
    return cachedGlCaps;
  } catch {
    cachedGlCaps = { webgl2Supported: false, rendererLabel: 'CPU 16-bit Float', maxTextureSize: 4096 };
    return cachedGlCaps;
  }
}

export function canUseFastWebGLPath(params: PresetParameters): boolean {
  // WebGL shader accelerates primary color, exposure, WB, tone, vibrance, saturation, hue, fade, and vignette
  // Defer to CPU pipeline when complex multi-pass convolutions / 3D LUT / creative painterly effects / local masks are non-default.
  const hasLut = Boolean(params.lut3d);
  const hasMasks = params.localMasks.some((m) => m.enabled);
  const hasHsl = Object.values(params.hsl).some(
    (c) => Math.abs(c.hue) > 0.1 || Math.abs(c.saturation) > 0.1 || Math.abs(c.luminance) > 0.1
  );
  const hasCreative =
    params.creative.blur > 0.2 ||
    params.creative.glow > 0.2 ||
    params.creative.halftone > 0.2 ||
    params.creative.duotone ||
    params.creative.posterize > 1 ||
    params.creative.sketch > 0.2 ||
    params.creative.watercolor > 0.2 ||
    params.creative.highPass > 0.2;
  const hasSplit =
    params.splitToning.shadowSaturation > 0.5 || params.splitToning.highlightSaturation > 0.5;
  const hasDetail =
    params.clarity > 1 ||
    params.clarity < -1 ||
    params.sharpen > 1 ||
    params.denoise > 1 ||
    params.grain > 1 ||
    params.lensCorrection.enabled ||
    Math.abs(params.curveShadows) > 0.5 ||
    Math.abs(params.curveMidtones) > 0.5 ||
    Math.abs(params.curveHighlights) > 0.5;
  const hasCurveEdits =
    params.toneCurve.rgb.length > 2 ||
    params.toneCurve.r.length > 2 ||
    params.toneCurve.g.length > 2 ||
    params.toneCurve.b.length > 2;

  return !(hasLut || hasMasks || hasHsl || hasCreative || hasSplit || hasDetail || hasCurveEdits);
}

function compileShader(gl: WebGL2RenderingContext, type: number, src: string): WebGLShader | null {
  const s = gl.createShader(type);
  if (!s) return null;
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    gl.deleteShader(s);
    return null;
  }
  return s;
}

function ensureSharedWebGL(): {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
} | null {
  if (typeof document === 'undefined') return null;
  if (sharedGl && sharedGlCanvas && sharedProgram && sharedVao) {
    return { canvas: sharedGlCanvas, gl: sharedGl, program: sharedProgram, vao: sharedVao };
  }
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true });
  if (!gl) return null;

  const vs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SRC);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, FRAGMENT_SRC);
  if (!vs || !fs) return null;

  const prog = gl.createProgram();
  if (!prog) return null;
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    gl.deleteProgram(prog);
    return null;
  }

  const vao = gl.createVertexArray();
  const buf = gl.createBuffer();
  if (!vao || !buf) return null;
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(
    gl.ARRAY_BUFFER,
    new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
    gl.STATIC_DRAW
  );
  const loc = gl.getAttribLocation(prog, 'a_pos');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

  sharedGlCanvas = c;
  sharedGl = gl;
  sharedProgram = prog;
  sharedVao = vao;
  return { canvas: c, gl, program: prog, vao };
}

/**
 * Renders pixel buffer on the GPU via WebGL2 GLSL shader when eligible; returns null if fallback is needed.
 */
export function applyWebGL2Grading(
  sourceData: Uint8ClampedArray,
  width: number,
  height: number,
  params: PresetParameters
): Uint8ClampedArray | null {
  if (!gpuAccelerationEnabled || !canUseFastWebGLPath(params)) return null;
  const ctxObj = ensureSharedWebGL();
  if (!ctxObj) return null;

  const { canvas, gl, program, vao } = ctxObj;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  gl.viewport(0, 0, width, height);
  gl.useProgram(program);
  gl.bindVertexArray(vao);

  const tex = gl.createTexture();
  if (!tex) return null;
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, sourceData);

  const setU = (name: string, val: number) => {
    const loc = gl.getUniformLocation(program, name);
    if (loc) gl.uniform1f(loc, val);
  };
  const texLoc = gl.getUniformLocation(program, 'u_tex');
  if (texLoc) gl.uniform1i(texLoc, 0);

  setU('u_exposure', params.exposure);
  setU('u_brightness', params.brightness);
  setU('u_contrast', params.contrast);
  setU('u_highlights', params.highlights);
  setU('u_shadows', params.shadows);
  setU('u_whites', params.whites);
  setU('u_blacks', params.blacks);
  setU('u_temperature', params.temperature);
  setU('u_tint', params.tint);
  setU('u_vibrance', params.vibrance);
  setU('u_saturation', params.saturation);
  setU('u_hue', params.hue);
  setU('u_fade', params.fade);
  setU('u_vignette', params.vignette);

  gl.drawArrays(gl.TRIANGLES, 0, 6);

  const out = new Uint8Array(width * height * 4);
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out);
  gl.deleteTexture(tex);

  // Flip Y back from WebGL bottom-up coordinates to Canvas2D top-down
  const flipped = new Uint8ClampedArray(width * height * 4);
  const rowBytes = width * 4;
  for (let y = 0; y < height; y++) {
    const srcStart = (height - 1 - y) * rowBytes;
    flipped.set(out.subarray(srcStart, srcStart + rowBytes), y * rowBytes);
  }
  return flipped;
}
