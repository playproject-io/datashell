// Executable documentation for the `pkg` and `bot` commands.
//
// Each test runs the real CLI the way a user types it, and its comment says what
// behaviour it pins down. Tests run in order and build on each other, so read it
// top to bottom like a walkthrough. Run with `npm run docs`.
//
// Everything here is about the CLI itself, so the code it runs is a throwaway
// sample made below, never Flamingo's. Flamingo's own tests are in ../docs.js.
//
// The CLI keeps everything under ~/.ds. The tests point HOME at a throwaway
// folder, so real packages and bots are never touched.

const { test, hook } = require('brittle')
const fs = require('bare-fs')
const os = require('bare-os')
const path = require('bare-path')
const process = require('bare-process')
const { spawn } = require('bare-subprocess')
const pkg = require('../lib/node_modules/pkg')
const { encode, decode } = require('../lib/node_modules/ref/datlink')

// the cli keeps everything in ~/.ds, and HOME is the throwaway folder here
const storage = '.ds'
const job = require('../lib/node_modules/job')
const runtime = require('../lib/runtime')

const repo = path.join(__dirname, '..')
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-docs-'))
const sample = path.join(home, 'sample')
let export_count = 0
let code_link = ''

// A code package of our own: a generator that writes config.json, and an index.js that
// saves a file, waits for on('exit'), and says so on the way in and out.
fs.mkdirSync(sample)
fs.writeFileSync(path.join(sample, 'generate.js'), [
  'module.exports = async function (drive, options) {',
  "  await drive.put('/config.json', Buffer.from(JSON.stringify(options)))",
  '}'
].join('\n') + '\n')
fs.writeFileSync(path.join(sample, 'index.js'), [
  'module.exports = async function (drive, { on, log }) {',
  "  await drive.put('/data.txt', Buffer.from('saved while running'))",
  "  log('sample started')",
  "  await on('exit')",
  "  log('sample stopping')",
  '}'
].join('\n') + '\n')
fs.writeFileSync(path.join(sample, 'notes.txt'), 'anything else in the folder travels too\n')

function cli (...args) {
  return launch(repo, args).exited
}

function cli_in (cwd, ...args) {
  return launch(cwd, args).exited
}

// Start the CLI and hand back the process, a promise of its output, and what it printed so far.
function launch (cwd, args) {
  const child = spawn(process.execPath, [path.join(repo, 'bin', 'cli.js'), ...args], {
    cwd,
    env: { ...process.env, HOME: home },
    stdio: ['ignore', 'pipe', 'pipe']
  })
  let out = ''
  let err = ''
  child.stdout.on('data', data => { out += data })
  child.stderr.on('data', data => { err += data })
  const exited = new Promise(resolve => child.on('exit', code => resolve({ code, out: out.trim(), err: err.trim() })))
  return { child, exited, printed: () => out }
}

// Wait up to ten seconds for `check` to come true.
async function until (check) {
  for (let i = 0; i < 100; i++) {
    if (await check()) return true
    await new Promise(resolve => setTimeout(resolve, 100))
  }
  return false
}

function drive_of (result) {
  return result.out.match(/^(?:Disk|Bot pack): (\S+)$/m)[1]
}

// The Revision line of the same output: the datlink of the drive as it is now.
function revision_of (result) {
  return result.out.match(/^Revision: (\S+)$/m)[1]
}

function count (text, part) {
  return text.split(part).length - 1
}

// dat://<length>.<fork>.<id>.<hash>
function files_of (folder) {
  const files = {}
  for (const name of fs.readdirSync(folder)) files[name] = fs.readFileSync(path.join(folder, name), 'utf8')
  return files
}

async function export_pkg (name, kind = 'pkg') {
  const folder = path.join(home, 'export-' + ++export_count)
  await cli(kind, name, folder)
  return folder
}

