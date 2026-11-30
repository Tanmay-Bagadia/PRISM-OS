import { checkNanoAvailability } from './nanoStatus';

export type OnDeviceCapabilityStatus = 'AVAILABLE' | 'DOWNLOADABLE' | 'UNAVAILABLE';

export interface OnDeviceCapabilityReport {
  status: OnDeviceCapabilityStatus;
  engineLabel: string;
  plainEnglishSummary: string;
  enablementHint: string;
}

const PROBE_TIMEOUT_MS = 1500;
const ENABLEMENT_HINT =
  'On supported Android 14+ devices, enable Google AICore / Gemini Nano in system settings and ensure the on-device model is downloaded.';

function buildReport(status: OnDeviceCapabilityStatus): OnDeviceCapabilityReport {
  if (status === 'AVAILABLE') {
    return {
      status,
      engineLabel: 'Gemini Nano (On-Device)',
      plainEnglishSummary:
        'On-device Gemini Nano is ready on this device. Private notes can be processed locally without leaving your phone.',
      enablementHint: '',
    };
  }

  if (status === 'DOWNLOADABLE') {
    return {
      status,
      engineLabel: 'Gemini Nano (Downloadable)',
      plainEnglishSummary:
        'Your device supports built-in on-device AI, and the local model is downloading or ready to download.',
      enablementHint: ENABLEMENT_HINT,
    };
  }

  return {
    status: 'UNAVAILABLE',
    engineLabel: 'Local Deterministic Fallback',
    plainEnglishSummary:
      'On-device Gemini Nano is not active here. Local privacy checks still run on your device using built-in rules.',
    enablementHint: ENABLEMENT_HINT,
  };
}

async function probeAvailability(): Promise<OnDeviceCapabilityStatus> {
  const result = await checkNanoAvailability();
  if (result.status === 'available') return 'AVAILABLE';
  if (result.status === 'downloading') return 'DOWNLOADABLE';
  return 'UNAVAILABLE';
}

/**
 * Safely detects on-device Gemini Nano availability with a 1500ms timeout
 * so callers on simulators, iOS, or Node/Vitest never block or throw.
 */
export async function detectOnDeviceGeminiNano(): Promise<OnDeviceCapabilityReport> {
  let timerId: ReturnType<typeof setTimeout> | undefined;

  try {
    const timeoutPromise = new Promise<OnDeviceCapabilityStatus>((resolve) => {
      timerId = setTimeout(() => resolve('UNAVAILABLE'), PROBE_TIMEOUT_MS);
    });

    const status = await Promise.race([probeAvailability(), timeoutPromise]);
    return buildReport(status);
  } catch {
    return buildReport('UNAVAILABLE');
  } finally {
    if (timerId !== undefined) {
      clearTimeout(timerId);
    }
  }
}
