import { expect, test, vi } from 'vitest'
import { copyNotice, noticeFor, noticeLinks, shareNotice } from '../src/modules/shared/ui/notice.js'

const failing = (name) => ({ share: () => Promise.reject(Object.assign(new Error(), { name })) })

test('the message carries the address of the record, whatever page it is written from', () => {
  expect(noticeFor('Incident déclaré.', '#/incidents/1', 'https://appli.test/#/incidents/new'))
    .toBe('Incident déclaré.\nOuvrir dans l’appli : https://appli.test/#/incidents/1')
})
test('the share sheet receives the whole message', async () => {
  const share = vi.fn(async () => {})
  expect(await shareNotice('Bonjour', { share })).toBe(true)
  expect(share).toHaveBeenCalledWith({ text: 'Bonjour' })
})
test('the links replace a share sheet that is missing or broken, not one that was closed', async () => {
  expect(await shareNotice('x', {})).toBe(false)
  expect(await shareNotice('x', failing('NotAllowedError'))).toBe(false)
  expect(await shareNotice('x', failing('AbortError'))).toBe(true)
})
test('a copy is only announced when the browser made it', async () => {
  expect(await copyNotice('x', { clipboard: { writeText: async () => {} } })).toBe(true)
  expect(await copyNotice('x', {})).toBe(false) // http
  expect(await copyNotice('x', { clipboard: { writeText: () => Promise.reject(new Error()) } })).toBe(false)
})
test('the links keep the # of the address and the line break', () => {
  for (const [, href] of noticeLinks('Sujet & co', 'a\nhttps://appli.test/#/incidents/1')) {
    expect(href).not.toContain('#')
    expect(new URL(href).searchParams.get(href.startsWith('mailto') ? 'body' : 'text')).toBe('a\nhttps://appli.test/#/incidents/1')
  }
})
