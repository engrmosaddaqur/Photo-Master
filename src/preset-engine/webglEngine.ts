import { evaluateToneCurveLut } from './engine';
import { HslChannelKey, PresetParameters } from '../types/editor';

export interface GpuEngineCapabilities {
  webgl2Supported: boolean;
  float16LinearSupported: boolean;
  multiPassSupported: boolean;
  rendererLabel: string;
  maxTextureSize: number;
}

interface UniformLocations {
  u_tex: WebGLUniformLocation | null;
  u_curveTex: WebGLUniformLocation | null;
  u_lut3dTex: WebGLUniformLocation | null;
  u_exposure: WebGLUniformLocation | null;
  u_brightness: WebGLUniformLocation | null;
  u_contrast: WebGLUniformLocation | null;
  u_highlights: WebGLUniformLocation | null;
  u_shadows: WebGLUniformLocation | null;
  u_temperature: WebGLUniformLocation | null;
  u_tint: WebGLUniformLocation | null;
  u_vibrance: WebGLUniformLocation | null;
  u_saturation: WebGLUniformLocation | null;
  u_hue: WebGLUniformLocation | null;
  u_fade: WebGLUniformLocation | null;
  u_vignette: WebGLUniformLocation | null;
  u_whites: WebGLUniformLocation | null;
  u_blacks: WebGLUniformLocation | null;
  u_curveShadows: WebGLUniformLocation | null;
  u_curveMidtones: WebGLUniformLocation | null;
  u_curveHighlights: WebGLUniformLocation | null;
  u_hslActive: WebGLUniformLocation | null;
  u_hslHue: WebGLUniformLocation | null;
  u_hslSat: WebGLUniformLocation | null;
  u_hslLum: WebGLUniformLocation | null;
  u_shadowTone: WebGLUniformLocation | null;
  u_shadowToneStr: WebGLUniformLocation | null;
  u_highlightTone: WebGLUniformLocation | null;
  u_highlightToneStr: WebGLUniformLocation | null;
  u_splitBalance: WebGLUniformLocation | null;
  u_hasLut3d: WebGLUniformLocation | null;
  u_lut3dSize: WebGLUniformLocation | null;
  u_grainAmp: WebGLUniformLocation | null;
  u_resolution: WebGLUniformLocation | null;
}

interface SpatialUniformLocations {
  u_tex: WebGLUniformLocation | null;
  u_resolution: WebGLUniformLocation | null;
  u_clarity: WebGLUniformLocation | null;
  u_sharpen: WebGLUniformLocation | null;
  u_denoise: WebGLUniformLocation | null;
  u_highPass: WebGLUniformLocation | null;
  u_blur: WebGLUniformLocation | null;
  u_lensEnabled: WebGLUniformLocation | null;
  u_lensDistortion: WebGLUniformLocation | null;
  u_lensCA: WebGLUniformLocation | null;
  u_lensVignette: WebGLUniformLocation | null;
}

interface SharedWebGLContext {
  canvas: HTMLCanvasElement;
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  spatialProgram: WebGLProgram | null;
  vao: WebGLVertexArrayObject;
  srcTex: WebGLTexture;
  curveTex: WebGLTexture;
  lut3dTex: WebGLTexture;
  fbo: WebGLFramebuffer | null;
  fboTex: WebGLTexture | null;
  fboWidth: number;
  fboHeight: number;
  float16LinearSupported: boolean;
  uniforms: UniformLocations;
  spatialUniforms: SpatialUniformLocations | null;
  srcTexWidth: number;
  srcTexHeight: number;
  curveData: Uint8Array;
  lastCurveSig: string;
  lastLut3dRef: PresetParameters['lut3d'] | null;
  readbackBuf: Uint8Array | null;
}

let cachedGlCaps: GpuEngineCapabilities | null = null;
let sharedCtx: SharedWebGLContext | null = null;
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
uniform sampler2D u_curveTex;
uniform sampler2D u_lut3dTex;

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
uniform float u_curveShadows;
uniform float u_curveMidtones;
uniform float u_curveHighlights;

uniform float u_hslActive;
uniform float u_hslHue[6];
uniform float u_hslSat[6];
uniform float u_hslLum[6];

uniform vec3 u_shadowTone;
uniform float u_shadowToneStr;
uniform vec3 u_highlightTone;
uniform float u_highlightToneStr;
uniform float u_splitBalance;

uniform float u_hasLut3d;
uniform float u_lut3dSize;
uniform float u_grainAmp;
uniform vec2 u_resolution;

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
  if (hsl.y <= 0.0001) return vec3(hsl.z);
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(
    hue2rgb(p, q, hsl.x + 1.0 / 3.0),
    hue2rgb(p, q, hsl.x),
    hue2rgb(p, q, hsl.x - 1.0 / 3.0)
  );
}

