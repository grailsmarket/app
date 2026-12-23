import assert from 'node:assert/strict'
import { test } from 'node:test'
import { configureStore } from '@reduxjs/toolkit'
import { createProfileWidgetStore } from '../../context/ProfileWidgetProvider'
import { resolveLookup } from './resolveLookup'
import { activityEventTypes, commentAuthorLookup, resolvedCommentAuthor } from './widgetSettings'
import { PROFILE_TABS } from '@/constants/domains/portfolio/tabs'
import reducer from '@/state/reducers'
import { changeTab, setUserId } from '@/state/reducers/portfolio/profile'
import { openProfileFilters } from '@/state/reducers/filters/profileFilters'
import { selectProfileDomainsFilters, setSearch } from '@/state/reducers/filters/profileDomainsFilters'
import { setFilterPanelOpen } from '@/state/reducers/filterPanel'
import { setViewType } from '@/state/reducers/view'

test('embedded profile widgets isolate tabs, filters and display mode while sharing the current account', () => {
  const app = configureStore({ reducer })
  const a = createProfileWidgetStore(app)
  const b = createProfileWidgetStore(app)
  const address = '0x1111111111111111111111111111111111111111'
  for (const store of [app, a, b]) store.dispatch(openProfileFilters({ address, restoreScroll: false }))
  a.dispatch(setSearch('alpha'))
  b.dispatch(setSearch('beta'))
  a.dispatch(changeTab(PROFILE_TABS[1]))
  a.dispatch(setFilterPanelOpen(true))
  a.dispatch(setViewType('list'))

  assert.equal(selectProfileDomainsFilters(a.getState()).search, 'alpha')
  assert.equal(selectProfileDomainsFilters(b.getState()).search, 'beta')
  assert.equal(selectProfileDomainsFilters(app.getState()).search, '')
  assert.deepEqual(a.getState().profile.profile.selectedTab, PROFILE_TABS[1])
  for (const store of [app, b]) {
    assert.deepEqual(store.getState().profile.profile.selectedTab, PROFILE_TABS[0])
    assert.equal(store.getState().view.viewType, 'grid')
    assert.equal(store.getState().filterPanel.open, false)
  }
  app.dispatch(setUserId(22))
  assert.equal(a.getState().profile.profile.userId, 22)
  assert.equal(b.getState().profile.profile.userId, 22)
})

test('dashboard lookups normalize shorthand and validate identifiers supplied in shared layouts', () => {
  assert.equal(resolveLookup(' Example '), 'example.eth')
  assert.equal(resolveLookup('foo.example.eth'), 'foo.example.eth')
  const address = '0xAbCd111111111111111111111111111111111111'
  assert.equal(resolveLookup(address, true), address.toLowerCase())
  assert.equal(resolveLookup('example/test.eth'), null)
  assert.equal(resolveLookup('..'), null)
  assert.equal(resolveLookup(''), null)
})

test('legacy registration and mint filters share one event for history and live updates', () => {
  assert.deepEqual(activityEventTypes(['registration']), ['mint'])
  assert.deepEqual(activityEventTypes(['sold', 'registration', 'mint', 'renewal']), ['sold', 'mint', 'renewal'])
  assert.deepEqual(activityEventTypes([]), [])
})

test('comment filters accept clears, complete addresses and only the current resolved ENS name', () => {
  const address = '0xAbCd111111111111111111111111111111111111'
  assert.equal(commentAuthorLookup('   '), '')
  assert.equal(resolvedCommentAuthor(commentAuthorLookup(address), ''), address.toLowerCase())
  for (const draft of ['0x1234', 'alice', 'alice.', 'alice..eth', 'a/b.eth', '../other']) {
    assert.equal(commentAuthorLookup(draft), null)
    assert.equal(resolvedCommentAuthor(commentAuthorLookup(draft), 'alice.eth', address), undefined)
  }
  const name = commentAuthorLookup(' Bob.eth ')
  assert.equal(name, 'bob.eth')
  assert.equal(resolvedCommentAuthor(name, 'alice.eth', address), undefined)
  assert.equal(resolvedCommentAuthor(name, 'bob.eth'), undefined)
  assert.equal(resolvedCommentAuthor(name, 'bob.eth', address), address)
})
