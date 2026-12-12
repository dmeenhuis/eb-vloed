// Push handlers, loaded into the generated (Workbox) service worker via importScripts.

self.addEventListener('push', (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    // Not JSON: fall back to the default reminder text (the worker always sends the text in the user's language).
  }
  event.waitUntil(
    self.registration.showNotification(data.title || 'Eb & Vloed', {
      body: data.body || 'Hoe was je dag? Vul je dagboek even in.',
      icon: 'pwa-192x192.png',
      badge: 'notification-badge.png',
      tag: data.tag || 'daily-reminder',
      lang: data.lang || 'nl',
      data: { url: data.url || './#/' },
    }),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || './#/', self.registration.scope).href
  event.waitUntil(
    self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(async (clients) => {
      const client = clients.find((c) => c.url.startsWith(self.registration.scope))
      if (client) {
        await client.focus()
        return client.navigate(url).catch(() => client)
      }
      return self.clients.openWindow(url)
    }),
  )
})