vec3 sampleLut3dSlice(vec3 col, float s) {
  float maxIdx = s - 1.0;
  float rf = clamp(col.r, 0.0, 1.0) * maxIdx;
  float gf = clamp(col.g, 0.0, 1.0) * maxIdx;
  float bf = clamp(col.b, 0.0, 1.0) * maxIdx;

  float r0 = floor(rf);
  float g0 = floor(gf);
  float b0 = floor(bf);
  float r1 = min(maxIdx, r0 + 1.0);
  float g1 = min(maxIdx, g0 + 1.0);
  float b1 = min(maxIdx, b0 + 1.0);

  float dr = rf - r0;
  float dg = gf - g0;
  float db = bf - b0;

  float texW = s * s;
  float texH = s;

  vec3 c000 = texture(u_lut3dTex, vec2((b0 * s + r0 + 0.5) / texW, (g0 + 0.5) / texH)).rgb;
  vec3 c100 = texture(u_lut3dTex, vec2((b0 * s + r1 + 0.5) / texW, (g0 + 0.5) / texH)).rgb;
  vec3 c010 = texture(u_lut3dTex, vec2((b0 * s + r0 + 0.5) / texW, (g1 + 0.5) / texH)).rgb;
  vec3 c110 = texture(u_lut3dTex, vec2((b0 * s + r1 + 0.5) / texW, (g1 + 0.5) / texH)).rgb;

  vec3 c001 = texture(u_lut3dTex, vec2((b1 * s + r0 + 0.5) / texW, (g0 + 0.5) / texH)).rgb;
  vec3 c101 = texture(u_lut3dTex, vec2((b1 * s + r1 + 0.5) / texW, (g0 + 0.5) / texH)).rgb;
  vec3 c011 = texture(u_lut3dTex, vec2((b1 * s + r0 + 0.5) / texW, (g1 + 0.5) / texH)).rgb;
  vec3 c111 = texture(u_lut3dTex, vec2((b1 * s + r1 + 0.5) / texW, (g1 + 0.5) / texH)).rgb;

  vec3 c00 = mix(c000, c100, dr);
  vec3 c10 = mix(c010, c110, dr);
  vec3 c01 = mix(c001, c101, dr);
  vec3 c11 = mix(c011, c111, dr);
  vec3 c0 = mix(c00, c10, dg);
  vec3 c1 = mix(c01, c11, dg);
  return mix(c0, c1, db);
}

