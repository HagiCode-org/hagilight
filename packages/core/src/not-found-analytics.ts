import { capturePostHogEvent, referrerDomain } from './posthog-events.js';

/**
 * One `not_found_viewed` event per page view. Loaded on demand by `NotFoundRedirect.astro`, so a page that
 * does not send analytics ships none of this code. Silent when PostHog is off or consent is not granted.
 */
export function captureNotFoundViewed(): void {
  try {
    capturePostHogEvent('not_found_viewed', {
      path: window.location.pathname,
      referrer_domain: referrerDomain(document.referrer),
    });
  } catch {
    // Analytics must never break the 404 page.
  }
}
