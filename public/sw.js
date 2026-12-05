// Empty service worker - prevents 404 compilation delay
// If you need PWA features, implement them here
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', () => self.clients.claim());