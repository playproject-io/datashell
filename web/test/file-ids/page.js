// run with:
//   npx budo web/test/file-ids/page.js:bundle.js --port 9975 -- -i STATE --full-paths
// then open in a new private window and look at the page:
//   http://localhost:9975/#dev=http://localhost:9975/lib/node_modules/
// every file of every copy of a module must have its own id, else one copy overwrites the file of
// another one. the test writes to every file and reads them all back, then loads the page again
// (a navigation, not a reload: on a reload the shim clears the saved data, see shim.js)
const second = location.search.includes('second')
if (!second) localStorage.clear() // the 1st load starts fresh
const STATE = require('STATE')
const statedb = STATE(__filename)
statedb.admin()
const { sdb } = statedb(fallback_module)
const my_child = require('my_child')
const child = require('child')

const files = [1, 2, 3, 4, 5, 6].map(number => `data/${number}.txt`)
let failed = 0
main()
  .catch(error => check('the test ran without an unexpected error', false, error.message))
  .then(done)

async function main () {
  const subs = await sdb.watch(() => {})
  const drives = []
  const modules = { 'page>my_child': my_child, 'page>child': child }
  for (const sub of subs) {
    if (modules[sub.type]) drives.push((await modules[sub.type](sub)).drive)
  }
  if (second) return check('4. every file is still there on the 2nd load', await all_kept(drives))
  for (const [i, drive] of drives.entries()) {
    const raws = await read(drive)
    const fresh = raws.every(raw => raw === 'new')
    check(`1. copy ${i} starts with its own files`, fresh, raws.join(' '))
  }
  await write(drives)
  check('2. a write to one copy never changes a file of another one', await all_kept(drives))
  await drives[0].put('data/7.txt', 'extra')
  check('3. a new file does not replace another one', await all_kept(drives))
  if (!failed) location.assign(`${location.pathname}?second${location.hash}`)
}

async function write (drives) {
  for (const [i, drive] of drives.entries()) {
    for (const file of files) await drive.put(file, `${i} ${file}`)
  }
}

async function all_kept (drives) {
  const all = await Promise.all(drives.map(read))
  return all.every((raws, i) => raws.every((raw, n) => raw === `${i} ${files[n]}`))
}

// a file that is gone reads as `missing`
function read (drive) {
  return Promise.all(files.map(file => drive.get(file).then(({ raw }) => raw, () => 'missing')))
}

function fallback_module () {
  return {
    _: {
      my_child: { $: '', 0: '', mapping: { data: 'data' } },
      child: { $: '', 0: '', 1: '', 2: '', mapping: { data: 'data' } }
    },
    drive: { 'data/': {} }
  }
}

// the results go onto the page, so they can be read without opening the console
function check (name, ok, note = '') {
  log(`${ok ? 'ok' : 'not ok'} ${name}${note ? `  (${note})` : ''}`, ok)
  if (!ok) failed++
}

// the end result goes on top, so it's seen without scrolling
function done () {
  if (!second && !failed) return // the 2nd load shows the result
  log(failed ? `${failed} failed` : 'all good', !failed, true)
  if (failed) throw new Error('file-ids tests failed')
}

// green for ok, red for not ok
function log (line, ok, on_top) {
  const pre = Object.assign(document.createElement('pre'), { textContent: line })
  pre.style.color = ok ? 'green' : 'red'
  if (on_top) document.body.prepend(pre)
  else document.body.append(pre)
}
