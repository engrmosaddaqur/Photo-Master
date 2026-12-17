import { BlendIfConfig, BlendMode } from '../types/editor';
import { blendRgbaBuffersWithBlendIf } from '../services/blendEngine';
import { isGpuAccelerationEnabled } from './webglEngine';

export interface GpuCompositeLayerInput {
  baseRgba: Uint8ClampedArray;
  topRgba: Uint8ClampedArray;
  width: number;
  height: number;
  blendMode: BlendMode;
  opacity: number; // 0..100
  fillOpacity?: number; // 0..100
  blendIf?: BlendIfConfig;
}

const BLEND_MODE_INDEX: Record<BlendMode, number> = {
  'source-over': 0,
  dissolve: 1,
  darken: 2,
  multiply: 3,
  'color-burn': 4,
  'linear-burn': 5,
  'darker-color': 6,
  lighten: 7,
  screen: 8,
  'color-dodge': 9,
  'linear-dodge': 10,
  'lighter-color': 11,
  overlay: 12,
  'soft-light': 13,
  'hard-light': 14,
  'vivid-light': 15,
  'linear-light': 16,
  'pin-light': 17,
  'hard-mix': 18,
  difference: 19,
  exclusion: 20,
  subtract: 21,
  divide: 22,
  hue: 23,
  saturation: 24,
  color: 25,
  luminosity: 26,
};

const COMP_VERTEX_SRC = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

const COMP_FRAGMENT_SRC = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 outColor;

uniform sampler2D u_baseTex;
uniform sampler2D u_topTex;
uniform int u_mode;
uniform float u_opacity;
uniform float u_blendIfEnabled;
uniform float u_grayMin;
uniform float u_grayMax;
uniform float u_underMin;
uniform float u_underMax;
uniform float u_feather;

float lum(vec3 c) {
  return dot(c, vec3(0.299, 0.587, 0.114));
}

vec3 clipColor(vec3 c) {
  float l = lum(c);
  float n = min(min(c.r, c.g), c.b);
  float x = max(max(c.r, c.g), c.b);
  if (n < 0.0) c = l + ((c - l) * l) / max(0.0001, l - n);
  if (x > 1.0) c = l + ((c - l) * (1.0 - l)) / max(0.0001, x - l);
  return clamp(c, 0.0, 1.0);
}

vec3 setLum(vec3 c, float l) {
  float d = l - lum(c);
  return clipColor(c + d);
}

float sat(vec3 c) {
  return max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
}

vec3 setSat(vec3 c, float s) {
  float mn = min(min(c.r, c.g), c.b);
  float mx = max(max(c.r, c.g), c.b);
  if (mx <= mn) return vec3(0.0);
  return ((c - mn) / (mx - mn)) * s;
}

float softLightCh(float b, float s) {
  if (s <= 0.5) return b - (1.0 - 2.0 * s) * b * (1.0 - b);
  float d = (b <= 0.25) ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b);
  return b + (2.0 * s - 1.0) * (d - b);
}

