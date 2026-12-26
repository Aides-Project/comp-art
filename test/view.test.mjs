import test from 'node:test'
import assert from 'node:assert/strict'
import page from '../component/views/met.json' with { type: 'json' }

function flatten(nodes) {
  return nodes.flatMap(node => [node, ...flatten(node.children ?? [])])
}
const controls = flatten(page.layout)
const action = id => page.actions.find(a => a.id === id)
const section = (id, key) => controls.find(n =>
  n.type === 'result' && n.action === id && n.itemsKey === key)

// Mirror ComponentPage.parameters' single substitution. Provider text must stay literal.
function resolve(mapping, values) {
  if (Array.isArray(mapping)) return mapping.map(value => resolve(value, values))
  if (typeof mapping === 'object') return Object.fromEntries(Object.entries(mapping)
    .map(([key, value]) => [key, resolve(value, values)]))
  if (typeof mapping !== 'string' || !mapping.startsWith('$')) return mapping
  const value = mapping.slice(1).split('.').reduce((from, key) => from?.[key], values)
  if (value == null) throw new Error('Missing ' + mapping)
  return value
}

test('departments are explicit and search sends only user filters, never a saved or detail ID', () => {
  assert.equal(page.presentationVersion, 4)
  assert.deepEqual(action('departments').input, {})
  assert.deepEqual(section('departments', 'items').fields, ['displayName', 'departmentId'])
  const filters = {
    query: 'Rembrandt', artistOrCulture: 'true', departmentId: '9', medium: 'Etching',
    dateBegin: '1600', dateEnd: '1700', hasImages: 'true', limit: '3'
  }
  const state = { ...page.state, ...filters, objectID: '42' }
  assert.deepEqual(resolve(action('search').input, { state }), filters)
  assert.equal(page.state.limit, '100')
  for (const key of Object.keys(filters)) {
    assert.ok(controls.some(c => c.id === key && ['input', 'picker', 'search'].includes(c.type)))
  }
  assert.equal(controls.find(c => c.id === 'query').action, 'search')
  assert.deepEqual(controls.find(c => c.id === 'hasImages').options, ['true', 'false'])
  assert.deepEqual(resolve(action('search').input, { state: { ...page.state, medium: 'Etching' } }).query, '')
})

test('continuation requires the current search receipt, cannot replay from an edited draft', () => {
  const state = { ...page.state, query: 'print' }
  assert.equal(action('next').operation, 'search')
  assert.deepEqual(action('next').input, { ...action('search').input, cursor: '$result.next' })
  assert.ok(!Object.hasOwn(page.state, 'cursor'))
  for (const next of ['first-token', 'second-token']) {
    const input = resolve(action('next').input, { state, result: { next } })
    assert.equal(input.cursor, next)
    assert.equal(input.query, 'print')
  }
  // ComponentActionForm drops the receipt on every edit, also on an attempted read.
  for (const result of [undefined, { status: 'partial' }, { status: 'refine', total: 10001 }]) {
    assert.throws(() => resolve(action('next').input, { state, result }), /Missing \$result.next/)
  }
  for (const id of ['search', 'next']) {
    assert.deepEqual(section(id, 'items').fields, ['objectID'])
    assert.deepEqual(section(id, 'summary').fields, ['status', 'retryAfter', 'total', 'offset', 'refine', 'fetched'])
  }
})

test('empty, missing, timeout and backoff remain visible independently of item rows', () => {
  for (const id of ['departments', 'search', 'next', 'object']) {
    assert.ok(controls.some(n => n.type === 'button' && n.action === id))
    const { fields, columns } = section(id, 'summary')
    assert.equal(columns.fetched.timeZone, 'local')
    for (const status of ['empty', 'missing', 'timeout', 'offline', 'rateLimited', 'unavailable', 'partial']) {
      const row = { status, ...(status === 'rateLimited' && { retryAfter: 5 }) }
      const visible = Object.fromEntries(fields.filter(key => key in row).map(key => [key, row[key]]))
      assert.deepEqual(visible, row)
    }
  }
})

test('single-work request and receipt support the native preview and original-page review', () => {
  const request = action('object')
  assert.equal(request.operation, 'object')
  assert.deepEqual(request.input, { objectID: '$state.objectID' })
  assert.ok(controls.some(n => n.id === 'objectID' && n.required && n.action === 'object'))
  for (const objectID of ['1', '334627', '9999999999']) {
    assert.deepEqual(resolve(request.input, { state: { objectID, query: 'print' } }), { objectID })
  }
  const item = section('object', 'items')
  for (const key of ['title', 'objectID', 'accessionNumber', 'artistDisplayName', 'culture', 'objectDate',
    'medium', 'dimensions', 'department', 'creditLine', 'metadataDate', 'openImage', 'rightsAndReproduction',
    'objectURL', 'citation']) {
    assert.ok(item.fields.includes(key))
    assert.match(item.columns[key].label, /^@l10n:/)
  }
  assert.equal(item.columns.citation.format, 'lines')
  assert.doesNotMatch(JSON.stringify(page), /https?:|primaryImage|metImage|searchagent|objectagent|\$state\.cursor/)
  assert.ok(!controls.some(n => ['image', 'markdown'].includes(n.type) || n.reference || n.documents))
})

