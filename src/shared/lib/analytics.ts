type TrackPropertyValue = string | number | boolean;

export type TrackProperties = Record<string, TrackPropertyValue>;

interface PendoAgent {
  track: (eventName: string, properties?: TrackProperties) => void;
}

declare global {
  interface Window {
    pendo?: PendoAgent;
  }
}

// Sends a Pendo Track Event. Safe to call when the Pendo agent isn't loaded,
// and never lets an analytics failure interrupt the user's flow.
export function trackEvent(eventName: string, properties?: TrackProperties): void {
  try {
    window.pendo?.track(eventName, properties);
  } catch {
    // Analytics must never break the app.
  }
}