function read_json (file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

const unhook = hook('use a throwaway home folder')

// The help names the commands and says what a <specifier> can be, then points to
// the README section with the full table. That section has to exist for the link.
test('pkg --help prints the usage and links the specifier details', async t => {
  const result = await cli('pkg', '--help')
  t.is(result.code, 0)
  t.ok(result.out.includes('cli pkg +<name> <specifier>'), 'lists the commands')
  t.ok(result.out.includes('Details: bin/README.md#specifiers'), 'links the details')
  t.ok(fs.readFileSync(path.join(repo, 'bin', 'README.md'), 'utf8').includes('\n## Specifiers\n'), 'the linked section exists')
})

// A folder becomes a named drive. The name points at the drive, dat://<id>, and the
// printed revision pins what it is now; listing or inspecting the package shows the same.
test('pkg +<name> <folder> imports a folder as a named drive', async t => {
  const created = await cli('pkg', '+sample', sample)
  t.is(created.code, 0, created.err)
  code_link = revision_of(created)
  t.is(drive_of(created), `dat://${decode(code_link).id}`, 'the name points at the drive, dat://<id>')
  t.is(revision_of(await cli('pkg')), code_link, 'listed')
  t.is(revision_of(await cli('pkg', 'sample')), code_link, 'inspected')
})

// Names are how everything else refers to a drive, so they must be unique and simple.
test('package names are unique and validated', async t => {
  t.is((await cli('pkg', '+sample', sample)).err, 'Pack already exists: sample')
  t.is((await cli('pkg', '+bad/name', sample)).err, 'Invalid name: use letters, numbers, underscores and hyphens')
})

// Export is the way back out: every file comes back exactly as it went in.
// It never overwrites, so exporting into an existing folder is refused.
test('pkg <name> <folder> exports the files', async t => {
  const folder = await export_pkg('sample')
  t.alike(files_of(folder), files_of(sample))
  t.is((await cli('pkg', 'sample', folder)).code, 1, 'existing folder refused')
})

// The same drive can be named many ways: package name, a datlink in any of its forms, or a
// name in the place of the id. Copying through any of them gives a new drive with the same
// files. A drive id alone is not a name, so it is written as a datlink, dat://<id>.
test('copy specifiers: package name, datlink', async t => {
  const { length, fork, id } = decode(code_link)
  const specs = {
    'by-name': 'sample',
    'by-link': code_link,
    'by-short-link': `dat://${id}`,
    'by-pinned-name': `${length}.${fork}.sample`
  }
  for (const [name, spec] of Object.entries(specs)) {
    const result = await cli('pkg', '+' + name, spec)
    t.is(result.code, 0, result.err)
    t.alike(files_of(await export_pkg(name)), files_of(sample), name)
  }
  t.is((await cli('pkg', '+by-id', id)).err, `Unknown pack or source: ${id}`, 'a drive id alone is not a name')
})

// A datlink with a hash is a promise about content. If the hash or length doesn't match
// what is stored, the CLI refuses rather than silently using something else.
test('a datlink must match exactly', async t => {
  const { length, fork, id, hash } = decode(code_link)
  const wrong_hash = `dat://${length}.${fork}.${id}.${'0'.repeat(64)}`
  const wrong_length = `dat://${length + 5}.${fork}.${id}.${hash}`
  t.is((await cli('pkg', '+x', wrong_hash)).err, 'Disk hash mismatch')
  t.is((await cli('pkg', '+x', wrong_length)).err, 'Disk revision is unavailable')
  t.is((await cli('pkg', '+x', 'dat://not-a-datlink')).err, 'Invalid dat uri: dat://not-a-datlink', 'malformed datlink refused')
  t.is((await cli('pkg', '+x', './no-such-folder')).err, `No such file or folder: ${path.join(repo, 'no-such-folder')}`)
})

// A path says so: it starts with ./, ../ or /. A bare name is a package, never a folder,
// so the forms can't overlap. `plain` here is a folder, not a package.
test('a local path must start with ./, ../ or /', async t => {
  fs.mkdirSync(path.join(home, 'plain'))
  fs.writeFileSync(path.join(home, 'plain', 'file.txt'), 'in a folder\n')
  t.is((await cli_in(home, 'pkg', '+from-path', './plain')).code, 0, 'a path is a path')
  t.is((await cli_in(home, 'pkg', '+from-name', 'plain')).err, 'Unknown pack or source: plain', 'a name is never a folder')
})

// Adding /<file> to a specifier runs that file as a generator instead of copying.
// Options after ? reach the generator, which writes whatever the app needs.
test('generator specifiers run a file from a drive', async t => {
  const specs = {
    'gen-name': 'sample/generate?ask=no',
    'gen-link': code_link + '/generate?ask=no',
    'gen-id': `dat://${decode(code_link).id}/generate?ask=no`
  }
  for (const [name, spec] of Object.entries(specs)) {
    const result = await cli('pkg', '+' + name, spec)
    t.is(result.code, 0, result.err)
    const folder = await export_pkg(name)
    t.alike(fs.readdirSync(folder), ['config.json'], name)
    t.alike(read_json(path.join(folder, 'config.json')), { ask: 'no' }, 'options reached the generator')
  }
})

// Generators and a bot's index.js run straight from their drive: bare-module's Loader reads
// every file through the drive, so nothing is copied to disk first. A dynamic
// import() would load code around the Loader, so it is refused.
test('drive code runs straight from the drive; dynamic import() is refused', async t => {
  const code = path.join(home, 'sneaky-code')
  fs.mkdirSync(code)
  fs.writeFileSync(path.join(code, 'generate.js'), "module.exports = async function () { await import('bare-fs') }\n")
  t.is((await cli('pkg', '+sneaky-code', code)).code, 0)
  const result = await cli('pkg', '+sneaky', 'sneaky-code/generate')
  t.ok(result.err.startsWith('Dynamic import is disabled'), 'refused')
  t.absent(fs.existsSync(path.join(home, storage, 'code')), 'no code was copied to disk')
})

// The one step way to make a bot: run the generator and register the result.
// A new bot is stopped, and it is a bot only: `cli pkg` does not list it.
test('bot +<name> <generator> creates a stopped bot', async t => {
  const created = await cli('bot', '+alice', 'sample/generate?ask=no')
  t.is(created.code, 0, created.err)
  t.ok(created.out.includes('Status: stopped'), 'starts stopped')
  t.ok((await cli('bot')).out.includes('Name: alice'), 'listed')
  t.is((await cli('pkg', 'alice')).err, 'Unknown pack: alice', 'not a package')
  t.absent((await cli('pkg')).out.includes('Name: alice'), 'not listed as one')
})

// bot.json tells the CLI what to run. The CLI writes it itself, not the generator:
// the pinned datlink of the drive the generator came from, plus its index.js.
// The code can't change under a bot without its datlink changing.
test('bot.json pins the code the bot runs', async t => {
  const folder = await export_pkg('alice', 'bot')
  t.alike(fs.readdirSync(folder).sort(), ['bot.json', 'config.json'])
  t.is(read_json(path.join(folder, 'bot.json')).run, code_link + '/index.js')
})

// A bot's drive is just a drive with a bot.json in it, so it can also be written by
// hand, imported as a package, and then registered as a bot as it is.
test('bot +<name> <drive> uses a drive that already has a bot.json', async t => {
  const folder = path.join(home, 'carol-config')
  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder, 'bot.json'), JSON.stringify({ run: code_link + '/index.js' }))
  t.is((await cli('pkg', '+carol-config', folder)).code, 0)
  const result = await cli('bot', '+carol', 'carol-config')
  t.is(result.code, 0, result.err)
  t.is(drive_of(result), revision_of(await cli('pkg', 'carol-config')))
})