test('page load only reads local favorites and offset never becomes an outbound cursor', () => {
  assert.equal(page.dataSources.length, 1)
  const [read] = page.dataSources
  assert.equal(read.operation, 'saved')
  assert.equal(read.id, 'saved')
  for (const savedOffset of [0, 20, 40]) {
    const state = { ...page.state, savedOffset }
    assert.deepEqual(resolve(read.input, { state }), {
      limit: 20, offset: savedOffset, sort: 'fetched', descending: true
    })
    assert.ok(!Object.hasOwn(resolve(action('search').input, { state }), 'offset'))
  }
  assert.equal(page.state.savedOffset, 0)
  assert.ok(controls.some(n => n.id === 'savedOffset' && n.integer && n.required))
  assert.ok(!page.refresh && !page.chat)
})

test('save consumes a reviewed metadata projection, never image data or a draft field', () => {
  const data = { saved: { revision: 17 } }
  const form = { new: { id: '7ef07efc-52d2-4aaf-8723-6f8fb37a0bd0' }, data, state: { objectID: '99' } }
  const result = {
    source: 'met', language: 'en', favoriteTitle: '$state.objectID', favoriteID: '71',
    favoriteRevision: '2025-01-01T00:00:00Z', fetched: '2026-01-01T00:00:00Z',
    favoriteURL: 'https://www.metmuseum.org/art/collection/search/71',
    favoriteCitation: 'Synthetic print. At retrieval, metadata only.',
    items: [{ openImage: false, objectID: '71' }]
  }
  const mapping = action('save').input
  assert.deepEqual(resolve(mapping, { ...form, result }), {
    revision: 17,
    records: [{
      id: form.new.id, source: 'met', language: 'en', title: '$state.objectID', objectID: '71',
      revision: result.favoriteRevision, fetched: result.fetched,
      permalink: result.favoriteURL, citation: result.favoriteCitation
    }]
  })
  for (const invalid of [undefined, { ...result, favoriteID: undefined }, { status: 'partial', items: [] }]) {
    assert.throws(() => resolve(mapping, { ...form, result: invalid }), /Missing \$result/)
  }
  assert.throws(() => resolve(mapping, { ...form, data: {}, result }), /Missing \$data.saved.revision/)
})

test('same-title records keep independent identities and a versioned removal inside the selected row', () => {
  const table = controls.find(n => n.type === 'table' && n.source === 'saved')
  assert.ok(table.fields.includes('objectID') && table.fields.includes('citation'))
  assert.equal(controls.filter(n => n.action === 'remove' && n.type === 'button').length, 1)
  assert.ok(table.children.some(n => n.type === 'button' && n.action === 'remove'))
  const data = { saved: { revision: 17 } }
  const original = { title: 'Print', objectID: '71', id: 'row-a', version: 3 }
  const second = { ...original, objectID: '72', id: 'row-b', version: 1 }
  const mapping = action('remove').input
  assert.deepEqual(resolve(mapping, { data, row: original }), { revision: 17, id: 'row-a', version: 3 })
  assert.deepEqual(resolve(mapping, { data, row: second }), { revision: 17, id: 'row-b', version: 1 })
  assert.throws(() => resolve(mapping, { data, row: { id: 'row-b' } }), /Missing \$row.version/)
  assert.throws(() => resolve(mapping, { row: second, data: {} }), /Missing \$data.saved.revision/)
  for (const id of ['save', 'remove']) assert.deepEqual(section(id).fields, ['changed', 'revision'])
})

test('all page copy uses localizable references with distinct labels for static choices', () => {
  for (const node of [...controls, ...page.actions, ...page.dataSources, page]) {
    for (const key of ['title', 'text', 'name', 'accessibility', 'emptyState', 'errorState']) {
      if (node[key]) assert.match(node[key], /^@l10n:(page\.|view\.met\.)/)
    }
    if (node.options) {
      assert.equal(node.options.length, node.optionLabels.length)
      assert.equal(node.options.length, new Set(node.optionLabels).size)
      for (const label of node.optionLabels) assert.match(label, /^@l10n:page\./)
    }
    for (const field of node.fields ?? []) assert.match(node.columns[field].label, /^@l10n:page\./)
  }
})
