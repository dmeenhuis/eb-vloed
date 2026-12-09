-- Push subscriptions for the daily reminder. Contains no diary data: only where to send the push and when.
CREATE TABLE subscriptions (
  id TEXT PRIMARY KEY,          -- SHA-256 of the endpoint
  endpoint TEXT NOT NULL,
  p256dh TEXT NOT NULL,
  auth TEXT NOT NULL,
  time TEXT NOT NULL,           -- local time, HH:MM
  timezone TEXT NOT NULL,       -- IANA time zone
  days TEXT NOT NULL,           -- weekdays, e.g. "1,2,3,4,5,6,7" (1 = Monday)
  next_at INTEGER NOT NULL,     -- next reminder, epoch ms (UTC)
  last_test_at INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX subscriptions_next_at ON subscriptions (next_at);