// A local folder can be a bot too, if it has a bot.json: it is imported into a new drive,
// which becomes the bot's drive, and the bot runs the code its bot.json names.
test('bot +<name> <folder> makes a bot from a folder with a bot.json', async t => {
  const folder = path.join(home, 'erin-folder')
  fs.mkdirSync(folder)
  fs.writeFileSync(path.join(folder, 'bot.json'), JSON.stringify({ run: code_link + '/index.js' }))
  const result = await cli_in(home, 'bot', '+erin', './erin-folder')
  t.is(result.code, 0, result.err)
  t.is((await cli('pkg', 'erin')).code, 1, 'its drive is not a package')
  t.is((await cli('bot', 'erin', '--run')).code, 0)
  await cli('bot', 'erin', '--end')
  t.ok((await cli('bot', 'erin', '--log')).out.includes('sample stopping'), 'it ran the code its bot.json names')
  t.is((await cli('bot', '-erin')).out, 'Deleted: erin')
})

// --run starts a bot as a background daemon and gives the terminal back; the bot
// keeps running after this command exits. Status shows it running, a second --run is
// refused, and --end stops it.
test('bot <name> --run starts it in the background; --end stops it', async t => {
  const started = await cli('bot', 'alice', '--run')
  t.is(started.code, 0, started.err)
  t.ok(started.out.includes('Status: running'), 'returns with the bot running')
  t.ok(started.out.includes('cli bot alice --log'), 'says where its output went')
  t.ok((await cli('bot', 'alice')).out.includes('Status: running'), 'still running after --run exited')
  t.is((await cli('bot', 'alice', '--run')).err, 'This bot is already running')

  t.ok((await cli('bot', 'alice', '--end')).out.includes('Status: stopped'), '--end stops it')
})

