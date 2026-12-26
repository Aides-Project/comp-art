import { test } from 'node:test'
import assert from 'node:assert/strict'
import manifest from '../component/component.json' with { type: 'json' }
import met from '../component/connector/met.json' with { type: 'json' }
import fixtures from './fixtures/contracts.json' with { type: 'json' }

const operations = Object.fromEntries(met.operations.map(op => [op.id, op]))
const host = met.operations.filter(op => op.execution.adapter === 'host')
const positive = operation => fixtures.filter(f => f.operation === operation && f.expect === 'accept')

test('Art declares a single no-login source on the v1 host', () => {
  assert.equal(manifest.id, 'art')
  assert.equal(manifest.schemaVersion, 1)
  assert.equal(manifest.version, '1.0.0')
  assert.equal(manifest.minAidesVersion, '0.8.3')
  assert.deepEqual(manifest.connectors.map(c => [c.id, c.entry]), [['met', 'connector/met.json']])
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
