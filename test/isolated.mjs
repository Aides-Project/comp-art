// Explicit developer check against a fresh loopback debug host. No model or user account.
// --public adds bounded anonymous The Met reads and ephemeral workspace-only changes.
import assert from 'node:assert/strict'
import { execFileSync, spawn } from 'node:child_process'
import { createHash, randomUUID } from 'node:crypto'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { pathToFileURL } from 'node:url'
import { isAbsolute, join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

const [zip, mode] = process.argv.slice(2)
const { AIDES_COMPONENT_CLI: cli, AIDES_DEBUG_SERVER: server } = process.env
assert(zip && server && cli && isAbsolute(server) && isAbsolute(cli))
assert(mode === undefined || mode === '--public')
const { manageRequest, planWidgetPlacement, checkWidgetPlacement } =
  await import(new URL('./lib/isolated.mts', pathToFileURL(cli)))
const check = (...args) => JSON.parse(execFileSync(process.execPath, [cli, ...args]))
assert.equal(check('verify', zip, zip + '.sha256').ok, true)
const { manifest, hostRequirements } = check('inspect', zip)
assert.equal(manifest.id, 'art')
assert.deepEqual(hostRequirements, { service: 1, ecosystemServices: 2, serviceGroups: 1, widgetPresentation: 1 })
const listener = createServer().listen(0, '127.0.0.1')
await once(listener, 'listening')
const port = listener.address().port
listener.close()
await once(listener, 'close')
const home = realpathSync(mkdtempSync(join(tmpdir(), 'art-local-')))
const data = join(home, 'workspace')
const env = {
  PATH: '/usr/bin:/bin:/usr/sbin:/sbin', HOME: home, TMPDIR: home,
  AIDES_DATA_DIR: data, AIDES_TEST_COMPONENT_ROOT: data, AIDES_MODEL_CACHE_DIR: join(home, 'models'),
  AIDES_HOST: '127.0.0.1', AIDES_PORT: String(port)
}
const child = spawn(server, ['serve'], { cwd: home, env, stdio: 'ignore' })
const stopped = once(child, 'exit').catch(() => {})
let token
const id = () => randomUUID().toUpperCase()
const call = async (route, body, denied = false) => {
  const reply = await fetch('http://127.0.0.1:' + port + '/api/v1/' + route, {
    redirect: 'error', signal: AbortSignal.timeout(45000), method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body ? JSON.stringify(body) : undefined
  })
  if (denied) {
    assert.ok([400, 403, 409].includes(reply.status), 'Expected denial for ' + body.action + ', got ' + reply.status)
    await reply.body.cancel()
    return reply.status
  }
  assert.ok(reply.ok, [route, body?.action, body?.operation, reply.status].join(' '))
  return reply.json()
}

try {
  for (let i = 0; ; i++) {
    assert(i < 100 && child.pid && child.exitCode === null && child.signalCode === null)
    if (await call('health').then(v => v.status === 'ok', () => false)) break
    await delay(100)
  }
  const code = execFileSync(server, ['invite'], { env, cwd: home, encoding: 'utf8' }).trim()
  token = (await call('pair', { name: 'Catalog test', code })).token
  assert(token)
  const area = id()
  await call('areas', { name: 'Temporary gallery', icon: 'book', id: area })
  const api = (action, fields, denied = false) =>
    call('components/manage', manageRequest(action, fields, hostRequirements), denied)
  const catalog = () => api('catalog', { area, localeCapability: 3 })
  const change = async (action, fields) => api(action, { revision: (await catalog()).revision, ...fields })
  const initial = await catalog()
  assert.equal(initial.installations.length, 0)
  for (const [key, value] of Object.entries(hostRequirements)) assert.equal(initial.hostCapabilities[key], value, `Missing or incompatible host capability: ${key}`)
  const { installation, generation } = await change('install', { zip: readFileSync(zip).toString('base64') })
  const [installed] = (await catalog()).installations
  assert.equal(installed.id, installation)
  assert.equal(installed.generation, generation)
  assert.deepEqual(installed.hostRequirements, hostRequirements)
  // Before a binding exists, only static preview data can reach the gallery.
  const load = path => JSON.parse(readFileSync(new URL('../component/' + path, import.meta.url)))
  const { widgetPresentation, ...liveWidget } = load('widgets/met.json')
  assert.deepEqual(installed.widgetTemplates, { met: { size: liveWidget.size, widgetPresentation } })
  for (const locale of ['en', 'zh-Hans']) {
    const messages = load('locales/' + locale + '.json')
    for (const row of widgetPresentation.sample.rows) {
      for (const ref of Object.values(row)) {
        const key = ref.slice(6)
        assert.equal(installed.locales[locale][key], messages[key])
      }
    }
  }
  const membership = { area, installation, generation, workspaceID: initial.workspaceID }
  await change('join', membership)

  const entry = 'met'
  {
    const search = 'search'
    const detail = 'object'
    const bind = async (kind, extra) => {
      await change('bind', { binding: { area, installation, kind, entry, enabled: true, ...extra } })
      const snapshot = await catalog()
      const row = snapshot.bindings.find(b => b.installation === installation && b.kind === kind && b.entry === entry)
      assert(row)
      return { row, snapshot }
    }
    const { dataset } = await change('createDataset', { area, installation, entry, name: entry })
    const { row: grant } = await bind('connector', {
      slots: { [entry]: { dataset, permissions: ['read', 'manage'] } },
      operations: mode ? ['saved', 'departments', search, detail, 'save', 'remove'] : ['saved', detail],
      dataPurposes: mode ? ['display', 'storage'] : ['display']
    })
    const pages = {}
    for (const kind of ['view', 'widget']) {
      const { row: surface, snapshot } = await bind(kind, { connector: grant.id })
      const scope = { area, binding: surface.id, version: surface.version, presentationVersion: 4 }
      if (kind === 'widget') {
        const placement = planWidgetPlacement(snapshot, surface, id())
        if (placement) {
          assert.equal(await api('page', scope, true), 403)
          const receipt = await api('widgetLayout', placement)
          checkWidgetPlacement(await catalog(), placement, receipt)
          console.log(entry, 'rejected hidden Widget page and verified dashboard placement')
        }
      }
      const { page } = await api('page', scope)
      assert.deepEqual(page, kind === 'widget' ? liveWidget : load('views/met.json'))
      pages[kind] = scope
    }
    let approval
    async function invoke(kind, operation, input, source = operation) {
      const requestID = id()
      const fields = { ...pages[kind], requestID, operation, input, source,
        timeZone: 'UTC', locale: 'en', readOnly: operation === 'saved' }
      let reply = await api('invoke', fields)
      if (!fields.readOnly) {
        assert(mode === '--public' && ['departments', search, detail, 'save', 'remove'].includes(operation))
        assert.equal(reply.status, 'waiting')
        reply = await api('approve', { ...fields, approval: requestID, allow: true })
      }
      assert.equal(reply.status, 'ok', operation + ' ' + reply.status)
      if (operation === detail) approval = requestID
      return reply.data
    }
    const read = kind => invoke(kind, 'saved', { limit: 20, offset: 0, sort: 'fetched', descending: true })
    const before = await read('view')
    assert.equal(before.total, 0)
    assert.deepEqual(await read('widget'), before)
    console.log(entry, 'matched verified View + Widget, empty local list', mode ? 'storage enabled' : 'display only')
    const { binding, version } = pages.view
    const preview = { action: 'metImage', workspaceID: initial.workspaceID, area, binding, version, objectID: '334627' }
    await call('components/manage', { ...preview, approval: id() }, true)
    console.log(entry, 'rejected unissued preview')
    if (mode) {
      const departments = await invoke('view', 'departments', {})
      assert.equal(departments.status, 'ok')
      const selected = departments.items.find(item => item.displayName === 'Drawings and Prints')
      assert.ok(selected)
      const query = { query: 'Rembrandt', departmentId: selected.departmentId, artistOrCulture: 'true',
        hasImages: 'true', dateBegin: '', dateEnd: '', medium: '', limit: '3' }
      const first = await invoke('view', search, query)
      assert.equal(first.status, 'ok')
      assert.ok(first.next)
      const second = await invoke('view', search, { ...query, cursor: first.next }, 'next')
      assert.equal(second.status, 'ok')
      assert.equal(first.offset, 0)
      assert.equal(second.offset, 3)
      assert.ok(second.items.length)
      const ids = [...first.items, ...second.items].map(item => item.objectID)
      assert.equal(new Set(ids).size, ids.length)
      assert.ok(ids.includes(preview.objectID), 'Museum search changed. Review the live sample before proceeding.')
      console.log('Departments', departments.items.length, 'matching works', first.total, 'distinct IDs on two pages', ids.length)
      const result = await invoke('view', detail, { objectID: preview.objectID })
      assert.equal(result.status, 'ok')
      assert.equal(result.items.length, 1)
      const [row] = result.items
      assert.equal(row.objectID, preview.objectID)
      assert.equal(row.openImage, true)
      for (const text of ['The Metropolitan Museum of Art', 'CC0', row.objectURL, row.creditLine]) {
        assert.ok(text && row.citation.includes(text))
      }
      assert.equal(row.citation, result.favoriteCitation)
      assert.equal(row.metadataDate, result.favoriteRevision)
      assert.doesNotMatch(JSON.stringify(result), /images[0-9]*[.]metmuseum[.]org|primaryImage|additionalImages/)
      await call('components/manage', { ...preview, approval, objectID: '1' }, true)
      const started = performance.now()
      const image = await call('components/manage', { ...preview, approval })
      assert.equal(image.status, 'ok')
      assert.equal(image.objectID, row.objectID)
      assert.equal(image.revision, row.metadataDate)
      assert.equal(image.citation, row.citation)
      assert.equal(image.mediaType, 'image/png')
      assert.ok(image.milliseconds <= 60000 && image.milliseconds > performance.now() - started)
      const png = Buffer.from(image.png, 'base64')
      assert.ok(png.length <= 2 * 1024 * 1024)
      assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a')
      assert.equal(png.readUInt32BE(16), image.width)
      assert.equal(png.readUInt32BE(20), image.height)
      assert.ok(Math.min(image.width, image.height) > 0 && Math.max(image.width, image.height) <= 640)
      assert.equal(createHash('sha256').update(png).digest('hex'), image.digest)
      console.log('Verified open preview', row.objectID, row.metadataDate, image.width, image.height, png.length, image.digest)
      png.fill(0)
      delete image.png
      await call('components/manage', { ...preview, approval }, true)
      console.log('Rejected wrong object and replay for the same approval')
      const record = { id: id(), source: result.source, language: result.language, fetched: result.fetched,
        title: result.favoriteTitle, objectID: result.favoriteID, revision: result.favoriteRevision,
        permalink: result.favoriteURL, citation: result.favoriteCitation }
      const saved = await invoke('view', 'save', { records: [record], revision: before.revision })
      assert.equal(saved.changed, 1)
      const snapshot = await read('widget')
      assert.deepEqual(snapshot.items, [{ ...record, version: 1 }])
      const removed = await invoke('view', 'remove', { id: record.id, version: 1, revision: snapshot.revision })
      assert.equal(removed.changed, 1)
      assert.equal((await read('widget')).total, 0)
      console.log(entry, 'approved local save, Widget read, approved removal and empty read', removed.revision)
    }
  }
  await change('leave', membership)
  await change('uninstall', { installation })
  const final = await catalog()
  assert.equal(final.installations.length + final.bindings.length, 0)
  console.log('Uninstalled. Remaining bindings and installations 0.')
} finally {
  if (child.exitCode === null && child.signalCode === null) {
    child.kill('SIGTERM')
    const kill = setTimeout(() => child.kill('SIGKILL'), 5000)
    await stopped
    clearTimeout(kill)
  }
  rmSync(home, { force: true, recursive: true })
}