// A bot logs to a hypercore of its own, not to a file, and keeps appending to the same
// one every time it runs. The daemon owns that storage and runs the bot inside itself, so
// the log can be read while the bot is still running.
test('bot <name> --log is what the bot logged, run after run', async t => {
  const first = await cli('bot', 'alice', '--log')
  t.ok(first.out.includes('sample started'), 'what index.js logged')
  t.ok(first.out.includes('sample stopping'), 'including its clean shutdown')
  t.absent(fs.existsSync(path.join(home, storage, 'run', 'alice.log')), 'no log file anywhere')

  t.is((await cli('bot', 'alice', '--run')).code, 0)
  const while_running = await cli('bot', 'alice', '--log')
  t.ok(while_running.out.includes('sample started'), 'readable while the bot runs')
  await cli('bot', 'alice', '--end')

  const second = await cli('bot', 'alice', '--log')
  t.is(count(second.out, 'sample started'), 2, 'the second run appended to the same log')
  t.ok(second.out.startsWith(first.out), 'the first run is still there, unchanged')
})

// `cli bot <name>` says how many lines the log holds, and --log=<count> prints only the
// newest ones, so a long log can be read from its end.
test('bot <name> shows the log length; --log=<count> prints the newest lines', async t => {
  const length = Number((await cli('bot', 'alice')).out.match(/^Botlog: (\d+) lines$/m)[1])
  t.is(length, 4, 'two runs of the sample, two lines each')
  t.absent((await cli('bot', 'alice', '--log')).out.includes('Status:'), 'the status block is printed, not logged')
  t.is((await cli('bot', 'alice', '--log=1')).out, 'sample stopping', 'only the newest line')
  t.is((await cli('bot', 'alice', '--log=' + length)).out, (await cli('bot', 'alice', '--log')).out, 'all of them')
  t.is((await cli('bot', 'alice', '--log=0')).code, 1, 'a count is at least 1')
})

// One daemon per storage root owns the drives and runs the bots, started by the first
// command that needs it and gone once nothing is left to do. It is what makes the two
// above work: commands no longer take the storage lock for themselves.
test('the daemon owns the storage, so commands do not have to', async t => {
  const pidfile = path.join(home, storage, 'ds.pid')
  t.absent(fs.existsSync(pidfile), 'nothing running between commands')

  t.is((await cli('bot', 'alice', '--run')).code, 0)
  t.ok(fs.existsSync(pidfile), 'a running bot keeps it up')
  t.is((await cli('pkg', '+while-running', sample)).code, 0, 'drives can still be made while a bot runs')

  await cli('bot', 'alice', '--end')
  t.ok(await until(() => !fs.existsSync(pidfile)), 'and it exits once nothing is left to do')
})

// --run --attach starts the bot and shows what it logs in this terminal. Ctrl+C (SIGINT)
// only stops watching: the bot keeps running, and attaching again watches the same run.
// Only --end stops it, and every attached terminal then sees it stop.
test('bot <name> --run --attach watches it; Ctrl+C detaches, --end stops it', async t => {
  const first = launch(repo, ['bot', 'alice', '--run', '--attach'])
  t.ok(await until(async () => (await cli('bot', 'alice')).out.includes('Status: running')), 'running')
  first.child.kill('SIGINT')
  const detached = await first.exited
  t.is(detached.code, 0)
  t.ok(detached.out.endsWith('Detached. alice is still running; stop it with: cli bot alice --end'), 'says it let go')
  t.ok((await cli('bot', 'alice')).out.includes('Status: running'), 'and the bot is still running')

  const second = launch(repo, ['bot', 'alice', '--run', '--attach'])
  t.ok(await until(() => second.printed().includes('Status: running')), 'attached to the same run')
  t.ok((await cli('bot', 'alice', '--end')).out.includes('Status: stopped'), '--end stops it')
  const ended = await second.exited
  t.is(ended.code, 0)
  t.ok(ended.out.includes('sample stopping'), 'the attached terminal saw it shut down')
  t.ok(ended.out.endsWith('Status: stopped'), 'and ends with its state')
})

