require('dotenv').config();
const express = require('express');
const db = require('./db');
const { v4: uuidv4 } = require('uuid');

const app = express();
app.use(express.json());

const PORT = process.env.PORT || 8080;

// in-memory structures
// Map of userId -> { res, channels: Set }
const connections = new Map();

function sendSse(res, event) {
  // event: { id, eventType, data }
  if (event.id !== undefined) {
    res.write(`id: ${event.id}\n`);
  }
  if (event.eventType) {
    res.write(`event: ${event.eventType}\n`);
  }
  const payload = typeof event.data === 'string' ? event.data : JSON.stringify(event.data);
  res.write(`data: ${payload}\n\n`);
}

function sendHeartbeat(res) {
  res.write(': heartbeat\n\n');
}

// helper to push event to relevant open connections
function pushEventToChannel(channel, event) {
  // iterate through connections and send to those listening to this channel
  for (const [userId, client] of connections.entries()) {
    if (client.channels && client.channels.has(channel)) {
      try {
        sendSse(client.res, event);
      } catch (err) {
        console.error('error sending event to user', userId, err);
      }
    }
  }
}

// health check
app.get('/health', (req, res) => {
  res.send('ok');
});

// SSE stream endpoint
app.get('/api/stream', async (req, res) => {
  const { userId, channels } = req.query;
  if (!userId) {
    return res.status(400).json({ error: 'userId query parameter required' });
  }
  const channelList = channels ? channels.split(',').map((c) => c.trim()).filter(Boolean) : [];

  // verify user exists (simple auth)
  try {
    const { rows } = await db.query('SELECT id FROM users WHERE id = $1', [userId]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'user not found' });
    }
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'database error' });
  }

  // setup SSE response
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders();

  // send initial comment to establish
  sendHeartbeat(res);

  // if Last-Event-ID header exists, replay events
  const lastEventId = req.header('Last-Event-ID');
  if (lastEventId) {
    try {
      const afterId = parseInt(lastEventId, 10);
      if (!isNaN(afterId)) {
        if (channelList.length > 0) {
          const query = `SELECT * FROM events WHERE channel = ANY($1) AND id > $2 ORDER BY id ASC`;
          const { rows } = await db.query(query, [channelList, afterId]);
          for (const row of rows) {
            sendSse(res, { id: row.id, eventType: row.event_type, data: row.payload });
          }
        }
      }
    } catch (err) {
      console.error('replay error', err);
    }
  }

  // record connection
  connections.set(userId, { res, channels: new Set(channelList) });

  // setup heartbeat interval
  const heartbeatInterval = setInterval(() => {
    sendHeartbeat(res);
  }, 25000);

  // cleanup on close
  req.on('close', () => {
    clearInterval(heartbeatInterval);
    connections.delete(userId);
  });
});

// publish endpoint
app.post('/api/events/publish', async (req, res) => {
  const { channel, eventType, payload } = req.body;
  if (!channel || !eventType || payload === undefined) {
    return res.status(400).json({ error: 'channel, eventType, and payload required' });
  }

  try {
    const insert = await db.query(
      'INSERT INTO events(channel, event_type, payload) VALUES($1,$2,$3) RETURNING id, created_at',
      [channel, eventType, payload]
    );
    const event = { id: insert.rows[0].id, eventType, data: payload };
    pushEventToChannel(channel, event);
    res.status(202).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'could not publish event' });
  }
});

// subscribe endpoint
app.post('/api/subscribe', async (req, res) => {
  const { userId, channel } = req.body;
  if (!userId || !channel) {
    return res.status(400).json({ error: 'userId and channel required' });
  }
  try {
    await db.query(
      'INSERT INTO user_subscriptions(user_id, channel) VALUES($1,$2) ON CONFLICT DO NOTHING',
      [userId, channel]
    );
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'could not subscribe' });
  }
});

// unsubscribe endpoint
app.post('/api/unsubscribe', async (req, res) => {
  const { userId, channel } = req.body;
  if (!userId || !channel) {
    return res.status(400).json({ error: 'userId and channel required' });
  }
  try {
    await db.query('DELETE FROM user_subscriptions WHERE user_id=$1 AND channel=$2', [userId, channel]);
    res.status(204).end();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'could not unsubscribe' });
  }
});

// list channels for a user
app.get('/api/subscriptions', async (req, res) => {
  const { userId } = req.query;
  if (!userId) {
    return res.status(400).json({ error: 'userId query param required' });
  }
  try {
    const { rows } = await db.query('SELECT channel FROM user_subscriptions WHERE user_id=$1', [userId]);
    res.json(rows.map((r) => r.channel));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'could not list subscriptions' });
  }
});

// history endpoint
app.get('/api/events/history', async (req, res) => {
  const { channel, afterId } = req.query;
  if (!channel) {
    return res.status(400).json({ error: 'channel query param required' });
  }
  let queryStr = 'SELECT * FROM events WHERE channel=$1';
  const params = [channel];
  if (afterId) {
    queryStr += ' AND id>$2';
    params.push(afterId);
  }
  queryStr += ' ORDER BY id ASC';
  try {
    const { rows } = await db.query(queryStr, params);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'could not query history' });
  }
});

// active connections endpoint
app.get('/api/active-connections', (req, res) => {
  const output = [];
  for (const [userId, client] of connections.entries()) {
    output.push({ userId, channels: Array.from(client.channels) });
  }
  res.json(output);
});

app.listen(PORT, () => {
  console.log(`Server listening on port ${PORT}`);
});
