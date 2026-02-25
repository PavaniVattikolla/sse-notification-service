# SSE Notification Service

This repository implements a real-time notification backend using Server-Sent Events (SSE). It persists events in a PostgreSQL database and supports replaying missed events on client reconnection. The service is fully containerized with Docker and configured via `docker-compose`.

## Features

- Publish events to named channels
- Manage user subscriptions to channels
- Stream live events over SSE with automatic reconnection and heartbeat support
- Replay missed events using `Last-Event-ID` header
- Simple in-memory connection management
- REST endpoints for history and active connection monitoring

## Prerequisites

- Docker & Docker Compose installed (for one-command setup)
- Node.js (for local development)

## Getting Started

1. **Clone the repository**
   ```sh
   git clone <repo-url> sse-notification-service
   cd sse-notification-service
   ```

2. **Environment Variables**
   Copy `.env.example` to `.env` and modify if needed.

3. **Run with Docker Compose**
   ```sh
   docker-compose up --build
   ```
   This will build the app image, start the PostgreSQL database, and run any seed scripts.
   The app will be available on port 8080.

4. **Health Check**
   ```sh
   curl http://localhost:8080/health
   ```

## API Endpoints

- `GET /api/stream?userId=<id>&channels=a,b` - connect to SSE stream
- `POST /api/events/publish` - publish an event
- `POST /api/subscribe` - subscribe a user to a channel
- `POST /api/unsubscribe` - unsubscribe a user
- `GET /api/subscriptions?userId=<id>` - list user channels
- `GET /api/events/history?channel=<>&afterId=<>` - query past events
- `GET /api/active-connections` - list current SSE connections

### SSE Event Format

Each message follows the `text/event-stream` spec:
```
id: <event-id>
event: <eventType>
data: <json payload>

```
Clients should reconnect automatically. To replay missed events, include the `Last-Event-ID` header when reconnecting.

## Database Schema

See `seeds/init.sql` for table definitions and sample data. Key tables:

- `events` - stores all published notifications
- `user_subscriptions` - tracks which channels users have subscribed to

## Submission Artifacts

- `Dockerfile` – application build image
- `docker-compose.yml` – orchestrates app and db
- `.env.example` – environment variable template
- `seeds/init.sql` – schema creation and sample data
- `submission.json` – test user IDs
- Source code under `src/`

## Testing the System

1. Start the service (via Docker Compose or locally with Node).
2. Connect an SSE client:
   ```sh
   curl --no-buffer "http://localhost:8080/api/stream?userId=1&channels=public" \
     -H "Accept: text/event-stream"
   ```
3. Publish an event:
   ```sh
   curl -X POST http://localhost:8080/api/events/publish \
     -H "Content-Type: application/json" \
     -d '{"channel":"public","eventType":"SYSTEM_ALERT","payload":{"message":"hello"}}' -v
   ```
4. You should see the event in the SSE client output and in the `events` table.

## Notes

- The in-memory connection map is suitable for single-instance demos. For production, consider Redis or another shared store.
- A heartbeat comment is sent every 25 seconds to prevent idle connections from closing.

---

Feel free to explore the code and modify as needed!
