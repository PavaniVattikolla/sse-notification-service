-- initialize schema for events and subscriptions

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    username VARCHAR(255) NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
    id BIGSERIAL PRIMARY KEY,
    channel VARCHAR(255) NOT NULL,
    event_type VARCHAR(255) NOT NULL,
    payload JSONB NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW()
);

-- index on channel and id for replay performance
CREATE INDEX IF NOT EXISTS idx_events_channel_id ON events(channel, id);

CREATE TABLE IF NOT EXISTS user_subscriptions (
    user_id INTEGER NOT NULL,
    channel VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT NOW(),
    PRIMARY KEY (user_id, channel)
);

-- seed some users
INSERT INTO users (username) VALUES ('alice') ON CONFLICT DO NOTHING;
INSERT INTO users (username) VALUES ('bob') ON CONFLICT DO NOTHING;

-- seed subscriptions
INSERT INTO user_subscriptions (user_id, channel)
VALUES
    (1, 'public'),
    (1, 'news'),
    (2, 'public')
ON CONFLICT DO NOTHING;

-- seed some events
INSERT INTO events (channel, event_type, payload) VALUES 
    ('public', 'SYSTEM_ALERT', '{"message": "welcome to the public channel"}'),
    ('news', 'NEWS_UPDATE', '{"headline": "breaking news"}');
