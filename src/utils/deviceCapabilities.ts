import type { QualityId } from '../data/worldLayout';

export interface DeviceCapabilityReport {
  isTouchDevice: boolean;
  recommendedQuality: QualityId;
  reason: string;
}

// Capability-based hardware detection (does NOT rely solely on user-agent strings!)
export function detectDeviceCapabilities(): DeviceCapabilityReport {
  if (typeof window === 'undefined') {
    return { isTouchDevice: false, recommendedQuality: 'MEDIUM', reason: 'Default desktop profile' };
  }

  const coarsePointer = window.matchMedia?.('(pointer: coarse)').matches ?? false;
  const maxTouch = navigator.maxTouchPoints ?? 0;
  const isTouchDevice = coarsePointer || maxTouch > 0;

  const cores = navigator.hardwareConcurrency ?? 4;
  const memGB = (navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 4;
  const smallScreen = Math.min(window.innerWidth, window.innerHeight) < 620;

  // Probe WebGL renderer hint safely if available
  let gpuTier: 'low' | 'mid' | 'high' = 'mid';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(
        ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER)
      ).toLowerCase();
      if (
        renderer.includes('swiftshader') ||
        renderer.includes('llvmpipe') ||
        renderer.includes('adreno 5') ||
        renderer.includes('adreno 61') ||
        renderer.includes('mali-g5') ||
        renderer.includes('mali-t') ||
        renderer.includes('intel hd')
      ) {
        gpuTier = 'low';
      } else if (
        renderer.includes('rtx') ||
        renderer.includes('rx 6') ||
        renderer.includes('rx 7') ||
        renderer.includes('apple m') ||
        renderer.includes('gtx 1080') ||
        renderer.includes('gtx 16')
      ) {
        gpuTier = 'high';
      }
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    // Ignore probe errors gracefully
  }

  if (gpuTier === 'low' || (isTouchDevice && (cores <= 4 || memGB <= 3)) || (smallScreen && memGB <= 4)) {
    return {
      isTouchDevice,
      recommendedQuality: 'LOW',
      reason: isTouchDevice ? 'Entry-level mobile GPU / memory detected' : 'Software or low-tier GPU detected',
    };
  }

  if (!isTouchDevice && gpuTier === 'high' && cores >= 8 && memGB >= 16) {
    return {
      isTouchDevice: false,
      recommendedQuality: 'HIGH',
      reason: 'High-memory desktop GPU detected',
    };
  }

  return {
    isTouchDevice,
    recommendedQuality: 'MEDIUM',
    reason: isTouchDevice ? 'Balanced mobile profile' : 'Balanced desktop profile',
  };
}