vec3 blendRgb(vec3 b, vec3 s, int mode) {
  if (mode == 0 || mode == 1) return s;
  if (mode == 2) return min(b, s); // darken
  if (mode == 3) return b * s; // multiply
  if (mode == 4) return vec3(
    s.r <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - b.r) / s.r),
    s.g <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - b.g) / s.g),
    s.b <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - b.b) / s.b)
  );
  if (mode == 5) return max(vec3(0.0), b + s - 1.0); // linear-burn
  if (mode == 6) return (lum(b) < lum(s)) ? b : s; // darker-color
  if (mode == 7) return max(b, s); // lighten
  if (mode == 8) return 1.0 - (1.0 - b) * (1.0 - s); // screen
  if (mode == 9) return vec3(
    s.r >= 1.0 ? 1.0 : min(1.0, b.r / max(0.001, 1.0 - s.r)),
    s.g >= 1.0 ? 1.0 : min(1.0, b.g / max(0.001, 1.0 - s.g)),
    s.b >= 1.0 ? 1.0 : min(1.0, b.b / max(0.001, 1.0 - s.b))
  );
  if (mode == 10) return min(vec3(1.0), b + s); // linear-dodge
  if (mode == 11) return (lum(b) > lum(s)) ? b : s; // lighter-color
  if (mode == 12) return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, b));
  if (mode == 13) return vec3(softLightCh(b.r, s.r), softLightCh(b.g, s.g), softLightCh(b.b, s.b));
  if (mode == 14) return mix(2.0 * b * s, 1.0 - 2.0 * (1.0 - b) * (1.0 - s), step(0.5, s));
  if (mode == 15) return vec3(
    s.r <= 0.5 ? (s.r <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - b.r) / (2.0 * s.r))) : (s.r >= 1.0 ? 1.0 : min(1.0, b.r / max(0.001, 2.0 * (1.0 - s.r)))),
    s.g <= 0.5 ? (s.g <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - b.g) / (2.0 * s.g))) : (s.g >= 1.0 ? 1.0 : min(1.0, b.g / max(0.001, 2.0 * (1.0 - s.g)))),
    s.b <= 0.5 ? (s.b <= 0.0 ? 0.0 : max(0.0, 1.0 - (1.0 - b.b) / (2.0 * s.b))) : (s.b >= 1.0 ? 1.0 : min(1.0, b.b / max(0.001, 2.0 * (1.0 - s.b))))
  );
  if (mode == 16) return clamp(b + 2.0 * s - 1.0, 0.0, 1.0); // linear-light
  if (mode == 17) return vec3(
    s.r < 0.5 ? min(b.r, 2.0 * s.r) : max(b.r, 2.0 * s.r - 1.0),
    s.g < 0.5 ? min(b.g, 2.0 * s.g) : max(b.g, 2.0 * s.g - 1.0),
    s.b < 0.5 ? min(b.b, 2.0 * s.b) : max(b.b, 2.0 * s.b - 1.0)
  );
  if (mode == 18) return step(1.0, b + s); // hard-mix
  if (mode == 19) return abs(b - s); // difference
  if (mode == 20) return b + s - 2.0 * b * s; // exclusion
  if (mode == 21) return max(vec3(0.0), b - s); // subtract
  if (mode == 22) return clamp(b / max(vec3(0.004), s), 0.0, 1.0); // divide
  if (mode == 23) return setLum(setSat(s, sat(b)), lum(b));
  if (mode == 24) return setLum(setSat(b, sat(s)), lum(b));
  if (mode == 25) return setLum(s, lum(b));
  return setLum(b, lum(s)); // luminosity
}

float rangeMask(float v, float mn, float mx, float feather) {
  if (v < mn) {
    return feather > 0.001 ? smoothstep(mn - feather, mn, v) : 0.0;
  }
  if (v > mx) {
    return feather > 0.001 ? 1.0 - smoothstep(mx, mx + feather, v) : 0.0;
  }
  return 1.0;
}