void main() {
  // v_uv maps directly (0..1) to top-to-bottom Canvas2D rows stored in UNSIGNED_BYTE upload,
  // avoiding any CPU Y-flip copy on readPixels.
  vec4 texel = texture(u_tex, v_uv);
  if (texel.a == 0.0) {
    outColor = texel;
    return;
  }

  vec3 c = texel.rgb;

  // Exposure + Brightness
  float expGain = pow(2.0, u_exposure / 36.0);
  c = c * expGain + vec3((u_brightness * 1.6) / 255.0);

  // Shadows & Highlights recovery
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  if (abs(u_shadows) > 0.01 && lum < 0.55) {
    float sw = pow(clamp(1.0 - lum / 0.55, 0.0, 1.0), 1.4);
    c += vec3((u_shadows * 1.15 * sw) / 255.0);
  }
  if (abs(u_highlights) > 0.01 && lum > 0.45) {
    float hw = pow(clamp((lum - 0.45) / 0.55, 0.0, 1.0), 1.3);
    c += vec3((u_highlights * 1.15 * hw) / 255.0);
  }

  // Temperature & Tint
  float tempShift = (u_temperature * 0.9) / 255.0;
  float tintShift = (u_tint * 0.75) / 255.0;
  c.r += tempShift + tintShift * 0.45;
  c.g -= tintShift * 0.7;
  c.b -= tempShift - tintShift * 0.45;

  // Whites & Blacks, Tone Curve sliders, Contrast pivot, Fade & RGB/Channel Spline LUTs
  c = clamp(c, 0.0, 1.0);
  vec3 curveMapped;
  curveMapped.r = texture(u_curveTex, vec2(c.r, 0.5)).r;
  curveMapped.g = texture(u_curveTex, vec2(c.g, 0.5)).g;
  curveMapped.b = texture(u_curveTex, vec2(c.b, 0.5)).b;
  c = curveMapped;

  // Global Hue shift
  if (abs(u_hue) > 0.5) {
    vec3 hsl = rgb2hsl(clamp(c, 0.0, 1.0));
    hsl.x = fract(hsl.x + u_hue / 360.0);
    c = hsl2rgb(hsl);
  }

  // Saturation & Skin-aware Vibrance
  float gray = dot(c, vec3(0.299, 0.587, 0.114));
  float maxCh = max(c.r, max(c.g, c.b));
  float minCh = min(c.r, min(c.g, c.b));
  float curSat = maxCh > 0.0001 ? (maxCh - minCh) / maxCh : 0.0;
  bool isSkinLike = (c.r > c.g && c.g > c.b && (c.r - c.b) > (18.0 / 255.0));
  float vibBoost = (u_vibrance / 100.0) * (1.0 - curSat) * (isSkinLike ? 0.38 : 1.0);
  float satMult = clamp(1.0 + u_saturation / 100.0, 0.0, 2.2);
  float totalSat = clamp(satMult + vibBoost, 0.0, 2.4);
  c = mix(vec3(gray), c, totalSat);

  // 6-Band Selective HSL Mixer
  if (u_hslActive > 0.5) {
    vec3 phsl = rgb2hsl(clamp(c, 0.0, 1.0));
    if (phsl.y > 0.02) {
      float phDeg = phsl.x * 360.0;
      float centers[6] = float[6](0.0, 30.0, 60.0, 125.0, 215.0, 288.0);
      float widths[6] = float[6](32.0, 28.0, 32.0, 55.0, 55.0, 48.0);
      float hueDelta = 0.0;
      float satShift = 0.0;
      float lumShift = 0.0;
      for (int i = 0; i < 6; i++) {
        float dist = abs(phDeg - centers[i]);
        if (dist > 180.0) dist = 360.0 - dist;
        if (dist < widths[i]) {
          float w = 0.5 * (1.0 + cos((3.14159265 * dist) / widths[i]));
          hueDelta += u_hslHue[i] * w;
          satShift += (u_hslSat[i] / 100.0) * w;
          lumShift += (u_hslLum[i] / 160.0) * w * min(1.0, phsl.y * 2.2);
        }
      }
      phsl.x = fract((phDeg + hueDelta) / 360.0);
      phsl.y = clamp(phsl.y * (1.0 + satShift), 0.0, 1.0);
      phsl.z = clamp(phsl.z + lumShift, 0.0, 1.0);
      c = hsl2rgb(phsl);
    }
  }

  // Optional 3D .cube LUT transform
  if (u_hasLut3d > 0.5 && u_lut3dSize >= 2.0) {
    c = sampleLut3dSlice(clamp(c, 0.0, 1.0), u_lut3dSize);
  }

  // Split Toning
  float postLum = clamp(dot(c, vec3(0.299, 0.587, 0.114)), 0.0, 1.0);
  if (u_shadowToneStr > 0.001 && postLum < u_splitBalance) {
    float sw = (1.0 - postLum / max(0.05, u_splitBalance)) * u_shadowToneStr;
    c = mix(c, u_shadowTone, sw);
  }
  if (u_highlightToneStr > 0.001 && postLum > u_splitBalance) {
    float hw = ((postLum - u_splitBalance) / max(0.05, 1.0 - u_splitBalance)) * u_highlightToneStr;
    c = mix(c, u_highlightTone, hw);
  }

  // Radial Vignette
  if (u_vignette > 0.5) {
    vec2 dv = (v_uv - 0.5) * 2.0;
    float distNorm = dot(dv, dv);
    float vig = clamp(1.0 - (u_vignette / 100.0) * 0.85 * pow(distNorm, 1.15), 0.15, 1.0);
    c *= vig;
  }

  // Deterministic Film Grain
  if (u_grainAmp > 0.5) {
    vec2 px = v_uv * u_resolution;
    float hash = sin(px.x * 12.9898 + px.y * 78.233) * 43758.5453;
    float noise = (fract(hash) - 0.5) * 2.0 * (u_grainAmp / 255.0);
    c += vec3(noise);
  }

  outColor = vec4(clamp(c, 0.0, 1.0), texel.a);
}`;

const SPATIAL_FRAGMENT_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_tex;
uniform vec2 u_resolution;
uniform float u_clarity;
uniform float u_sharpen;
uniform float u_denoise;
uniform float u_highPass;
uniform float u_blur;
uniform float u_lensEnabled;
uniform float u_lensDistortion;
uniform float u_lensCA;
uniform float u_lensVignette;

vec4 sampleLens(vec2 uv) {
  if (u_lensEnabled < 0.5) {
    return texture(u_tex, uv);
  }
  vec2 centered = (uv - 0.5) * 2.0;
  float r2 = dot(centered, centered);
  float k1 = u_lensDistortion * 0.0022;
  vec2 dUv = 0.5 + centered * (1.0 + k1 * r2) * 0.5;
  float caShift = u_lensCA * 0.00018 * r2;
  vec2 dir = length(centered) > 0.0001 ? normalize(centered) : vec2(0.0);
  vec2 rUv = clamp(dUv + dir * caShift, 0.0, 1.0);
  vec2 gUv = clamp(dUv, 0.0, 1.0);
  vec2 bUv = clamp(dUv - dir * caShift, 0.0, 1.0);
  float r = texture(u_tex, rUv).r;
  vec4 centerTex = texture(u_tex, gUv);
  float b = texture(u_tex, bUv).b;
  vec3 col = vec3(r, centerTex.g, b);
  if (abs(u_lensVignette) > 0.5) {
    float vig = clamp(1.0 + (u_lensVignette / 100.0) * 0.45 * r2, 0.5, 1.6);
    col *= vig;
  }
  return vec4(col, centerTex.a);
}

void main() {
  vec4 center = sampleLens(v_uv);
  if (center.a == 0.0) {
    outColor = center;
    return;
  }

  vec2 texel = 1.0 / max(vec2(1.0), u_resolution);
  float stepMul = max(1.0, u_blur * 0.14);
  vec2 ox = vec2(texel.x * stepMul, 0.0);
  vec2 oy = vec2(0.0, texel.y * stepMul);

  vec3 n1 = texture(u_tex, clamp(v_uv + ox, 0.0, 1.0)).rgb;
  vec3 n2 = texture(u_tex, clamp(v_uv - ox, 0.0, 1.0)).rgb;
  vec3 n3 = texture(u_tex, clamp(v_uv + oy, 0.0, 1.0)).rgb;
  vec3 n4 = texture(u_tex, clamp(v_uv - oy, 0.0, 1.0)).rgb;
  vec3 avg4 = (n1 + n2 + n3 + n4) * 0.25;
  vec3 c = center.rgb;

  // Edge-preserving bilateral denoise
  if (u_denoise > 0.5) {
    float sigmaRange = 0.04 + (u_denoise / 100.0) * 0.22;
    vec3 wSum = vec3(1.0);
    vec3 acc = c;
    vec3 nbrs[4] = vec3[4](n1, n2, n3, n4);
    for (int i = 0; i < 4; i++) {
      vec3 diff = nbrs[i] - c;
      float d2 = dot(diff, diff);
      float w = exp(-d2 / max(0.0002, 2.0 * sigmaRange * sigmaRange)) * (u_denoise / 100.0);
      acc += nbrs[i] * w;
      wSum += vec3(w);
    }
    c = acc / wSum;
  }

  // Creative Gaussian Blur
  if (u_blur > 0.2) {
    float mixBlur = clamp(u_blur / 24.0, 0.0, 0.92);
    c = mix(c, avg4, mixBlur);
  }

  // Midtone Clarity + Output Sharpen
  vec3 detail = c - avg4;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  if (abs(u_clarity) > 0.5) {
    float midMask = clamp(1.0 - abs(lum - 0.5) * 1.4, 0.2, 1.0);
    c += detail * (u_clarity / 42.0) * midMask;
  }
  if (u_sharpen > 0.5) {
    c += detail * (u_sharpen / 38.0);
  }

  // High Pass Detail Overlay
  if (u_highPass > 0.2) {
    float hpAmt = clamp(u_highPass / 100.0, 0.0, 1.0);
    c += detail * hpAmt * 1.9;
  }

  outColor = vec4(clamp(c, 0.0, 1.0), center.a);
}`;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function hslToVec3(h: number, s: number, l: number): [number, number, number] {
  const hue = (((h % 360) + 360) % 360) / 360;
  if (s === 0) return [l, l, l];
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [hue2rgb(hue + 1 / 3), hue2rgb(hue), hue2rgb(hue - 1 / 3)];
}

