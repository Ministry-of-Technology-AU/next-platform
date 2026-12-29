'use client';

import { useEffect } from 'react';
import { useTour } from '@/components/guided-tour';

// Bump the version when the tour changes so returning users see it again.
const STORAGE_KEY = 'ASHOKA_WIKI_TOUR_SEEN_V1';

/** Starts the Ashoka Wiki tour on a student's first visit. The navbar help button replays it. */
export function TourManager() {
  const { startTour } = useTour();

  useEffect(() => {
    let seen = false;
    try {
      seen = localStorage.getItem(STORAGE_KEY) === 'true';
    } catch {
      // Storage can be blocked. Treat as not seen.
    }
    if (seen) return;

    // Do not start the browse tour over a shared document link.
    if (new URLSearchParams(window.location.search).has('doc')) return;

    // Wait a moment so every TourStep on the page has registered.
    const timer = setTimeout(() => {
      startTour();
      try {
        localStorage.setItem(STORAGE_KEY, 'true');
      } catch {
        // Ignore. The tour still runs this time.
      }
    }, 1000);
    return () => clearTimeout(timer);
  }, [startTour]);

  return null;
}
