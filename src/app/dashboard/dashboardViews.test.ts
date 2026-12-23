import assert from 'node:assert/strict'
import { test } from 'node:test'
import { communityHref, galleryPage } from './dashboardViews'

test('community pagination stays on the dashboard route and round-trips through the URL', () => {
  assert.equal(communityHref(), '/dashboard?view=community')
  for (const page of [1, 2, 100000]) {
    const url = new URL(communityHref(page), 'https://example.test')
    assert.equal(url.pathname, '/dashboard')
    assert.equal(url.searchParams.get('view'), 'community')
    assert.equal(galleryPage(url.searchParams.get('page')), page)
  }
})

test('old gallery links preserve valid pages and ignore out-of-range or malformed values', () => {
  assert.equal(communityHref(galleryPage('3')), '/dashboard?view=community&page=3')
  for (const input of [undefined, null, '', '0', '-1', '1.5', '100001', '2&view=private', 'invalid']) {
    assert.equal(communityHref(galleryPage(input)), communityHref())
  }
})
