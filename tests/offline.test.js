import { readFileSync } from 'node:fs'
import { expect, test } from 'vitest'

// Runs public/sw.js with a fake browser whose network is down, and returns what it answers to a request.
function offlineAnswer(request) {
  const listeners = {}
  const self = { addEventListener: (type, listener) => (listeners[type] = listener) }
  const caches = { match: async (url) => `cached ${url}` }
  const fetch = () => Promise.reject(new TypeError('Failed to fetch'))
  new Function('self', 'caches', 'fetch', readFileSync('public/sw.js', 'utf8'))(self, caches, fetch)
  let answer
  listeners.fetch({ request, respondWith: (response) => (answer = response) })
  return answer
}

test('without network, opening the app shows the page kept on the phone', async () => {
  expect(await offlineAnswer({ mode: 'navigate' })).toBe('cached ./')
})
test('data and files are left to the browser, never kept by the service worker', () => {
  expect(offlineAnswer({ mode: 'cors' })).toBeUndefined()
})
test('without its configuration, the app shows a message instead of starting in demo mode', () => {
  expect(readFileSync('index.html', 'utf8')).toMatch(/<script src="\.\/config\.js" onerror=/)
  expect(readFileSync('src/main.jsx', 'utf8')).toMatch(/if \(globalThis\.APP_CONFIG\) \{\s+installErrorReporter\(\)/)
})
