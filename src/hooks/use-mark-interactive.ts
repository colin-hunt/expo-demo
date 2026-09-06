import { useObserve } from 'expo-observe';
import { useEffect, useRef } from 'react';

/**
 * Reports a screen as interactive to expo-observe, once.
 *
 * Every list screen reads from SQLite, so the frame worth measuring is the one
 * after the first query resolves rather than the one after mount — reporting on
 * mount would record a time-to-interactive that no user experienced. Pass the
 * flag that flips when the screen has its data.
 */
export function useMarkInteractive(isReady: boolean = true) {
  const { markInteractive } = useObserve();
  const hasReported = useRef(false);

  useEffect(() => {
    if (!isReady || hasReported.current) {
      return;
    }
    hasReported.current = true;
    markInteractive();
  }, [isReady, markInteractive]);
}