export function detectGpuCapabilities(): GpuEngineCapabilities {
  if (cachedGlCaps) return cachedGlCaps;
  if (typeof document === 'undefined') {
    cachedGlCaps = {
      webgl2Supported: false,
      float16LinearSupported: false,
      multiPassSupported: false,
      rendererLabel: 'CPU 16-bit Float',
      maxTextureSize: 4096,
    };
    return cachedGlCaps;
  }
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2');
    if (!gl) {
      cachedGlCaps = {
        webgl2Supported: false,
        float16LinearSupported: false,
        multiPassSupported: false,
        rendererLabel: 'CPU 16-bit Float',
        maxTextureSize: 4096,
      };
      return cachedGlCaps;
    }
    const maxTex = Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 4096;
    const floatExt = Boolean(gl.getExtension('EXT_color_buffer_float'));
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const label = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : 'WebGL2 Hardware Shader';
    cachedGlCaps = {
      webgl2Supported: true,
      float16LinearSupported: floatExt,
      multiPassSupported: true,
      rendererLabel: floatExt ? `${label} (RGBA16F)` : label,
      maxTextureSize: maxTex,
    };
    return cachedGlCaps;
  } catch {
    cachedGlCaps = {
      webgl2Supported: false,
      float16LinearSupported: false,
      multiPassSupported: false,
      rendererLabel: 'CPU 16-bit Float',
      maxTextureSize: 4096,
    };
    return cachedGlCaps;
  }
}

export function canUseFastWebGLPath(params: PresetParameters): boolean {
  // WebGL2 single-pass hardware shader accelerates primary exposure, WB, tone, HSL 6-band mixer,
  // 256-step RGB + channel Spline Tone Curves, Split Toning, 3D LUTs, Vignette, and Film Grain.
  const hasMasks = params.localMasks.some((m) => m.enabled);
  const hasCreative =
    params.creative.blur > 0.2 ||
    params.creative.glow > 0.2 ||
    params.creative.halftone > 0.2 ||
    params.creative.duotone ||
    params.creative.posterize > 1 ||
    params.creative.sketch > 0.2 ||
    params.creative.watercolor > 0.2 ||
    params.creative.highPass > 0.2;
  const hasSpatialDetail =
    Math.abs(params.clarity) > 3 ||
    params.sharpen > 3 ||
    params.denoise > 0.5 ||
    params.lensCorrection.enabled;

  return !(hasMasks || hasCreative || hasSpatialDetail);
}