// What a running bot saves is kept: its drive moves to a new revision, and
// `cli bot <name> <dirpath>` copies out what it has now.
test('what a bot saves while running is kept', async t => {
  const folder = await export_pkg('alice', 'bot')
  t.is(read_json(path.join(folder, 'bot.json')).run, code_link + '/index.js', 'still the same code')
  t.is(fs.readFileSync(path.join(folder, 'data.txt'), 'utf8'), 'saved while running')
})

// Two bots on one drive would write their data into the same drive, so a drive is the
// drive of one bot at most, and it must contain bot.json. A local folder or local
// generator without a bot.json is refused, and leaves nothing behind.
test('bot registration is refused when it would clash', async t => {
  const missing = 'A bot pack must contain bot.json, which says what to run'
  const taken = 'That pack is already the bot pack of bot: alice'
  const alice = drive_of(await cli('bot', 'alice'))
  t.is((await cli('bot', '+alice', 'sample/generate?ask=no')).err, 'Bot already exists: alice')
  t.is((await cli('bot', '+dave', 'carol-config')).err, 'That pack is already the bot pack of bot: carol', 'by package name')
  t.is((await cli('bot', '+dave', alice)).err, taken, 'by datlink')
  t.is((await cli('bot', '+dave', `dat://${decode(alice).id}`)).err, taken, 'by drive id')
  t.is((await cli('bot', '+dave', 'by-link')).err, missing)
  t.is((await cli('bot', '+dave', sample)).err, missing, 'a local folder without bot.json')
  t.is((await cli('bot', '+dave', path.join(sample, 'generate.js'))).err, missing, 'a local generator that writes none')
  t.is((await cli('pkg', 'dave')).code, 1, 'and nothing was kept')
})

// A bot's code drive asks in its package.json for what its sandbox may do
// (sandbox/cap.md). Only those caps can be granted, each grant belongs to that bot, and a
// bot that asks for a cap it was not granted does not start.
test('bot <name> --cap grants what the code drive asks for', async t => {
  const folder = path.join(home, 'net-code')
  fs.mkdirSync(folder)
  for (const file of ['generate.js', 'index.js']) fs.copyFileSync(path.join(sample, file), path.join(folder, file))
  fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ caps: { net: ['allow@104.20.23.154:tcp:443'], ports: ['8080:8080'] } }))
  t.is((await cli('pkg', '+net-code', folder)).code, 0)
  t.is((await cli('bot', '+gus', 'net-code/generate')).code, 0)
  const net = 'net:allow@104.20.23.154:tcp:443'
  const port = 'ports:8080:8080'

  t.is((await cli('bot', 'gus', '--cap')).out, `not granted ${net}\nnot granted ${port}`, 'what it asks for')
  t.is((await cli('bot', 'gus', '--run')).err, `This bot asks for caps that are not granted: ${net}, ${port}`, 'does not start')
  t.is((await cli('bot', 'gus', '--cap', '+' + net)).out, `granted     ${net}`, 'one cap')
  t.is((await cli('bot', 'gus', '--cap', port)).out, `not granted ${port}`, 'the other is still not')
  t.is((await cli('bot', 'gus', '--cap', '+')).out, `granted     ${net}\ngranted     ${port}`, 'all of them')
  t.is((await cli('bot', 'gus', '--run')).code, 0, 'so it starts')
  await cli('bot', 'gus', '--end')
  t.is((await cli('bot', 'gus', '--cap', '-' + port)).out, `not granted ${port}`, 'taken back')
  t.is((await cli('bot', 'gus', '--cap', '+ports:9090:9090')).err, 'This bot does not ask for ports:9090:9090', 'only what it asks for')
  t.is((await cli('bot', 'gus', '--cap', '+nothing')).err, 'Invalid cap: write it as <kind>:<value>, like net:allow@104.20.23.154:tcp:443')
  t.is((await cli('bot', 'gus', '--cap', '-')).out, `not granted ${net}\nnot granted ${port}`, 'all taken back')
  t.is((await cli('bot', 'alice', '--cap')).out, 'This bot asks for no caps.', 'a code drive without caps')
  t.is((await cli('bot', 'gus', '--cap', '+')).code, 0)
  t.is((await cli('bot', '-gus')).code, 0)
  t.absent(read_json(path.join(home, storage, 'caps.json')).gus, 'deleting the bot deletes its grants')

  fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ caps: { folders: ['/:/host'] } }))
  t.is((await cli('pkg', '+folder-code', folder)).code, 0)
  t.is((await cli('bot', '+fay', 'folder-code/generate')).code, 0)
  t.is((await cli('bot', 'fay', '--cap')).err, 'Unknown cap: folders. A code pack can ask for net and ports', 'a cap datashell does not pass')
  t.is((await cli('bot', '-fay')).code, 0)
})

