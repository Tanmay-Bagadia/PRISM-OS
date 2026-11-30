import type { NanoDownloadStatus } from '../../src/types/prism';

export interface NativeNanoAvailability {
  supported: boolean;
  status: NanoDownloadStatus;
  downloadProgress: number;
  error?: string;
}

export interface NanoDownloadProgressEvent {
  progress: number;
  status: NanoDownloadStatus;
}

interface GeminiNanoBridgeNativeModule {
  checkAvailability(): Promise<NativeNanoAvailability>;
  generateText(prompt: string): Promise<string>;
  addListener?(
    eventName: 'onNanoDownloadProgress',
    listener: (event: NanoDownloadProgressEvent) => void
  ): { remove: () => void };
}

function getNativeModule(): GeminiNanoBridgeNativeModule | null {
  try {
    // Dynamic require so Node/Vitest and platforms without expo-modules-core degrade cleanly.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const core = require('expo-modules-core') as {
      requireOptionalNativeModule?: <T>(name: string) => T | null;
    };
    return core.requireOptionalNativeModule?.<GeminiNanoBridgeNativeModule>('GeminiNanoBridge') ?? null;
  } catch {
    return null;
  }
}

export async function checkAvailability(): Promise<NativeNanoAvailability> {
  const mod = getNativeModule();
  if (!mod) {
    return {
      supported: false,
      status: 'unavailable',
      downloadProgress: 0,
      error: 'Gemini Nano on-device bridge is unavailable on this platform',
    };
  }

  try {
    return await mod.checkAvailability();
  } catch (err: unknown) {
    return {
      supported: false,
      status: 'error',
      downloadProgress: 0,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function generateText(prompt: string): Promise<string> {
  const mod = getNativeModule();
  if (!mod) {
    throw new Error('Gemini Nano on-device bridge is unavailable on this platform');
  }
  return mod.generateText(prompt);
}

export function addDownloadProgressListener(
  listener: (event: NanoDownloadProgressEvent) => void
): () => void {
  const mod = getNativeModule();
  if (!mod?.addListener) {
    return () => {};
  }
  const sub = mod.addListener('onNanoDownloadProgress', listener);
  return () => sub.remove();
}
