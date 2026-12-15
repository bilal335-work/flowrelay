export interface AttemptRecord {
  id: string;
  deliveryId: string;
  attemptNumber: number;
  isReplay: boolean;
  requestUrl: string;
  requestHeadersJson: string;
  requestBody: string;
  responseStatus: number | null;
  responseBodySnippet: string | null;
  durationMs: number;
  success: boolean;
  errorMessage: string | null;
  attemptedAt: string;
}

export interface DeliveryRecord {
  id: string;
  eventId: string;
  destinationId: string;
  idempotencyKey: string;
  status: string;
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  lastStatusCode: number | null;
  deliveredAt: string | null;
  replayCount: number;
  destination: {
    id: string;
    name: string;
    url: string;
    isSimulated: boolean;
  };
  attempts: AttemptRecord[];
}

export interface EventRecord {
  id: string;
  endpointId: string;
  idempotencyKey: string | null;
  sourceIp: string | null;
  headersJson: string;
  rawBody: string;
  contentType: string | null;
  signatureHeader: string | null;
  signatureStatus: string;
  status: string;
  receivedAt: string;
  endpoint: {
    id: string;
    name: string;
    slug: string;
  };
  deliveries: DeliveryRecord[];
}

export interface DestinationRecord {
  id: string;
  endpointId: string;
  name: string;
  url: string;
  active: boolean;
  isSimulated: boolean;
  customHeadersJson: string;
  filterRulesJson: string;
  fieldMapJson: string;
  mapMode: string;
  maxAttempts: number;
  timeoutMs: number;
  createdAt: string;
}

export interface EndpointRecord {
  id: string;
  workspaceId: string;
  name: string;
  slug: string;
  description: string | null;
  signingSecret: string;
  requireSignature: boolean;
  active: boolean;
  createdAt: string;
  destinations: DestinationRecord[];
  _count?: {
    events: number;
  };
}

export interface DashboardStats {
  received: number;
  delivered: number;
  failed: number;
  retrying: number;
  deadLetterCount: number;
}
