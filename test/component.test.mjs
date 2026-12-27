import { test } from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../component/component.json' with { type: 'json' }
import met from '../component/connectors/met.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const operations = Object.fromEntries(met.operations.map(op => [op.id, op]))
const host = met.operations.filter(op => op.execution.adapter === 'host')
const positive = operation => fixtures.filter(f => f.operation === operation && f.expect === 'accept')

test('Art declares a single no-login source on the v1 host', () => {
  assert.equal(manifest.id, 'art')
  assert.equal(manifest.schemaVersion, 1)
  assert.equal(manifest.version, '1.0.0')
  assert.equal(manifest.minAidesVersion, '0.8.6')
  assert.deepEqual(manifest.connectors.map(c => [c.id, c.entry]), [['met', 'connectors/met.json']])
  assert.equal(met.resources, undefined)
  assert.equal(met.connections, undefined)
  assert.equal(met.operations.length, Object.keys(operations).length)
})

test('Only selected native and model calls can reach The Met', () => {
  const search = ['query', 'artistOrCulture', 'medium', 'dateBegin', 'dateEnd', 'departmentId', 'hasImages', 'limit', 'cursor']
  const inputs = { departments: [], search, object: ['objectID'], searchagent: search, objectagent: ['objectID'] }
  assert.deepEqual(host.map(op => op.id).sort(), Object.keys(inputs).sort())
  for (const op of host) {
    const agent = op.id.endsWith('agent')
    assert.deepEqual(op.execution, {
      adapter: 'host', version: 1, capability: 'service', action: 'read', profile: { id: 'met' }
    })
    assert.deepEqual(op.availability, [agent ? 'agent' : 'view'])
    assert.deepEqual(op.effects, ['read', 'outbound'])
    assert.equal(op.connection, undefined)
    assert.equal(op.resources, undefined)
    assert.deepEqual(Object.keys(op.input.properties).sort(), inputs[op.id].sort())
    assert.equal(op.input.additionalProperties, false)
    assert.equal(op.output.additionalProperties, false)
    assert.equal('summary' in op.output.properties, !agent)
    assert.deepEqual(op.output.properties.source.enum, ['met'])
    assert.deepEqual(op.output.properties.language.enum, ['en'])
    for (const key of ['favoriteTitle', 'favoriteID', 'favoriteRevision', 'favoriteURL', 'favoriteCitation']) {
      assert.equal(key in op.output.properties, op.id === 'object')
    }
    assert.equal(op.output.properties.items.items.additionalProperties, false)
    assert.doesNotMatch(JSON.stringify(op), /primaryImage|additionalImages|imageURL|"png"/i)
  }
})

test('The model sees selected catalog fields, never preview links or raw rights remarks', () => {
  const native = operations.object.output.properties.items
  const model = operations.objectagent.output.properties.items
  const allowed = ['objectID', 'accessionNumber', 'title', 'artistDisplayName', 'objectDate',
    'medium', 'creditLine', 'metadataDate', 'objectURL', 'openImage', 'citation']
  assert.deepEqual(Object.keys(model.items.properties).sort(), allowed.sort())
  for (const shape of [native, model]) {
    assert.equal(shape.maxItems, 1)
    assert.deepEqual(shape.items.properties.openImage, { type: 'boolean' })
    assert.deepEqual(shape.items.required.sort(), Object.keys(shape.items.properties).sort())
  }
  for (const field of ['dimensions', 'culture', 'department', 'rightsAndReproduction']) {
    assert.equal(native.items.properties[field].type, 'string')
  }
})

test('Each operation has positive and rejected examples and all remote reads exercise recovery', () => {
  for (const op of met.operations) {
    assert.deepEqual(new Set(positive(op.id).map(row => row.caller)), new Set(op.availability))
    const denials = fixtures.filter(row => row.operation === op.id && row.expect === 'deny')
    assert.ok(denials.length)
    if (op.execution.adapter !== 'host') continue
    for (const caller of ['agent', 'widget', 'view', 'automation'].filter(c => !op.availability.includes(c))) {
      assert.ok(denials.some(row => row.caller === caller))
    }
    for (const status of ['ok', 'timeout', 'offline', 'rateLimited']) {
      const sample = positive(op.id).find(row => row.output?.status === status)
      assert.ok(sample)
      if (status === 'rateLimited') assert.ok(sample.output.retryAfter >= 5)
    }
  }
})

