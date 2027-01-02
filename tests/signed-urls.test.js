import { expect, it } from 'vitest'
import { signedUrls } from '../src/modules/shared/signedUrls.js'

const MINUTE = 60_000

function setup() {
  let time = 0
  const asked = []
  const urls = signedUrls(async (paths) => {
    asked.push(paths)
    return paths.map((path) => ({ path, signedUrl: path === 'gone' ? '' : `${path}?token=${asked.length}` }))
  }, () => time)
  return { urls, asked, wait: (minutes) => (time += minutes * MINUTE) }
}

it('gives the same link again, and asks only for the new photos', async () => {
  const { urls, asked } = setup()
  await urls(['a', 'a', null])
  expect(await urls(['a', 'b'])).toEqual({ a: 'a?token=1', b: 'b?token=2' })
  expect(asked).toEqual([['a'], ['b']])
})

it('asks for another link after 30 minutes', async () => {
  const { urls, wait } = setup()
  await urls(['a'])
  wait(29)
  expect(await urls(['a'])).toEqual({ a: 'a?token=1' })
  wait(1)
  expect(await urls(['a'])).toEqual({ a: 'a?token=2' })
})

it('leaves out a photo that is gone, and asks nothing without photos', async () => {
  const { urls, asked } = setup()
  expect(await urls(['gone'])).toEqual({})
  expect(await urls([undefined])).toEqual({})
  expect(asked).toHaveLength(1)
})
