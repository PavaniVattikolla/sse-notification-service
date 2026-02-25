# SSE Notification Service - Live Demo Guide

## Quick Start

Start the service with one command:

```bash
docker-compose up
```

This will start both the PostgreSQL database and the Node.js application. The service will be available at `http://localhost:8080`.

## API Endpoints Overview

### 1. Health Check
```
GET /health
```
Returns: `ok`

### 2. Publish Event
```
POST /api/events/publish
Content-Type: application/json

{
  "channel": "news",
  "eventType": "article_published",
  "payload": { "title": "Breaking News", "content": "...", "id": 123 }
}
```

Returns: 202 Accepted

### 3. Subscribe to Channel
```
POST /api/subscribe
Content-Type: application/json

{
  "userId": 1,
  "channel": "news"
}
```

Returns: 204 No Content

### 4. Unsubscribe from Channel
```
POST /api/unsubscribe
Content-Type: application/json

{
  "userId": 1,
  "channel": "news"
}
```

Returns: 204 No Content

### 5. Get User Subscriptions
```
GET /api/subscriptions?userId=1
```

Returns:
```json
["news", "sports"]
```

### 6. Stream SSE Events (Real-Time)
```
GET /api/stream?userId=1&channels=news,sports
```

**Headers to send:**
- Last-Event-ID: (optional) for replaying missed events

Returns: Server-Sent Events stream with format:
```
id: 1
event: article_published
data: {"title":"Breaking News","content":"...","id":123}

: heartbeat

id: 2
event: update
data: {"status":"updated"}
```

### 7. Event History
```
GET /api/events/history?channel=news&afterId=0&limit=50
```

Returns: Array of events with pagination

### 8. Active Connections
```
GET /api/active-connections
```

Returns: List of currently connected users and their subscribed channels

## Live Demo Steps

### Step 1: Start the Service
```bash
docker-compose up
```
Wait for the database to be ready and the app to start listening on port 8080.

### Step 2: Test Health Check
```bash
curl http://localhost:8080/health
```
Expected: `ok`

### Step 3: Subscribe User 1 to 'news' Channel
```bash
curl -X POST http://localhost:8080/api/subscribe \
  -H "Content-Type: application/json" \
  -d '{"userId": 1, "channel": "news"}'
```

### Step 4: Open an SSE Stream in Terminal 1
```bash
curl --no-buffer http://localhost:8080/api/stream?userId=1&channels=news
```
This will keep the connection open, ready to receive events.

### Step 5: Publish Events from Terminal 2
While the stream is running, publish events:

```bash
curl -X POST http://localhost:8080/api/events/publish \
  -H "Content-Type: application/json" \
  -d '{
    "channel": "news",
    "eventType": "article_published",
    "payload": {"title": "Breaking: New Policy", "author": "John Doe", "timestamp": "2026-02-25"}
  }'
```

You should see the event appear in Terminal 1's stream immediately!

### Step 6: Test Event Replay
Note the event ID from the stream (e.g., `id: 5`). Then reconnect with that ID to get all events since then:

```bash
curl --no-buffer -H "Last-Event-ID: 5" http://localhost:8080/api/stream?userId=1&channels=news
```

This will first replay all events with ID > 5, then continue streaming new events.

### Step 7: Check Event History
```bash
curl http://localhost:8080/api/events/history?channel=news
```

You'll see all events ever published to the news channel, persisted in the database.

### Step 8: Monitor Active Connections
```bash
curl http://localhost:8080/api/active-connections
```

Shows which users are currently connected and what channels they're listening to.

## Key Features Demonstrated

1. **Real-Time Streaming**: Events are pushed to clients over HTTP long-polling (SSE)
2. **Event Persistence**: All events are stored in PostgreSQL
3. **Automatic Replay**: Clients can reconnect and get missed events
4. **Heartbeat**: Server sends heartbeat every 30 seconds to keep connections alive
5. **Channel-Based Filtering**: Users only receive events for channels they're subscribed to
6. **Multi-User Support**: Multiple users can stream from the same channel simultaneously

## Database Schema

### Users Table
```sql
CREATE TABLE users (
  id SERIAL PRIMARY KEY,
  username VARCHAR(255) NOT NULL UNIQUE
);
```

### Events Table
```sql
CREATE TABLE events (
  id BIGSERIAL PRIMARY KEY,
  channel VARCHAR(255) NOT NULL,
  event_type VARCHAR(255) NOT NULL,
  payload JSONB NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);
CREATE INDEX idx_events_channel_id ON events(channel, id);
```

### User Subscriptions Table
```sql
CREATE TABLE user_subscriptions (
  user_id INTEGER NOT NULL REFERENCES users(id),
  channel VARCHAR(255) NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
  UNIQUE(user_id, channel)
);
```

## Testing with Multiple Clients

Open multiple terminal windows to test concurrent connections:

**Terminal 1 - User 1 listening to news:**
```bash
curl --no-buffer http://localhost:8080/api/stream?userId=1&channels=news
```

**Terminal 2 - User 2 listening to news:**
```bash
curl --no-buffer http://localhost:8080/api/stream?userId=2&channels=news
```

**Terminal 3 - Publish events:**
```bash
curl -X POST http://localhost:8080/api/events/publish \
  -H "Content-Type: application/json" \
  -d '{"channel": "news", "eventType": "update", "payload": {"msg": "Event for both users"}}'
```

Both Terminal 1 and 2 should receive the event in real-time!

## Architecture Highlights

- **In-Memory Connections**: Active SSE connections stored in a Map for quick lookup
- **Database Persistence**: PostgreSQL stores all events for replay and history
- **Heartbeat Mechanism**: Prevents client disconnection due to idle timeout
- **Efficient Indexing**: `(channel, id)` index for fast replay queries
- **Docker Containerization**: Both app and database run in isolated containers

## Troubleshooting

**Connection refused:**
Ensure Docker is running and containers have started: `docker-compose ps`

**Database not ready:**
The app waits for DB healthcheck. Check logs: `docker-compose logs db`

**No heartbeat received:**
Heartbeat is sent every 30 seconds (`: heartbeat` comment). Normal behavior.

**Events not replaying:**
Ensure Last-Event-ID header matches an existing event ID in the database.

## Repository Links

- **GitHub Repository**: https://github.com/PavaniVattikolla/sse-notification-service
- **Live Testing**: http://localhost:8080

## Implementation Stack

- **Runtime**: Node.js
- **Framework**: Express.js
- **Database**: PostgreSQL 13
- **Containerization**: Docker & Docker Compose
- **Languages**: JavaScript, SQL

---

**Demo Status**: Ready for live testing! Start with `docker-compose up` and follow the steps above.