export function canUseMultiPassWebGLPath(params: PresetParameters): boolean {
  // Multi-pass WebGL2 ping-pong FBO pipeline additionally accelerates Clarity, Sharpen,
  // Bilateral Denoise, Creative Blur, High Pass, and Radial Lens Distortion / CA on the GPU.
  const hasMasks = params.localMasks.some((m) => m.enabled);
  const hasCpuOnlyCreative =
    params.creative.glow > 0.2 ||
    params.creative.halftone > 0.2 ||
    params.creative.duotone ||
    params.creative.posterize > 1 ||
    params.creative.sketch > 0.2 ||
    params.creative.watercolor > 0.2;
  return !(hasMasks || hasCpuOnlyCreative);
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

function initReusableTexture(gl: WebGL2RenderingContext, filter: number): WebGLTexture | null {
  const tex = gl.createTexture();
  if (!tex) return null;
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  return tex;
}

function ensureSharedWebGL(): SharedWebGLContext | null {
  if (typeof document === 'undefined') return null;
  if (sharedCtx) return sharedCtx;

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

  const srcTex = initReusableTexture(gl, gl.LINEAR);
  const curveTex = initReusableTexture(gl, gl.LINEAR);
  const lut3dTex = initReusableTexture(gl, gl.NEAREST);
  if (!srcTex || !curveTex || !lut3dTex) return null;

  // Bind samplers once
  gl.useProgram(prog);
  const getU = (name: string) => gl.getUniformLocation(prog, name);
  const uniforms: UniformLocations = {
    u_tex: getU('u_tex'),
    u_curveTex: getU('u_curveTex'),
    u_lut3dTex: getU('u_lut3dTex'),
    u_exposure: getU('u_exposure'),
    u_brightness: getU('u_brightness'),
    u_contrast: getU('u_contrast'),
    u_highlights: getU('u_highlights'),
    u_shadows: getU('u_shadows'),
    u_temperature: getU('u_temperature'),
    u_tint: getU('u_tint'),
    u_vibrance: getU('u_vibrance'),
    u_saturation: getU('u_saturation'),
    u_hue: getU('u_hue'),
    u_fade: getU('u_fade'),
    u_vignette: getU('u_vignette'),
    u_whites: getU('u_whites'),
    u_blacks: getU('u_blacks'),
    u_curveShadows: getU('u_curveShadows'),
    u_curveMidtones: getU('u_curveMidtones'),
    u_curveHighlights: getU('u_curveHighlights'),
    u_hslActive: getU('u_hslActive'),
    u_hslHue: getU('u_hslHue'),
    u_hslSat: getU('u_hslSat'),
    u_hslLum: getU('u_hslLum'),
    u_shadowTone: getU('u_shadowTone'),
    u_shadowToneStr: getU('u_shadowToneStr'),
    u_highlightTone: getU('u_highlightTone'),
    u_highlightToneStr: getU('u_highlightToneStr'),
    u_splitBalance: getU('u_splitBalance'),
    u_hasLut3d: getU('u_hasLut3d'),
    u_lut3dSize: getU('u_lut3dSize'),
    u_grainAmp: getU('u_grainAmp'),
    u_resolution: getU('u_resolution'),
  };

  if (uniforms.u_tex) gl.uniform1i(uniforms.u_tex, 0);
  if (uniforms.u_curveTex) gl.uniform1i(uniforms.u_curveTex, 1);
  if (uniforms.u_lut3dTex) gl.uniform1i(uniforms.u_lut3dTex, 2);

  // Seed 1x1 dummy texture on LUT3D unit so sampler2D stays valid when no LUT is active
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, lut3dTex);
  gl.texImage2D(
    gl.TEXTURE_2D,
    0,
    gl.RGBA,
    1,
    1,
    0,
    gl.RGBA,
    gl.UNSIGNED_BYTE,
    new Uint8Array([0, 0, 0, 255])
  );

  // Compile optional Pass-2 Spatial Program (Clarity, Sharpen, Denoise, High Pass, Lens)
  let spatialProgram: WebGLProgram | null = null;
  let spatialUniforms: SpatialUniformLocations | null = null;
  const svs = compileShader(gl, gl.VERTEX_SHADER, VERTEX_SRC);
  const sfs = compileShader(gl, gl.FRAGMENT_SHADER, SPATIAL_FRAGMENT_SRC);
  if (svs && sfs) {
    const sp = gl.createProgram();
    if (sp) {
      gl.attachShader(sp, svs);
      gl.attachShader(sp, sfs);
      gl.linkProgram(sp);
      if (gl.getProgramParameter(sp, gl.LINK_STATUS)) {
        spatialProgram = sp;
        gl.useProgram(sp);
        const sLoc = gl.getAttribLocation(sp, 'a_pos');
        if (sLoc >= 0) {
          gl.enableVertexAttribArray(sLoc);
          gl.vertexAttribPointer(sLoc, 2, gl.FLOAT, false, 0, 0);
        }
        const getSU = (name: string) => gl.getUniformLocation(sp, name);
        spatialUniforms = {
          u_tex: getSU('u_tex'),
          u_resolution: getSU('u_resolution'),
          u_clarity: getSU('u_clarity'),
          u_sharpen: getSU('u_sharpen'),
          u_denoise: getSU('u_denoise'),
          u_highPass: getSU('u_highPass'),
          u_blur: getSU('u_blur'),
          u_lensEnabled: getSU('u_lensEnabled'),
          u_lensDistortion: getSU('u_lensDistortion'),
          u_lensCA: getSU('u_lensCA'),
          u_lensVignette: getSU('u_lensVignette'),
        };
        if (spatialUniforms.u_tex) gl.uniform1i(spatialUniforms.u_tex, 0);
      } else {
        gl.deleteProgram(sp);
      }
    }
    gl.deleteShader(svs);
    gl.deleteShader(sfs);
  }

  const float16LinearSupported = Boolean(gl.getExtension('EXT_color_buffer_float'));
  const fbo = gl.createFramebuffer();
  const fboTex = initReusableTexture(gl, gl.LINEAR);

  sharedCtx = {
    canvas: c,
    gl,
    program: prog,
    spatialProgram,
    vao,
    srcTex,
    curveTex,
    lut3dTex,
    fbo,
    fboTex,
    fboWidth: 0,
    fboHeight: 0,
    float16LinearSupported,
    uniforms,
    spatialUniforms,
    srcTexWidth: 0,
    srcTexHeight: 0,
    curveData: new Uint8Array(256 * 4),
    lastCurveSig: '',
    lastLut3dRef: null,
    readbackBuf: null,
  };
  return sharedCtx;
}

function updateCurveLutTexture(ctxObj: SharedWebGLContext, params: PresetParameters): void {
  const sig = [
    params.blacks,
    params.whites,
    params.curveShadows,
    params.curveMidtones,
    params.curveHighlights,
    params.contrast,
    params.fade,
    JSON.stringify(params.toneCurve),
  ].join('|');

  if (sig === ctxObj.lastCurveSig) return;
  ctxObj.lastCurveSig = sig;

  const { gl, curveTex, curveData } = ctxObj;
  const rgbSplineLut = evaluateToneCurveLut(params.toneCurve?.rgb);
  const rSplineLut = evaluateToneCurveLut(params.toneCurve?.r);
  const gSplineLut = evaluateToneCurveLut(params.toneCurve?.g);
  const bSplineLut = evaluateToneCurveLut(params.toneCurve?.b);

  const contrastNorm = clamp(params.contrast / 50, -0.95, 1.8);
  const contrastFactor = (1 + contrastNorm) / (1 - contrastNorm * 0.45);
  const fadeFloor = params.fade * 1.15;

  for (let v = 0; v < 256; v++) {
    let x = v / 255;
    if (params.blacks !== 0) {
      const bShift = params.blacks / 160;
      x = x < 0.35 ? x + bShift * (1 - x / 0.35) : x;
    }
    if (params.whites !== 0) {
      const wShift = params.whites / 160;
      x = x > 0.65 ? x + wShift * ((x - 0.65) / 0.35) : x;
    }
    if (params.curveShadows !== 0) {
      x += (params.curveShadows / 180) * Math.exp(-Math.pow((x - 0.2) * 4, 2));
    }
    if (params.curveMidtones !== 0) {
      x += (params.curveMidtones / 160) * Math.exp(-Math.pow((x - 0.5) * 3.2, 2));
    }
    if (params.curveHighlights !== 0) {
      x += (params.curveHighlights / 180) * Math.exp(-Math.pow((x - 0.8) * 4, 2));
    }
    x = (x - 0.5) * contrastFactor + 0.5;
    if (fadeFloor > 0) {
      x = x * (1 - fadeFloor / 255) + fadeFloor / 255;
    }
    const baseOut = clamp(Math.round(x * 255), 0, 255);
    const comp = clamp(Math.round(rgbSplineLut[baseOut]), 0, 255);
    const off = v * 4;
    curveData[off] = clamp(Math.round(rSplineLut[comp]), 0, 255);
    curveData[off + 1] = clamp(Math.round(gSplineLut[comp]), 0, 255);
    curveData[off + 2] = clamp(Math.round(bSplineLut[comp]), 0, 255);
    curveData[off + 3] = 255;
  }

  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, curveTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, curveData);
}

