import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const load = path => JSON.parse(readFileSync(new URL('../component/' + path, import.meta.url), 'utf8'))
const manifest = load('component.json')
const entry = manifest.widgets.find(item => item.id === 'met')
const widget = load(entry.entry)
const [source] = widget.dataSources
const connector = load(manifest.connectors.find(item => item.id === 'met').entry)
const saved = connector.operations.find(op => op.id === source.operation)
const cases = load('../test/fixtures/contracts.json').filter(item =>
  item.connector === 'met' && item.caller === 'widget')

test('the widget can only list this installation’s saved Met records', () => {
  assert.equal(manifest.id, 'art')
  assert.equal(widget.presentationVersion, 4)
  assert.deepEqual(entry.requires, ['connector:met'])
  assert.equal(entry.optionalRequires, undefined)
  assert.equal(widget.target, 'met')
  assert.deepEqual(manifest.views.find(view => view.id === widget.target).requires, entry.requires)
  assert.deepEqual(widget.actions, [])
  assert.deepEqual(widget.state, {})
  for (const field of ['refresh', 'chat', 'navigation', 'configuration']) assert.equal(widget[field], undefined)
  assert.equal(widget.dataSources.length, 1)
  assert.equal(source.id, 'saved')
  assert.equal(source.operation, 'saved')
  assert.deepEqual(source.input, { limit: 20, offset: 0, sort: 'fetched', descending: true })
  const available = connector.operations.filter(op => op.availability.includes('widget'))
  assert.deepEqual(available, [saved])
  assert.deepEqual(saved.execution, { adapter: 'storage', action: 'list', slot: 'met', collection: 'bookmarks' })
  assert.deepEqual(saved.effects, ['read'])
  for (const operation of ['departments', 'search', 'object', 'searchagent', 'objectagent', 'save', 'remove']) {
    assert.ok(cases.some(item => item.operation === operation && item.expect === 'deny'), operation)
  }
})

test('the local card set stays bounded and exposes no image or chat references', () => {
  const collection = saved.output.properties.items
  const row = collection.items
  assert.equal(collection.maxItems, source.input.limit)
  assert.equal(row.additionalProperties, false)
  assert.deepEqual(row.properties.source.enum, ['met'])
  assert.deepEqual(Object.keys(row.properties).sort(), [
    'citation', 'fetched', 'id', 'language', 'objectID', 'permalink', 'revision', 'source', 'title', 'version'
  ])
  assert.deepEqual([...row.required].sort(), Object.keys(row.properties).sort())
  assert.equal(row.properties.fetched.format, 'date-time')
  assert.deepEqual(widget.layout.map(control => control.type), ['text', 'list'])
  const [notice, list] = widget.layout
  assert.deepEqual(notice, { type: 'text', text: '@l10n:tile.snapshot' })
  assert.equal(list.source, source.id)
  for (const field of ['children', 'reference', 'action', 'documents']) assert.equal(list[field], undefined)
  assert.deepEqual(list.fields, ['title', 'objectID', 'fetched', 'revision', 'permalink', 'citation'])
  const columns = list.columns
  assert.deepEqual(list.fields.filter(key => !columns[key].detail), ['title', 'objectID', 'fetched'])
  assert.equal(columns.fetched.format, 'dateTime')
  assert.equal(columns.fetched.timeZone, 'local')
})

test('both empty and populated widget fixtures fit the actual local query and card fields', () => {
  const accepted = cases.filter(item => item.operation === source.operation && item.expect === 'accept')
  const empty = accepted.find(item => item.output?.total === 0)
  assert.deepEqual(empty.input, source.input)
  assert.deepEqual(empty.output.items, [])
  const records = accepted.find(item => item.output?.items.length)
  assert.deepEqual(records.input, source.input)
  for (const row of records.output.items) {
    assert.equal(row.source, 'met')
    assert.ok(Number.isFinite(Date.parse(row.fetched)))
    assert.match(row.objectID, /^[1-9][0-9]*$/)
    const url = new URL(row.permalink)
    assert.equal(url.protocol, 'https:')
    assert.match(url.hostname, /^(www\.)?metmuseum\.org$/)
    assert.equal(url.pathname.split('/').at(-1), row.objectID)
    for (const field of widget.layout[1].fields) assert.ok(row[field].trim(), field)
  }
})

test('English and Simplified Chinese distinguish a snapshot from current image rights', () => {
  const en = load('locales/en.json')
  const zh = load('locales/zh-Hans.json')
  assert.equal(widget.title, '@l10n:widget.met.name')
  assert.equal(entry.name, en['widget.met.name'])
  const [notice, list] = widget.layout
  for (const ref of [widget.title, widget.accessibility, widget.emptyState, widget.errorState,
    source.name, notice.text, ...list.fields.map(key => list.columns[key].label)]) {
    assert.match(ref, /^@l10n:/)
    const key = ref.slice(6)
    assert.ok(en[key].trim(), key)
    assert.match(zh[key], /\p{Script=Han}/u, key)
  }
  assert.match(en['tile.snapshot'], /The Met.*out of date.*rights/i)
  assert.match(zh['tile.snapshot'], /大都会艺术博物馆.*过期.*图像权利/)
  assert.notEqual(en[widget.emptyState.slice(6)], en[widget.errorState.slice(6)])
  assert.notEqual(zh[widget.emptyState.slice(6)], zh[widget.errorState.slice(6)])
})

test('all three sizes preview the same newest-first synthetic works in both languages', () => {
  const { version, variants, sample } = widget.widgetPresentation
  assert.equal(widget.size, 'medium')
  assert.equal(version, 1)
  assert.deepEqual(variants, { small: { maxRows: 1 }, medium: { maxRows: 3 }, large: { maxRows: 6 } })
  const rows = sample.rows
  assert.equal(rows.length, 4)
  for (const locale of ['en', 'zh-Hans']) {
    const messages = load('locales/' + locale + '.json')
    const works = rows.map(row => {
      assert.deepEqual(Object.keys(row).sort(), ['detail', 'title', 'value'])
      return Object.fromEntries(Object.entries(row).map(([key, reference]) => {
        assert.match(reference, /^@l10n:widget\.met\.sample\./)
        const text = messages[reference.slice(6)]
        assert.ok(text?.trim())
        assert.doesNotMatch(text, /:\/\/|[$<>{}]|@l10n:/)
        return [key, text]
      }))
    })
    assert.equal(new Set(works.map(work => work.title)).size, rows.length)
    assert.deepEqual(works.map(work => work.value), locale === 'en'
      ? ['May 18', 'May 16', 'May 12', 'May 9']
      : ['5月18日', '5月16日', '5月12日', '5月9日'])
    for (const { detail } of works) assert.match(detail, /^(Object|作品) ID [1-9][0-9]*$/)
  }
})
