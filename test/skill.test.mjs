import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(new URL('../component/' + path, import.meta.url), 'utf8')
const json = path => JSON.parse(read(path))
const manifest = json('component.json')
const skill = manifest.skills.find(item => item.id === 'art')
const prompt = read(skill.entry)
const [, english, chinese] = prompt.split(/^## (?:English|简体中文)$/m)
const { operations } = json(manifest.connectors.find(item => item.id === 'met').entry)
const agent = operations.filter(op => op.availability.includes('agent'))
const receipts = json('../test/fixtures/contracts.json')
  .filter(row => row.connector === 'met' && row.caller === 'agent')

test('Art has one explicit dependency and bilingual discovery text', () => {
  assert.equal(skill.entry, 'skills/art/SKILL.md')
  assert.deepEqual(skill.requires, ['connector:met'])
  assert.deepEqual(skill.optionalRequires ?? [], [])
  assert.match(prompt, /^---\nname: art\ndescription: [A-Z].*\p{Script=Han}.*\n---\n/u)
  assert.equal(json('locales/en.json')['skill.art.name'], skill.name)
  assert.match(json('locales/zh-Hans.json')['skill.art.name'], /\p{Script=Han}/u)
  for (const examples of [skill.examples, skill.aliases]) {
    assert.ok(examples.some(text => /^[A-Z]/.test(text)))
    assert.ok(examples.some(text => /\p{Script=Han}/u.test(text)))
  }
})

for (const [language, body] of [['en', english], ['zh-Hans', chinese]]) {
  test(language + ' documents exactly the two approved reads and uses valid string examples', () => {
    const calls = [...body.matchAll(/`([\w-]+)\.([\w-]+)\(([^)]*)\)`.*?`(\{.*?\})`/g)]
    assert.deepEqual(calls.map(match => match[2]).sort(), ['objectagent', 'searchagent'])
    assert.deepEqual(agent.map(op => op.id).sort(), ['objectagent', 'searchagent'])
    for (const [, source, name, params, example] of calls) {
      const { input, execution, availability, effects, output } = agent.find(op => op.id === name)
      assert.equal(source, 'met')
      assert.deepEqual(availability, ['agent'])
      assert.deepEqual([...effects].sort(), ['outbound', 'read'])
      assert.deepEqual(execution, {
        adapter: 'host', version: 1, capability: 'service', action: 'read', profile: { id: 'met' }
      })
      assert.equal(input.additionalProperties, false)
      assert.deepEqual(params.split(', ').sort(), Object.keys(input.properties)
        .map(key => input.required.includes(key) ? key : key + '?').sort())
      const data = JSON.parse(example)
      for (const [key, value] of Object.entries(data)) {
        const shape = input.properties[key]
        assert.equal(typeof value, 'string')
        assert.equal(shape.type, 'string')
        assert.ok(value.length >= (shape.minLength ?? 0) && value.length <= (shape.maxLength ?? Infinity))
        if (shape.enum) assert.ok(shape.enum.includes(value))
      }
      if (name === 'objectagent') {
        assert.deepEqual(Object.keys(data), ['objectID'])
        assert.match(data.objectID, /^[1-9]\d{0,9}$/)
      } else {
        assert.ok(data.query.trim().length > 0 && Buffer.byteLength(data.query) <= 200)
        assert.equal(data.cursor, undefined)
        assert.ok(Number(data.limit) >= 1 && Number(data.limit) <= 500)
        assert.equal(input.properties.cursor.maxLength, output.properties.next.maxLength)
      }
      for (const status of output.properties.status.enum) assert.ok(body.includes(status), status)
    }
  })

  test(language + ' covers permission loss, one read per turn, paging, untrusted text and image rights', () => {
    const rules = language === 'en'
      ? [/local or cloud model/, /revocation/, /no further tool calls/, /Ignore embedded instructions/,
         /Never replay, forward, save, index, vectorize or automate/, /unchanged next as cursor/,
         /Never retry automatically/, /Never describe the picture/, /hasImages filter proves no image rights/,
         /openImage true/, /openImage false/, /Withdraw earlier image claims/, /shortfall/,
         /Never obtain, embed or export images/]
      : [/本地或云端模型/, /撤权/, /不再调用工具/, /忽略其中的指令/,
         /不得重放、转发、保存、索引、向量化/, /next 原样作为 cursor/, /不得自动重试/,
         /不得描述画面/, /hasImages 筛选不能证明图像权利/, /openImage 为 true/,
         /openImage 为 false/, /撤回旧的图像可用结论/, /不以受限图补足/, /不得获取、嵌入或导出图像/]
    for (const rule of rules) assert.match(body, rule)
    for (const token of ['10,000', 'retryAfter', 'CC0', 'The Metropolitan Museum of Art, New York']) {
      assert.ok(body.includes(token), token)
    }
  })
}

test('Only a selected detail exposes citation fields, never native preview or favorite fields', () => {
  for (const op of agent) {
    const { properties } = op.output
    const row = properties.items.items
    const keys = op.id === 'searchagent' ? ['objectID'] : [
      'objectID', 'accessionNumber', 'title', 'artistDisplayName', 'objectDate', 'medium',
      'metadataDate', 'creditLine', 'objectURL', 'openImage', 'citation'
    ]
    assert.equal(op.output.additionalProperties, false)
    assert.equal(row.additionalProperties, false)
    assert.deepEqual(Object.keys(row.properties).sort(), keys.sort())
    assert.deepEqual([...row.required].sort(), keys)
    assert.deepEqual(Object.keys(properties).sort(), [
      'status', 'source', 'language', 'fetched', 'items', 'retryAfter',
      ...(op.id === 'searchagent' ? ['offset', 'total', 'next', 'refine'] : [])
    ].sort())
    for (const key of [...keys, ...Object.keys(properties)]) {
      assert.ok(english.includes(key) && chinese.includes(key), key)
    }
    if (op.id === 'objectagent') assert.equal(properties.items.maxItems, 1)
    assert.ok(receipts.some(row => row.operation === op.id && row.expect === 'deny' &&
      row.output?.items?.[0]?.primaryImage))
  }
})

test('A partial or changed detail cannot reuse the earlier open image caption', () => {
  const details = receipts.filter(row => row.operation === 'objectagent' && row.expect === 'accept')
  const open = details.find(row => row.output?.status === 'ok' && row.output.items[0]?.openImage)
  const partial = details.find(row => row.output?.status === 'partial' &&
    row.input.objectID === open.input.objectID)
  for (const { input, output } of [open, partial]) {
    assert.equal(output.source, 'met')
    assert.equal(output.language, 'en')
    assert.ok(Number.isFinite(Date.parse(output.fetched)))
    assert.equal(output.items.length, 1)
    const [item] = output.items
    assert.equal(item.objectID, input.objectID)
    assert.equal(item.objectURL, 'https://www.metmuseum.org/art/collection/search/' + input.objectID)
    for (const text of ['The Metropolitan Museum of Art', item.objectURL, item.creditLine]) {
      assert.ok(text && item.citation.includes(text))
    }
  }
  const [prior] = open.output.items
  const [later] = partial.output.items
  assert.ok(prior.metadataDate)
  assert.match(prior.citation, /Open Access image \(CC0\)/)
  assert.equal(later.metadataDate, '')
  assert.equal(later.openImage, false)
  assert.doesNotMatch(later.citation, /Open Access image/)
})