function updateLut3dTexture(ctxObj: SharedWebGLContext, lut: PresetParameters['lut3d']): void {
  if (!lut || lut.size < 2 || lut === ctxObj.lastLut3dRef) return;
  ctxObj.lastLut3dRef = lut;

  const s = lut.size;
  const texW = s * s;
  const texH = s;
  const packed = new Uint8Array(texW * texH * 4);

  for (let b = 0; b < s; b++) {
    for (let g = 0; g < s; g++) {
      for (let r = 0; r < s; r++) {
        const srcIdx = (b * s * s + g * s + r) * 3;
        const px = b * s + r;
        const dstIdx = (g * texW + px) * 4;
        packed[dstIdx] = clamp(Math.round((lut.data[srcIdx] ?? 0) * 255), 0, 255);
        packed[dstIdx + 1] = clamp(Math.round((lut.data[srcIdx + 1] ?? 0) * 255), 0, 255);
        packed[dstIdx + 2] = clamp(Math.round((lut.data[srcIdx + 2] ?? 0) * 255), 0, 255);
        packed[dstIdx + 3] = 255;
      }
    }
  }

  const { gl, lut3dTex } = ctxObj;
  gl.activeTexture(gl.TEXTURE2);
  gl.bindTexture(gl.TEXTURE_2D, lut3dTex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, texW, texH, 0, gl.RGBA, gl.UNSIGNED_BYTE, packed);
}

const HSL_KEYS: HslChannelKey[] = ['reds', 'oranges', 'yellows', 'greens', 'blues', 'purples'];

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

  const { canvas, gl, program, vao, srcTex, uniforms } = ctxObj;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  gl.viewport(0, 0, width, height);
  gl.useProgram(program);
  gl.bindVertexArray(vao);

  // Reuse source texture storage with texSubImage2D when dimensions match
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, srcTex);
  if (ctxObj.srcTexWidth === width && ctxObj.srcTexHeight === height) {
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, sourceData);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, sourceData);
    ctxObj.srcTexWidth = width;
    ctxObj.srcTexHeight = height;
  }

  updateCurveLutTexture(ctxObj, params);
  updateLut3dTexture(ctxObj, params.lut3d);

  if (uniforms.u_exposure) gl.uniform1f(uniforms.u_exposure, params.exposure);
  if (uniforms.u_brightness) gl.uniform1f(uniforms.u_brightness, params.brightness);
  if (uniforms.u_contrast) gl.uniform1f(uniforms.u_contrast, params.contrast);
  if (uniforms.u_highlights) gl.uniform1f(uniforms.u_highlights, params.highlights);
  if (uniforms.u_shadows) gl.uniform1f(uniforms.u_shadows, params.shadows);
  if (uniforms.u_whites) gl.uniform1f(uniforms.u_whites, params.whites);
  if (uniforms.u_blacks) gl.uniform1f(uniforms.u_blacks, params.blacks);
  if (uniforms.u_temperature) gl.uniform1f(uniforms.u_temperature, params.temperature);
  if (uniforms.u_tint) gl.uniform1f(uniforms.u_tint, params.tint);
  if (uniforms.u_vibrance) gl.uniform1f(uniforms.u_vibrance, params.vibrance);
  if (uniforms.u_saturation) gl.uniform1f(uniforms.u_saturation, params.saturation);
  if (uniforms.u_hue) gl.uniform1f(uniforms.u_hue, params.hue);
  if (uniforms.u_fade) gl.uniform1f(uniforms.u_fade, params.fade);
  if (uniforms.u_vignette) gl.uniform1f(uniforms.u_vignette, params.vignette);
  if (uniforms.u_curveShadows) gl.uniform1f(uniforms.u_curveShadows, params.curveShadows);
  if (uniforms.u_curveMidtones) gl.uniform1f(uniforms.u_curveMidtones, params.curveMidtones);
  if (uniforms.u_curveHighlights) gl.uniform1f(uniforms.u_curveHighlights, params.curveHighlights);

  const hslActive = HSL_KEYS.some(
    (k) =>
      Math.abs(params.hsl[k].hue) > 0.2 ||
      Math.abs(params.hsl[k].saturation) > 0.2 ||
      Math.abs(params.hsl[k].luminance) > 0.2
  );
  if (uniforms.u_hslActive) gl.uniform1f(uniforms.u_hslActive, hslActive ? 1 : 0);
  if (hslActive) {
    const hues = new Float32Array(6);
    const sats = new Float32Array(6);
    const lums = new Float32Array(6);
    for (let i = 0; i < 6; i++) {
      const band = params.hsl[HSL_KEYS[i]];
      hues[i] = band.hue;
      sats[i] = band.saturation;
      lums[i] = band.luminance;
    }
    if (uniforms.u_hslHue) gl.uniform1fv(uniforms.u_hslHue, hues);
    if (uniforms.u_hslSat) gl.uniform1fv(uniforms.u_hslSat, sats);
    if (uniforms.u_hslLum) gl.uniform1fv(uniforms.u_hslLum, lums);
  }

  const shTone =
    params.splitToning.shadowSaturation > 0
      ? hslToVec3(params.splitToning.shadowHue, 0.7, 0.5)
      : [0, 0, 0];
  const hiTone =
    params.splitToning.highlightSaturation > 0
      ? hslToVec3(params.splitToning.highlightHue, 0.7, 0.5)
      : [0, 0, 0];
  if (uniforms.u_shadowTone) gl.uniform3f(uniforms.u_shadowTone, shTone[0], shTone[1], shTone[2]);
  if (uniforms.u_shadowToneStr)
    gl.uniform1f(uniforms.u_shadowToneStr, params.splitToning.shadowSaturation / 260);
  if (uniforms.u_highlightTone) gl.uniform3f(uniforms.u_highlightTone, hiTone[0], hiTone[1], hiTone[2]);
  if (uniforms.u_highlightToneStr)
    gl.uniform1f(uniforms.u_highlightToneStr, params.splitToning.highlightSaturation / 260);
  if (uniforms.u_splitBalance)
    gl.uniform1f(uniforms.u_splitBalance, 0.5 + params.splitToning.balance / 120);

  const hasLut = Boolean(params.lut3d && params.lut3d.size >= 2);
  if (uniforms.u_hasLut3d) gl.uniform1f(uniforms.u_hasLut3d, hasLut ? 1 : 0);
  if (uniforms.u_lut3dSize) gl.uniform1f(uniforms.u_lut3dSize, hasLut ? params.lut3d!.size : 2);
  if (uniforms.u_grainAmp) gl.uniform1f(uniforms.u_grainAmp, params.grain * 0.7);
  if (uniforms.u_resolution) gl.uniform2f(uniforms.u_resolution, width, height);

  const needsSpatialPass = !canUseFastWebGLPath(params);
  if (needsSpatialPass && ctxObj.spatialProgram && ctxObj.spatialUniforms && ctxObj.fbo && ctxObj.fboTex) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, ctxObj.fbo);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ctxObj.fboTex);
    if (ctxObj.fboWidth !== width || ctxObj.fboHeight !== height) {
      const internalFmt = ctxObj.float16LinearSupported ? gl.RGBA16F : gl.RGBA;
      const texType = ctxObj.float16LinearSupported ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, width, height, 0, gl.RGBA, texType, null);
      ctxObj.fboWidth = width;
      ctxObj.fboHeight = height;
    }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ctxObj.fboTex, 0);
    // Re-bind source image to TEXTURE0 before Pass-1 draw
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Pass 2: Spatial detail, Clarity, Denoise, High Pass & Lens Distortion -> Default Screen Framebuffer
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(ctxObj.spatialProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ctxObj.fboTex);
    const su = ctxObj.spatialUniforms;
    if (su.u_resolution) gl.uniform2f(su.u_resolution, width, height);
    if (su.u_clarity) gl.uniform1f(su.u_clarity, params.clarity);
    if (su.u_sharpen) gl.uniform1f(su.u_sharpen, params.sharpen);
    if (su.u_denoise) gl.uniform1f(su.u_denoise, params.denoise);
    if (su.u_highPass) gl.uniform1f(su.u_highPass, params.creative.highPass);
    if (su.u_blur) gl.uniform1f(su.u_blur, params.creative.blur);
    if (su.u_lensEnabled) gl.uniform1f(su.u_lensEnabled, params.lensCorrection.enabled ? 1 : 0);
    if (su.u_lensDistortion) gl.uniform1f(su.u_lensDistortion, params.lensCorrection.distortion);
    if (su.u_lensCA) gl.uniform1f(su.u_lensCA, params.lensCorrection.chromaticAberration);
    if (su.u_lensVignette) gl.uniform1f(su.u_lensVignette, params.lensCorrection.vignetteCorrection);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  } else {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  const byteLen = width * height * 4;
  if (!ctxObj.readbackBuf || ctxObj.readbackBuf.length !== byteLen) {
    ctxObj.readbackBuf = new Uint8Array(byteLen);
  }
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, ctxObj.readbackBuf);

  // Return an independent clamped view copy so cached ImageData stays immutable without row-flipping
  return new Uint8ClampedArray(ctxObj.readbackBuf);
}