// Deleting a bot removes its own drive, but never the code it was made from.
test('bot -<name> deletes the bot and its drive, keeping the code', async t => {
  const { id } = decode(drive_of(await cli('bot', 'alice')))
  t.is((await cli('bot', '-alice')).out, 'Deleted: alice')
  t.is((await cli('bot', 'alice')).err, 'Unknown bot: alice')
  t.is((await cli('pkg', '+gone', id)).err, `Unknown pack or source: ${id}`, 'its drive is gone too')
  t.is(revision_of(await cli('pkg', 'sample')), code_link, 'code package kept')
})

// Deleting a package removes it and its local data, freeing the name. Once the data is
// gone the drive is no longer a source: nothing local answers for that id any more.
test('pkg -<name> deletes a package', async t => {
  const id = decode(drive_of(await cli('pkg', 'by-name'))).id
  t.is((await cli('pkg', '-by-name')).out, 'Deleted: by-name')
  t.is((await cli('pkg', 'by-name')).code, 1)
  t.is((await cli('pkg', '+gone', id)).err, `Unknown pack or source: ${id}`, 'its data is gone too')
  t.is((await cli('pkg', '+by-name', 'sample')).code, 0, 'name is free again')
})

// carol was made from the package carol-config, so the two share one drive. Deleting the
// package only frees its name: the bot keeps the drive, and what it saved in it.
test('pkg -<name> leaves the bot that uses its drive', async t => {
  const { id } = decode(drive_of(await cli('pkg', 'carol-config')))
  t.is((await cli('pkg', '-carol-config')).out, 'Deleted: carol-config')
  t.is((await cli('pkg', 'carol-config')).code, 1, 'the name is gone')
  t.is(decode(drive_of(await cli('bot', 'carol'))).id, id, 'the bot is still there, with its drive')
  t.is((await cli('pkg', '+carol-copy', `dat://${id}`)).code, 0, 'and the drive still has its data')
})

// The pkg commands are a thin layer over the pkg module (../lib/node_modules/pkg/README.md), which
// works on its own. Here is the same import, export and delete, called as functions.
test('pkg module: package operations as plain functions', async t => {
  const pkgs = await pkg(path.join(home, 'pkg-api'))
  const { drive: link } = await pkgs.add('code', sample)
  t.alike(pkgs.all(), ['code'], 'registered')
  const { revision } = await pkgs.see('code')
  t.alike(await pkgs.see(link), { name: 'code', drive: link, revision }, 'see takes the name or the datlink')
  const name = Object.keys(files_of(sample))[0]
  for (const each of ['code', link, revision]) {
    const drive = await pkgs.get(each)
    t.is(await pkgs.datlink(drive), revision, 'get opens the drive, at the revision a datlink names')
    t.is((await drive.get('/' + name)).toString(), files_of(sample)[name], 'and reads it with its own get')
    await drive.close()
  }
  const folder = await pkgs.out('code', path.join(home, 'pkg-api-export'))
  t.alike(files_of(folder), files_of(sample), 'exported')
  t.is(await pkgs.add('x', './sample').catch(err => err.message), 'Not an absolute path: ./sample', 'the caller makes a path absolute')
  await pkgs.del('code')
  t.alike(pkgs.all(), [], 'removed')
  await pkgs.close()
})

