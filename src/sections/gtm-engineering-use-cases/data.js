export const useCases = [
  {
    "name": "Live Dashboard",
    "description": "Track received events, delivery health, retries, and dead-letter counts in one SQLite-backed console.",
    "textWidth": 520,
    "color": "rgb(59, 211, 253)",
    "images": [
      {
        "src": "/screenshots/dashboard.png",
        "alt": "FlowRelay dashboard showing 24-hour webhook traffic strip, event counts, and quick test sender.",
        "className": "fr-shot"
      }
    ],
    "mobile": "/screenshots/dashboard.png",
    "tabColor": "rgb(170, 235, 253)"
  },
  {
    "name": "Event Inspector",
    "description": "Inspect raw inbound headers, HMAC status, transformed JSON, and every delivery attempt side by side.",
    "textWidth": 520,
    "color": "rgb(238, 247, 115)",
    "images": [
      {
        "src": "/screenshots/event-inspector.png",
        "alt": "FlowRelay event inspector showing packet trace, raw JSON payload, and delivery attempt logs.",
        "className": "fr-shot"
      }
    ],
    "mobile": "/screenshots/event-inspector.png",
    "tabColor": "rgb(238, 247, 115)"
  },
  {
    "name": "Dead Letter Queue",
    "description": "Isolate deliveries that exhaust automatic retries and replay them in one click once receivers recover.",
    "textWidth": 544,
    "color": "rgb(161, 123, 249)",
    "images": [
      {
        "src": "/screenshots/dead-letters.png",
        "alt": "FlowRelay dead letter queue showing failed HTTP 502 deliveries and manual replay button.",
        "className": "fr-shot"
      }
    ],
    "mobile": "/screenshots/dead-letters.png",
    "tabColor": "rgb(200, 187, 251)"
  },
  {
    "name": "Routing & Filters",
    "description": "Attach dot-path filter rules and field mappings to each destination without writing glue scripts.",
    "textWidth": 512,
    "color": "rgb(255, 119, 20)",
    "images": [
      {
        "src": "/screenshots/endpoint-settings.png",
        "alt": "FlowRelay endpoint settings showing signing secret, destination filter rules, and field mappings.",
        "className": "fr-shot"
      }
    ],
    "mobile": "/screenshots/endpoint-settings.png",
    "tabColor": "rgb(252, 201, 171)"
  },
  {
    "name": "HMAC Signing",
    "description": "Verify X-FlowRelay-Signature on every inbound post and rotate endpoint secrets whenever needed.",
    "textWidth": 512,
    "color": "rgb(190, 223, 254)",
    "images": [
      {
        "src": "/screenshots/endpoint-settings.png",
        "alt": "FlowRelay endpoint settings with HMAC signing secret controls and signature enforcement switch.",
        "className": "fr-shot"
      }
    ],
    "mobile": "/screenshots/endpoint-settings.png",
    "tabColor": "rgb(190, 223, 254)"
  },
  {
    "name": "Auto Retries",
    "description": "Recover from 503 blips automatically using 2s, 4s, and 8s exponential backoff and atomic SQLite locks.",
    "textWidth": 528,
    "color": "rgb(251, 68, 80)",
    "images": [
      {
        "src": "/screenshots/event-inspector.png",
        "alt": "FlowRelay inspector displaying attempt 1 HTTP 503 retry followed by attempt 2 HTTP 200 OK.",
        "className": "fr-shot"
      }
    ],
    "mobile": "/screenshots/event-inspector.png",
    "tabColor": "rgb(252, 186, 190)"
  },
  {
    "name": "Test Sender",
    "description": "Fire signed, tampered, or deduplicated test webhooks locally against three built-in simulated receivers.",
    "textWidth": 512,
    "color": "rgb(255, 112, 210)",
    "images": [
      {
        "src": "/screenshots/test-sender.png",
        "alt": "FlowRelay test sender composer with scenario preset pills and live delivery trace.",
        "className": "fr-shot"
      }
    ],
    "mobile": "/screenshots/test-sender.png",
    "tabColor": "rgb(248, 185, 228)"
  }
];