test('A bookmark is one versioned, reviewed citation. Only a View can add or remove it', () => {
  assert.equal(met.operations.length, 8)
  const { saved, save, remove } = operations
  assert.equal(met.datasets.length, 1)
  const [slot] = met.datasets
  assert.deepEqual([slot.id, slot.version, slot.collections.length], ['met', 1, 1])
  const [collection] = slot.collections
  const row = collection.schema
  assert.equal(collection.id, 'bookmarks')
  assert.deepEqual(collection.unique, ['id'])
  assert.equal(row.additionalProperties, false)
  assert.deepEqual(row.properties.source.enum, ['met'])
  assert.deepEqual(row.properties.language.enum, ['en'])
  assert.deepEqual(row.required, ['id', 'source', 'language', 'title', 'objectID', 'revision', 'fetched', 'permalink', 'citation'])
  assert.deepEqual(row.required, Object.keys(row.properties))
  assert.equal(row.properties.revision.maxLength, operations.object.output.properties.favoriteRevision.maxLength)
  assert.deepEqual(save.input.properties.records.items, row)
  assert.deepEqual(save.input.required.sort(), ['records', 'revision'])
  assert.equal(save.input.properties.records.maxItems, 1)
  assert.equal(save.input.properties.records.minItems, 1)
  assert.deepEqual(remove.input.required.sort(), ['id', 'revision', 'version'])
  const listed = saved.output.properties.items.items
  assert.deepEqual(listed.properties, { ...row.properties, version: remove.input.properties.version })
  assert.deepEqual(listed.required, [...row.required, 'version'])
  assert.equal(listed.additionalProperties, false)
  for (const [op, action, effect] of [[saved, 'list', 'read'], [save, 'commit', 'create'], [remove, 'delete', 'delete']]) {
    assert.deepEqual(op.execution, { adapter: 'storage', action, slot: 'met', collection: 'bookmarks' })
    assert.deepEqual(op.effects, [effect])
    assert.deepEqual(op.availability, op === saved ? ['view', 'widget'] : ['view'])
    assert.equal(op.input.additionalProperties, false)
    assert.equal(op.output.additionalProperties, false)
    assert.ok(op.output.required.includes('revision'))
  }
})

test('Approved detail, local write and read keep the same citation and snapshot date', () => {
  const detail = positive('object').find(x => x.output.status === 'ok').output
  const [row] = detail.items
  const [saved] = positive('save')[0].input.records
  const [listed] = positive('saved').find(x => x.caller === 'widget' && x.output.total === 1).output.items
  assert.deepEqual(saved, {
    id: listed.id, source: detail.source, language: detail.language, title: detail.favoriteTitle,
    objectID: detail.favoriteID, revision: detail.favoriteRevision, fetched: detail.fetched,
    permalink: detail.favoriteURL, citation: detail.favoriteCitation
  })
  assert.deepEqual(listed, { ...saved, version: 1 })
  assert.equal(saved.title, row.title)
  assert.equal(saved.objectID, row.objectID)
  assert.equal(saved.revision, row.metadataDate)
  assert.equal(saved.permalink, row.objectURL)
  assert.equal(saved.citation, row.citation)
  for (const text of [row.creditLine, row.objectURL, 'The Metropolitan Museum of Art', 'CC0']) {
    assert.ok(saved.citation.includes(text))
  }
})

test('All Art entry labels match the manifest and UI references resolve in both languages', async () => {
  const { default: en } = await import('../component/locales/en.json', { with: { type: 'json' } })
  const { default: zh } = await import('../component/locales/zh-Hans.json', { with: { type: 'json' } })
  const { default: view } = await import('../component/views/met.json', { with: { type: 'json' } })
  const { default: widget } = await import('../component/widgets/met.json', { with: { type: 'json' } })
  assert.deepEqual(Object.keys(en).sort(), Object.keys(zh).sort())
  assert.equal(en['component.name'], manifest.name)
  assert.equal(en['component.description'], manifest.description)
  for (const kind of ['skill', 'connector', 'widget', 'view']) {
    const entries = manifest[kind + 's']
    assert.equal(entries.length, 1)
    const [entry] = entries
    const key = kind + '.' + entry.id + '.name'
    assert.equal(en[key], entry.name)
    assert.match(zh[key], /\p{Script=Han}/u)
    if (kind !== 'connector') assert.deepEqual(entry.requires, ['connector:met'])
  }
  const refs = Array.from(JSON.stringify([widget, view]).matchAll(/@l10n:([^"]+)/g), match => match[1])
  assert.ok(refs.length)
  for (const key of new Set([...refs, ...Object.keys(en)])) {
    assert.ok(en[key]?.trim(), key)
    assert.ok(zh[key]?.trim(), key)
    if (/^(page|tile)\./.test(key)) assert.ok(refs.includes(key), key)
  }
})

test('A newer rights restriction supersedes any previous open image claim for the same object', () => {
  for (const operation of ['object', 'objectagent']) {
    const [earlier, later] = positive(operation).filter(row => row.output.status === 'ok').map(row => row.output)
    const [before] = earlier.items
    const [after] = later.items
    assert.equal(before.objectID, after.objectID)
    assert.equal(before.objectURL, after.objectURL)
    assert.ok(Date.parse(after.metadataDate) > Date.parse(before.metadataDate))
    assert.equal(before.openImage, true)
    assert.equal(after.openImage, false)
    assert.doesNotMatch(after.citation, /Open Access image/)
    assert.ok(after.citation.includes(after.objectURL))
    if (operation === 'object') {
      assert.equal(later.favoriteCitation, after.citation)
      assert.equal(later.favoriteRevision, after.metadataDate)
    }
  }
})

test('The final search window keeps its last ID and stops issuing continuations at 10,000', () => {
  const { input, output } = positive('search').find(row => row.output.status === 'refine')
  assert.ok(input.cursor)
  assert.equal(output.offset + output.items.length, 10000)
  assert.ok(output.total > 10000)
  assert.equal(output.refine, true)
  assert.equal(output.next, undefined)
  assert.equal(output.summary[0].next, undefined)
})