// A datlink names a drive, or one revision of it (../lib/node_modules/ref/README.md), and
// turns into its parts and back, as a string or as bytes.
test('ref module: a datlink in every form, as a string and as bytes', async t => {
  const [length, fork, id, hash] = code_link.slice('dat://'.length).split('.')
  const forms = [code_link + '/generate.js?ask=no#first', `dat://${length}.${fork}.${id}`, `dat://${fork}.${id}`, `dat://${id}`, 'my-app/generate?ask=no', `${length}.${fork}.my-app`]
  for (const form of forms) t.is(encode(decode(form)), form, form)
  const ref = decode(code_link + '/generate.js?ask=no#first')
  t.alike(ref, { length: Number(length), fork: Number(fork), id, hash, path: '/generate.js', env: { ask: 'no' }, arg: 'first' }, 'its parts')
  t.alike(decode(encode(ref, 'binary')), ref, 'as bytes, the same parts')
  t.exception(() => encode(decode('my-app'), 'binary'), /Only a disk id has a binary dat uri/, 'a name has no bytes')
})

// A drive may require the runtime (bare-fs, bare-path, bare-subprocess, ...) and whatever
// else it lists in its own package.json, nothing more. A listed module has to be installed
// where datashell runs, and it says so by name when it isn't. Requiring something the
// drive never listed doesn't link at all, because reading a drive is asynchronous and
// linking is not.
test('a drive declares what it needs, and a grant lets it have it', async t => {
  const fixture = (name, deps) => {
    const folder = path.join(home, name)
    fs.mkdirSync(folder)
    fs.writeFileSync(path.join(folder, 'generate.js'), "require('bare-ws')\nmodule.exports = async function (drive) {}\n")
    if (deps) fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ dependencies: deps }))
    return folder
  }
  t.is((await cli('pkg', '+listed', fixture('listed-code', { 'bare-ws': '3.1.0' }))).code, 0)
  t.is((await cli('pkg', '+from-listed', 'listed/generate')).err, 'This pack requires bare-ws, which it was not granted', 'declaring is not granting')

  t.is((await cli('cap', '+bare-ws')).code, 0)
  t.is((await cli('pkg', '+from-granted', 'listed/generate')).code, 0, 'declared and granted, so it is there')

  t.is((await cli('pkg', '+unlisted', fixture('unlisted-code', null))).code, 0)
  t.is((await cli('pkg', '+from-unlisted', 'unlisted/generate')).err, "Cannot find module 'bare-ws'", 'a grant is not a declaration either')

  t.is((await cli('pkg', '+absent', fixture('absent-code', { 'no-such-module': '1.0.0' }))).code, 0)
  t.is((await cli('cap', '+no-such-module')).code, 0)
  t.is((await cli('pkg', '+from-absent', 'absent/generate')).err, 'This pack needs no-such-module, which is not installed here')
})

// What a drive may require is a capability, and capabilities are granted by name
// (cap/README.md). Builtins compute and touch nothing, so they are never asked for;
// everything else is refused until `cli cap +<name>`, and revoking takes it back.
test('cap module: grant, see, revoke', async t => {
  t.ok((await cli('cap', '--expand')).out.includes('bare-path'), 'a builtin needs no grant')
  t.ok((await cli('cap', 'bare-path')).out.includes('Kind: builtin'))
  t.ok((await cli('cap', 'bare-fs')).out.includes('Granted: no'), 'a cap starts ungranted')

  t.ok((await cli('cap', '+bare-fs')).out.includes('Granted: yes'), 'granting prints what it granted')
  t.ok((await cli('cap')).out.includes('bare-fs'), 'and the listing has it')

  t.is((await cli('cap', '-bare-fs')).out, 'Revoked everywhere: bare-fs')
  t.ok((await cli('cap', 'bare-fs')).out.includes('Granted: no'), 'and it is gone again')
})

// The bot commands are a thin layer over the bot module (../lib/node_modules/bot/README.md),
// built on pkg. A bot runs in this process: start it, it saves data to its drive, stop it,
// and the bot now points at the revision with that data.
test('job module: start a bot, let it save, stop it', async t => {
  const pkgs = await pkg(path.join(home, 'job-api'))
  const bots = await job(pkgs)
  await pkgs.add('code', sample)
  const { drive: created } = await bots.add('hello', 'code/generate')

  const printed = []
  let stopped = null
  bots.on('done', (name, error) => { stopped = { name, error } })
  t.ok((await bots.run('hello', line => printed.push(line))).running, 'run returns once the bot runs')
  await bots.end('hello')
  t.alike(stopped, { name: 'hello', error: null }, "on('done') says when it stops")
  const seen = await bots.see('hello', { log: true })
  t.absent(seen.running, 'stopped')
  t.alike(printed, seen.log, 'print got each line it logged, and nothing else')
  t.alike((await bots.see('hello', { log: 1 })).log, seen.log.slice(-1), 'or only the newest')

  t.not(seen.drive, created, 'moved to a newer revision')
  const folder = await bots.out('hello', path.join(home, 'job-api-export'))
  t.is(fs.readFileSync(path.join(folder, 'data.txt'), 'utf8'), 'saved while running')
  await bots.close()
  await pkgs.close()
})

