import type { NanoAvailability } from '../../types/prism';
import {
  addDownloadProgressListener,
  checkAvailability,
} from '../../../modules/gemini-nano-bridge';

/**
 * Checks whether on-device Gemini Nano (Android AICore / Firebase AI On-Device)
 * is available, downloading, or unavailable on this mobile device.
 */
export async function checkNanoAvailability(): Promise<NanoAvailability> {
  return checkAvailability();
}

/**
 * Continuously monitors Gemini Nano download progress or availability changes.
 * Returns an unsubscribe teardown function.
 */
export function monitorNanoDownload(
  onProgress: (status: NanoAvailability) => void
): () => void {
  let isSubscribed = true;
  let intervalId: ReturnType<typeof setInterval> | null = null;
  let removeNativeListener: (() => void) | null = null;

  checkNanoAvailability().then((initial) => {
    if (!isSubscribed) return;
    onProgress(initial);

    if (initial.status === 'downloading') {
      removeNativeListener = addDownloadProgressListener((event) => {
        if (!isSubscribed) return;
        const progress = Math.min(1, Math.max(0, event.progress));
        onProgress({
          supported: true,
          status: progress >= 1 ? 'available' : event.status,
          downloadProgress: progress,
        });
      });

      intervalId = setInterval(async () => {
        if (!isSubscribed) return;
        const current = await checkNanoAvailability();
        onProgress(current);
        if (
          current.status === 'available' ||
          current.status === 'unavailable' ||
          current.status === 'error'
        ) {
          if (intervalId) {
            clearInterval(intervalId);
            intervalId = null;
          }
        }
      }, 3000);
    }
  });

  return () => {
    isSubscribed = false;
    if (removeNativeListener) {
      removeNativeListener();
      removeNativeListener = null;
    }
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  };
}