/**
 * Multi-pass WebGL2 GPU execution entry point accelerating Clarity, High Pass, Bilateral Denoise,
 * Sharpen, Blur, and Lens Correction alongside color/LUT/curve grading.
 */
export function applyWebGL2MultiPassGrading(
  sourceData: Uint8ClampedArray,
  width: number,
  height: number,
  params: PresetParameters
): Uint8ClampedArray | null {
  if (!gpuAccelerationEnabled || !canUseMultiPassWebGLPath(params)) return null;
  const ctxObj = ensureSharedWebGL();
  if (!ctxObj) return null;

  const { canvas, gl, program, vao, srcTex, uniforms } = ctxObj;
  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }
  gl.viewport(0, 0, width, height);
  gl.useProgram(program);
  gl.bindVertexArray(vao);

  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, srcTex);
  if (ctxObj.srcTexWidth === width && ctxObj.srcTexHeight === height) {
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, sourceData);
  } else {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, sourceData);
    ctxObj.srcTexWidth = width;
    ctxObj.srcTexHeight = height;
  }

  updateCurveLutTexture(ctxObj, params);
  updateLut3dTexture(ctxObj, params.lut3d);

  if (uniforms.u_exposure) gl.uniform1f(uniforms.u_exposure, params.exposure);
  if (uniforms.u_brightness) gl.uniform1f(uniforms.u_brightness, params.brightness);
  if (uniforms.u_contrast) gl.uniform1f(uniforms.u_contrast, params.contrast);
  if (uniforms.u_highlights) gl.uniform1f(uniforms.u_highlights, params.highlights);
  if (uniforms.u_shadows) gl.uniform1f(uniforms.u_shadows, params.shadows);
  if (uniforms.u_whites) gl.uniform1f(uniforms.u_whites, params.whites);
  if (uniforms.u_blacks) gl.uniform1f(uniforms.u_blacks, params.blacks);
  if (uniforms.u_temperature) gl.uniform1f(uniforms.u_temperature, params.temperature);
  if (uniforms.u_tint) gl.uniform1f(uniforms.u_tint, params.tint);
  if (uniforms.u_vibrance) gl.uniform1f(uniforms.u_vibrance, params.vibrance);
  if (uniforms.u_saturation) gl.uniform1f(uniforms.u_saturation, params.saturation);
  if (uniforms.u_hue) gl.uniform1f(uniforms.u_hue, params.hue);
  if (uniforms.u_fade) gl.uniform1f(uniforms.u_fade, params.fade);
  if (uniforms.u_vignette) gl.uniform1f(uniforms.u_vignette, params.vignette);
  if (uniforms.u_curveShadows) gl.uniform1f(uniforms.u_curveShadows, params.curveShadows);
  if (uniforms.u_curveMidtones) gl.uniform1f(uniforms.u_curveMidtones, params.curveMidtones);
  if (uniforms.u_curveHighlights) gl.uniform1f(uniforms.u_curveHighlights, params.curveHighlights);

  const hslActive = HSL_KEYS.some(
    (k) =>
      Math.abs(params.hsl[k].hue) > 0.2 ||
      Math.abs(params.hsl[k].saturation) > 0.2 ||
      Math.abs(params.hsl[k].luminance) > 0.2
  );
  if (uniforms.u_hslActive) gl.uniform1f(uniforms.u_hslActive, hslActive ? 1 : 0);
  if (hslActive) {
    const hues = new Float32Array(6);
    const sats = new Float32Array(6);
    const lums = new Float32Array(6);
    for (let i = 0; i < 6; i++) {
      const band = params.hsl[HSL_KEYS[i]];
      hues[i] = band.hue;
      sats[i] = band.saturation;
      lums[i] = band.luminance;
    }
    if (uniforms.u_hslHue) gl.uniform1fv(uniforms.u_hslHue, hues);
    if (uniforms.u_hslSat) gl.uniform1fv(uniforms.u_hslSat, sats);
    if (uniforms.u_hslLum) gl.uniform1fv(uniforms.u_hslLum, lums);
  }

  const shTone =
    params.splitToning.shadowSaturation > 0
      ? hslToVec3(params.splitToning.shadowHue, 0.7, 0.5)
      : [0, 0, 0];
  const hiTone =
    params.splitToning.highlightSaturation > 0
      ? hslToVec3(params.splitToning.highlightHue, 0.7, 0.5)
      : [0, 0, 0];
  if (uniforms.u_shadowTone) gl.uniform3f(uniforms.u_shadowTone, shTone[0], shTone[1], shTone[2]);
  if (uniforms.u_shadowToneStr)
    gl.uniform1f(uniforms.u_shadowToneStr, params.splitToning.shadowSaturation / 260);
  if (uniforms.u_highlightTone) gl.uniform3f(uniforms.u_highlightTone, hiTone[0], hiTone[1], hiTone[2]);
  if (uniforms.u_highlightToneStr)
    gl.uniform1f(uniforms.u_highlightToneStr, params.splitToning.highlightSaturation / 260);
  if (uniforms.u_splitBalance)
    gl.uniform1f(uniforms.u_splitBalance, 0.5 + params.splitToning.balance / 120);

  const hasLut = Boolean(params.lut3d && params.lut3d.size >= 2);
  if (uniforms.u_hasLut3d) gl.uniform1f(uniforms.u_hasLut3d, hasLut ? 1 : 0);
  if (uniforms.u_lut3dSize) gl.uniform1f(uniforms.u_lut3dSize, hasLut ? params.lut3d!.size : 2);
  if (uniforms.u_grainAmp) gl.uniform1f(uniforms.u_grainAmp, params.grain * 0.7);
  if (uniforms.u_resolution) gl.uniform2f(uniforms.u_resolution, width, height);

  const needsSpatialPass = !canUseFastWebGLPath(params);
  if (needsSpatialPass && ctxObj.spatialProgram && ctxObj.spatialUniforms && ctxObj.fbo && ctxObj.fboTex) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, ctxObj.fbo);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ctxObj.fboTex);
    if (ctxObj.fboWidth !== width || ctxObj.fboHeight !== height) {
      const internalFmt = ctxObj.float16LinearSupported ? gl.RGBA16F : gl.RGBA;
      const texType = ctxObj.float16LinearSupported ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;
      gl.texImage2D(gl.TEXTURE_2D, 0, internalFmt, width, height, 0, gl.RGBA, texType, null);
      ctxObj.fboWidth = width;
      ctxObj.fboHeight = height;
    }
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, ctxObj.fboTex, 0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(ctxObj.spatialProgram);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ctxObj.fboTex);
    const su = ctxObj.spatialUniforms;
    if (su.u_resolution) gl.uniform2f(su.u_resolution, width, height);
    if (su.u_clarity) gl.uniform1f(su.u_clarity, params.clarity);
    if (su.u_sharpen) gl.uniform1f(su.u_sharpen, params.sharpen);
    if (su.u_denoise) gl.uniform1f(su.u_denoise, params.denoise);
    if (su.u_highPass) gl.uniform1f(su.u_highPass, params.creative.highPass);
    if (su.u_blur) gl.uniform1f(su.u_blur, params.creative.blur);
    if (su.u_lensEnabled) gl.uniform1f(su.u_lensEnabled, params.lensCorrection.enabled ? 1 : 0);
    if (su.u_lensDistortion) gl.uniform1f(su.u_lensDistortion, params.lensCorrection.distortion);
    if (su.u_lensCA) gl.uniform1f(su.u_lensCA, params.lensCorrection.chromaticAberration);
    if (su.u_lensVignette) gl.uniform1f(su.u_lensVignette, params.lensCorrection.vignetteCorrection);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  } else {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  const byteLen = width * height * 4;
  if (!ctxObj.readbackBuf || ctxObj.readbackBuf.length !== byteLen) {
    ctxObj.readbackBuf = new Uint8Array(byteLen);
  }
  gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, ctxObj.readbackBuf);
  return new Uint8ClampedArray(ctxObj.readbackBuf);
}