// index.js can also hand on('exit') a listener and return straight away. The bot then
// keeps running, and the listener runs when the bot is asked to stop, before it ends.
test("on('exit', listener) keeps a bot running and runs the listener at the end", async t => {
  const code = path.join(home, 'listener-code')
  fs.mkdirSync(code)
  fs.writeFileSync(path.join(code, 'index.js'), [
    'module.exports = async function (drive, { on, log }) {',
    "  on('exit', async () => { await drive.put('/goodbye.txt', Buffer.from('cleaned up')); log('listener ran') })",
    "  log('returned straight away')",
    '}'
  ].join('\n') + '\n')
  fs.writeFileSync(path.join(code, 'generate.js'), 'module.exports = async function () {}\n')
  const pkgs = await pkg(path.join(home, 'listener-api'))
  const bots = await job(pkgs)
  await pkgs.add('listener-code', code)
  await bots.add('ivy', 'listener-code/generate')
  const logged = async () => (await bots.see('ivy', { log: true })).log

  await bots.run('ivy', () => {})
  t.ok(await until(async () => (await logged()).includes('returned straight away')), 'index.js returned')
  t.ok((await bots.see('ivy')).running, 'and the bot is still running')
  await bots.end('ivy')
  t.is((await logged()).at(-1), 'listener ran', 'the listener ran when it was stopped')
  const folder = await bots.out('ivy', path.join(home, 'listener-export'))
  t.is(fs.readFileSync(path.join(folder, 'goodbye.txt'), 'utf8'), 'cleaned up', 'and what it saved is kept')
  await bots.close()
  await pkgs.close()
})

// require is only read ahead when it is called with its name written out, so
// require.resolve() is refused before the bot's code runs, and says where it is.
test('require.resolve() in index.js is refused before the bot runs', async t => {
  const code = path.join(home, 'resolve-code')
  fs.mkdirSync(code)
  fs.writeFileSync(path.join(code, 'index.js'), [
    'module.exports = async function (drive, { log }) {',
    "  try { require.resolve('bare-fs') } catch (err) { log(err.code) }",
    '}'
  ].join('\n') + '\n')
  fs.writeFileSync(path.join(code, 'generate.js'), 'module.exports = async function () {}\n')
  const pkgs = await pkg(path.join(home, 'resolve-api'))
  const bots = await job(pkgs)
  await pkgs.add('resolve-code', code)
  await bots.add('rex', 'resolve-code/generate')

  const refused = await bots.run('rex', () => {}).catch(err => err.message)
  t.is(refused, "drive:///index.js line 2: require can only be called as require('<name>'), with the name written out")
  t.absent((await bots.see('rex')).running, 'the bot never started')
  await bots.close()
  await pkgs.close()
})

// cli.js only reads the command line; the work is in ../lib/runtime.js (one api over pkg and
// bot), so another command line tool can do the same things to the same storage without
// going through argument parsing. Here is a package, a bot, its run and its log, as calls.
test('runtime module: the cli as plain functions', async t => {
  const ds = await runtime(path.join(home, 'runtime-api'))
  await ds.pkg.add('code', sample)
  await ds.bot.add('hello', 'code/generate')
  t.alike([ds.pkg.all(), ds.bot.all()], [['code'], ['hello']], 'a code package and a bot')

  await ds.bot.run('hello', () => {})
  t.ok((await ds.bot.see('hello')).running, 'running')
  await ds.bot.end('hello')
  t.ok((await ds.bot.see('hello', { log: true })).log.includes('sample stopping'), 'its log core has what it printed')

  await ds.bot.del('hello')
  t.alike(ds.bot.all(), [], 'bot gone')
  t.is((await ds.bot.see('hello').catch(err => err.message)), 'Unknown bot: hello')
  await ds.close()
})

unhook('remove the throwaway home folder', () => {
  fs.rmSync(home, { recursive: true, force: true })
})