void main() {
  vec4 base = texture(u_baseTex, v_uv);
  vec4 top = texture(u_topTex, v_uv);
  float aTop = top.a * u_opacity;
  if (u_mode == 1) {
    float hash = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
    aTop = (hash <= aTop) ? 1.0 : 0.0;
  }
  if (u_blendIfEnabled > 0.5) {
    float gL = lum(top.rgb);
    float uL = lum(base.rgb);
    aTop *= rangeMask(gL, u_grayMin, u_grayMax, u_feather) * rangeMask(uL, u_underMin, u_underMax, u_feather);
  }
  vec3 blended = blendRgb(base.rgb, top.rgb, u_mode);
  vec3 compRgb = mix(base.rgb, blended, aTop);
  float compA = clamp(aTop + base.a * (1.0 - aTop), 0.0, 1.0);
  outColor = vec4(compRgb, compA);
}`;

interface GpuCompositorState {
  gl: WebGL2RenderingContext;
  program: WebGLProgram;
  vao: WebGLVertexArrayObject;
  baseTex: WebGLTexture;
  topTex: WebGLTexture;
  fbo: WebGLFramebuffer;
  outTex: WebGLTexture;
  texW: number;
  texH: number;
  locs: Record<string, WebGLUniformLocation | null>;
}

let gpuCompState: GpuCompositorState | null | false = null;

function initGpuCompositor(): GpuCompositorState | null {
  if (gpuCompState === false) return null;
  if (gpuCompState) return gpuCompState;
  if (typeof document === 'undefined') return null;

  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', { premultipliedAlpha: false, preserveDrawingBuffer: true });
    if (!gl) {
      gpuCompState = false;
      return null;
    }

    const compile = (type: number, src: string) => {
      const sh = gl.createShader(type);
      if (!sh) return null;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
        gl.deleteShader(sh);
        return null;
      }
      return sh;
    };

    const vs = compile(gl.VERTEX_SHADER, COMP_VERTEX_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, COMP_FRAGMENT_SRC);
    if (!vs || !fs) {
      gpuCompState = false;
      return null;
    }
    const program = gl.createProgram();
    if (!program) {
      gpuCompState = false;
      return null;
    }
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      gpuCompState = false;
      return null;
    }

    const vao = gl.createVertexArray();
    const vbo = gl.createBuffer();
    const baseTex = gl.createTexture();
    const topTex = gl.createTexture();
    const fbo = gl.createFramebuffer();
    const outTex = gl.createTexture();
    if (!vao || !vbo || !baseTex || !topTex || !fbo || !outTex) {
      gpuCompState = false;
      return null;
    }

    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);

    for (const tex of [baseTex, topTex, outTex]) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }

    const locs: Record<string, WebGLUniformLocation | null> = {};
    for (const u of [
      'u_baseTex',
      'u_topTex',
      'u_mode',
      'u_opacity',
      'u_blendIfEnabled',
      'u_grayMin',
      'u_grayMax',
      'u_underMin',
      'u_underMax',
      'u_feather',
    ]) {
      locs[u] = gl.getUniformLocation(program, u);
    }

    gpuCompState = { gl, program, vao, baseTex, topTex, fbo, outTex, texW: 0, texH: 0, locs };
    return gpuCompState;
  } catch {
    gpuCompState = false;
    return null;
  }
}

export function isGpuLayerCompositorAvailable(): boolean {
  return isGpuAccelerationEnabled() && Boolean(initGpuCompositor());
}

/**
 * Hardware-accelerated WebGL2 multi-layer blend & Blend-If compositor with automatic CPU fallback.
 */
export function compositeLayerPairGpu(input: GpuCompositeLayerInput): {
  pixels: Uint8ClampedArray;
  backend: 'webgl2' | 'cpu';
} {
  const { baseRgba, topRgba, width, height, blendMode, opacity, fillOpacity = 100, blendIf } = input;
  const st = isGpuAccelerationEnabled() ? initGpuCompositor() : null;
  const effOpacity01 = Math.max(0, Math.min(1, (opacity / 100) * (fillOpacity / 100)));
  if (!st || width <= 0 || height <= 0) {
    const out = blendRgbaBuffersWithBlendIf(
      baseRgba,
      topRgba,
      width,
      height,
      blendMode,
      effOpacity01,
      blendIf
    );
    return { pixels: out, backend: 'cpu' };
  }

  try {
    const { gl, program, vao, baseTex, topTex, fbo, outTex, locs } = st;
    if (st.texW !== width || st.texH !== height) {
      gl.bindTexture(gl.TEXTURE_2D, outTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, outTex, 0);
      st.texW = width;
      st.texH = height;
    }

    gl.bindTexture(gl.TEXTURE_2D, baseTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, baseRgba);
    gl.bindTexture(gl.TEXTURE_2D, topTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, topRgba);

    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.viewport(0, 0, width, height);
    gl.useProgram(program);
    gl.bindVertexArray(vao);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, baseTex);
    gl.uniform1i(locs.u_baseTex, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, topTex);
    gl.uniform1i(locs.u_topTex, 1);

    const effAlpha = Math.max(0, Math.min(1, (opacity / 100) * (fillOpacity / 100)));
    gl.uniform1i(locs.u_mode, BLEND_MODE_INDEX[blendMode] ?? 0);
    gl.uniform1f(locs.u_opacity, effAlpha);
    gl.uniform1f(locs.u_blendIfEnabled, blendIf?.enabled ? 1 : 0);
    gl.uniform1f(locs.u_grayMin, (blendIf?.grayMin ?? 0) / 255);
    gl.uniform1f(locs.u_grayMax, (blendIf?.grayMax ?? 255) / 255);
    gl.uniform1f(locs.u_underMin, (blendIf?.underMin ?? 0) / 255);
    gl.uniform1f(locs.u_underMax, (blendIf?.underMax ?? 255) / 255);
    gl.uniform1f(locs.u_feather, (blendIf?.feather ?? 12) / 255);

    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    const out = new Uint8Array(width * height * 4);
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, out);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { pixels: new Uint8ClampedArray(out.buffer), backend: 'webgl2' };
  } catch {
    const out = blendRgbaBuffersWithBlendIf(
      baseRgba,
      topRgba,
      width,
      height,
      blendMode,
      effOpacity01,
      blendIf
    );
    return { pixels: out, backend: 'cpu' };
  }
}
