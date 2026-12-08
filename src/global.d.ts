type PendoMetadataValue = string | number | boolean | string[];

interface PendoIdentity {
  visitor: { id: string; [key: string]: PendoMetadataValue };
  account?: { id: string; [key: string]: PendoMetadataValue };
}

interface PendoAgent {
  initialize: (options: PendoIdentity) => void;
  identify: (options: PendoIdentity) => void;
  // Not stubbed by the install snippet, so it is undefined until the agent script loads.
  clearSession?: () => void;
}

declare const pendo: PendoAgent;
