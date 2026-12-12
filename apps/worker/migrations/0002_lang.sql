-- Language of the notification text. Existing subscriptions (and app versions that don't send it) are Dutch.
ALTER TABLE subscriptions ADD COLUMN lang TEXT NOT NULL DEFAULT 'nl';
