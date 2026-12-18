import { getWgslGradeShaderSource } from './webgpuEngine';
import { isGpuAccelerationEnabled } from './webglEngine';

export type PixelPipelineBackend = 'webgpu' | 'webgl2' | 'offscreen-worker' | 'cpu';

export type ShaderStageId =
  | 'tone-curve-lut'
  | 'lut3d-trilinear'
  | 'hsl-6band-mixer'
  | 'split-toning'
  | 'clarity-unsharp-convolution'
  | 'lens-correction'
  | 'smart-filter-stack'
  | 'blend-if-compositor';

export interface PipelineStageDescriptor {
  id: ShaderStageId;
  label: string;
  order: number;
  supportsWebGPU: boolean;
  supportsWebGL2: boolean;
  supportsWorker: boolean;
}

export const UNIFIED_PIPELINE_STAGES: PipelineStageDescriptor[] = [
  { id: 'lens-correction', label: 'Optics & Lens Distortion', order: 1, supportsWebGPU: false, supportsWebGL2: true, supportsWorker: true },
  { id: 'tone-curve-lut', label: 'RGB/Channel Tone Curve', order: 2, supportsWebGPU: true, supportsWebGL2: true, supportsWorker: true },
  { id: 'hsl-6band-mixer', label: '6-Band HSL Color Mixer', order: 3, supportsWebGPU: true, supportsWebGL2: true, supportsWorker: true },
  { id: 'split-toning', label: 'Shadow/Highlight Split Toning', order: 4, supportsWebGPU: true, supportsWebGL2: true, supportsWorker: true },
  { id: 'lut3d-trilinear', label: '3D Cube LUT Interpolation', order: 5, supportsWebGPU: false, supportsWebGL2: true, supportsWorker: true },
  { id: 'clarity-unsharp-convolution', label: 'Clarity & Sharpen Kernel', order: 6, supportsWebGPU: true, supportsWebGL2: true, supportsWorker: true },
  { id: 'smart-filter-stack', label: 'Non-Destructive Smart Filter Stack', order: 7, supportsWebGPU: false, supportsWebGL2: false, supportsWorker: true },
  { id: 'blend-if-compositor', label: '27-Mode Blend & Blend-If', order: 8, supportsWebGPU: false, supportsWebGL2: true, supportsWorker: true },
];

export interface UnifiedPipelineManifest {
  version: string;
  preferredBackend: PixelPipelineBackend;
  stages: PipelineStageDescriptor[];
  wgslShaderLength: number;
  offscreenCanvasSupported: boolean;
}

export function selectOptimalPipelineBackend(): PixelPipelineBackend {
  const nav = typeof navigator !== 'undefined' ? (navigator as unknown as { gpu?: unknown }) : undefined;
  if (isGpuAccelerationEnabled() && Boolean(nav?.gpu)) {
    return 'webgpu';
  }
  if (typeof document !== 'undefined' && isGpuAccelerationEnabled()) {
    try {
      const c = document.createElement('canvas');
      if (c.getContext('webgl2')) return 'webgl2';
    } catch {
      // ignore in headless test environments
    }
  }
  if (typeof OffscreenCanvas !== 'undefined' && typeof Worker !== 'undefined') {
    return 'offscreen-worker';
  }
  return 'cpu';
}

export function getUnifiedPipelineManifest(): UnifiedPipelineManifest {
  return {
    version: '2.0.0',
    preferredBackend: selectOptimalPipelineBackend(),
    stages: UNIFIED_PIPELINE_STAGES,
    wgslShaderLength: getWgslGradeShaderSource().length,
    offscreenCanvasSupported: typeof OffscreenCanvas !== 'undefined',
  };
}
