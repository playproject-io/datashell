// run with:
//   npx budo web/test/onbatch/page.js:bundle.js --port 9980 -- -i STATE --full-paths
// then open in a new private window and look at the page:
//   http://localhost:9980/#dev=http://localhost:9980/lib/node_modules/
// the batch shape (doc/api.md, sdb.watch): one `{ type: 'put' | 'del', data: 'dataset_type/file_name' }`
// per changed file, and all `drive.put`s of one tick come in one batch, on the next tick
localStorage.clear()
const STATE = require('STATE')
const statedb = STATE(__filename)
statedb.admin()
const { sdb } = statedb(fallback_module)
const comp = require('comp')

let failed = 0
main()
  .catch(error => check('the test ran without an unexpected error', false, error.message))
  .then(done)

async function main () {
  const subs = await sdb.watch(() => {})
  const { drive, batches } = await comp(subs[0])

  check('1. watch: one put for every file the component has', same(batches, [[
    'put lang/en.json', 'put style/a.css', 'put style/b.css'
  ]]), show(batches))

  batches.length = 0
  await drive.put('style/a.css', 'a { color: red }')
  await next_tick()
  check('2. one put: one batch with only that file', same(batches, [['put style/a.css']]), show(batches))

  batches.length = 0
  await Promise.all([
    drive.put('style/a.css', 'a { color: blue }'),
    drive.put('style/b.css', 'b { color: blue }'),
    drive.put('lang/en.json', { title: 'hello' })
  ])
  await next_tick()
  check('3. 3 puts in a row: all work, and come in one batch', same(batches, [[
    'put lang/en.json', 'put style/a.css', 'put style/b.css'
  ]]), show(batches))

  batches.length = 0
  await Promise.all([
    drive.put('style/a.css', 'a { color: green }'),
    drive.put('style/a.css', 'a { color: black }')
  ])
  await next_tick()
  check('4. the same file put twice in one tick: in the batch once', same(batches, [['put style/a.css']]), show(batches))

  batches.length = 0
  await drive.put('style/c.css', 'c {}')
  await next_tick()
  check('5. a new file: one batch with only that file', same(batches, [['put style/c.css']]), show(batches))
}

// a batch as sorted 'type data' lines, so the order inside a batch doesn't matter
function lines (batch) {
  if (!Array.isArray(batch)) return ['not an array: ' + JSON.stringify(batch)]
  return batch.map(item => `${item.type} ${item.data}`).sort()
}

function same (batches, expected) {
  return JSON.stringify(batches.map(lines)) === JSON.stringify(expected)
}

// what onbatch really got, for the note next to a failed check
function show (batches) {
  return `${batches.length} call(s): ` + JSON.stringify(batches)
}

function next_tick () {
  return new Promise(resolve => setTimeout(resolve, 0))
}

function fallback_module () {
  return {
    _: { comp: { $: '', 0: '', mapping: { style: 'style', lang: 'lang' } } },
    drive: { 'style/': {}, 'lang/': {} }
  }
}

// results go onto the page, so they can be read without opening the console
function check (name, ok, note = '') {
  log(`${ok ? 'ok' : 'not ok'} ${name}${ok ? '' : `  (${note})`}`, ok)
  if (!ok) failed++
}

// the end result goes on top, so it's seen without scrolling
function done () {
  log(failed ? `${failed} failed` : 'all good', !failed, true)
  if (failed) throw new Error('onbatch tests failed')
}

// green for ok, red for not ok
function log (line, ok, on_top) {
  const pre = Object.assign(document.createElement('pre'), { textContent: line })
  pre.style.color = ok ? 'green' : 'red'
  if (on_top) document.body.prepend(pre)
  else document.body.append(pre)
}
