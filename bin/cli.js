#!/usr/bin/env bare
const path = require('bare-path')
const process = require('bare-process')
const datashell = require('datashell')

const NAME = /^[a-zA-Z0-9][a-zA-Z0-9_-]*$/
const CAP = /^[a-z]+:\S+$/
const commands = datashell.help()

// what each api call returns, as the command line prints it
const show = {
  'pkg.add': describe_pkg,
  'pkg.all': (names, args, ds) => listing(names, name => ds.pkg.see(name).then(describe_pkg), 'No packs.'),
  'pkg.see': describe_pkg,
  'pkg.out': real => `Exported to: ${real}`,
  'pkg.del': (_, [name]) => `Deleted: ${name}`,
  'bot.add': describe_bot,
  'bot.all': (names, args, ds) => listing(names, name => ds.bot.see(name).then(describe_bot), 'No bots.'),
  'bot.see': seen => seen.log ? seen.log.join('\n') || 'This bot has logged nothing.' : describe_bot(seen),
  'bot.out': real => `Exported to: ${real}`,
  'bot.build': text => text,
  'bot.run': (seen, [name]) => describe_bot(seen) + `\nRunning in the background. Its botlog: cli bot ${name} --log`,
  'bot.end': describe_bot,
  'bot.cap': caps => caps.map(({ cap, granted }) => `${granted ? 'granted    ' : 'not granted'} ${cap}`).join('\n') || 'This bot asks for no caps.',
  'bot.del': (_, [name]) => `Deleted: ${name}`,
  'cap.list': (names, args, ds) => listing(names, name => ds.cap.info(name), 'Nothing granted.'),
  'cap.expand': text => text,
  'cap.info': text => text,
  'cap.grant': text => text,
  'cap.revoke': (_, [name]) => `Revoked everywhere: ${name}`
}

async function main () {
  const { api, args } = parse(process.cwd(), process.argv.slice(2))
  if (!api) return console.log(usage())
  const ds = await datashell()
  try {
    const [kind, action] = api.split('.')
    if (api === 'bot.attach') return console.log(await foreground(ds.bot.attach(args[0], print), args[0]))
    console.log(await show[api](await ds[kind][action](...args), args, ds))
  } finally {
    await ds.close()
  }
}

// the first command whose words match what was typed, and the arguments for its api function
function parse (cwd, argv) {
  if (argv[1] === '--help' || argv[1] === '-h') return {}
  for (const { cli, api, opts } of commands) {
    const words = cli.split(' ')
    const args = []
    const given = { ...opts }
    if (words.length === argv.length && words.every((word, i) => fit(word, argv[i], args, given, cwd))) {
      return { api, args: Object.keys(given).length ? [...args, given] : args }
    }
  }
  throw new Error(usage())
}

// whether one typed word fits one word of a command. A name, path or cap goes into args, and
// --log=<count> into given. Paths are made absolute, because the daemon has a working
// directory of its own
function fit (word, typed, args, given, cwd) {
  // +, -, <cap>, +<cap> or -<cap>, passed on as typed
  if (/^[+-]?(<cap>)?$/.test(word)) {
    const sign = /^[+-]/.test(word) ? word[0] : ''
    const cap = typed.slice(sign.length)
    if (!typed.startsWith(sign) || /^[+-]/.test(cap) || Boolean(cap) !== word.endsWith('<cap>')) return false
    if (cap && !CAP.test(cap)) throw new Error('Invalid cap: write it as <kind>:<value>, like net:allow@104.20.23.154:tcp:443')
    return args.push(typed)
  }
  if (/^[+-]?<name>$/.test(word)) {
    const sign = word[0] === '<' ? '' : word[0]
    const name = typed.slice(sign.length)
    if (!typed.startsWith(sign) || /^[+-]/.test(name)) return false
    if (!NAME.test(name)) throw new Error('Invalid name: use letters, numbers, underscores and hyphens')
    return args.push(name)
  }
  if (word === '<specifier>') return !typed.startsWith('-') && args.push(/^\.{1,2}\//.test(typed) ? path.resolve(cwd, typed) : typed)
  if (word === '<dirpath>') return !typed.startsWith('-') && args.push(path.resolve(cwd, typed))
  if (word === '--log=<count>') return /^--log=[1-9]\d*$/.test(typed) && (given.log = Number(typed.slice(6)))
  return word === typed
}

function usage () {
  return 'Usage:\n' + commands.map(({ cli }) => '  cli ' + cli).join('\n') + `

<specifier> is a local folder or file, a pack name or a dat uri;
add /<file> to run a generator from a pack.
<cap> is <kind>:<value>, like net:allow@104.20.23.154:tcp:443.
Details: bin/README.md#specifiers`
}

// what an attached command gets: the bot's fields first, then each line it logs
function print (output) {
  console.log(typeof output === 'string' ? output : describe_bot(output))
}

function describe_pkg ({ name, drive, revision }) {
  return `Name: ${name}\nDisk: ${drive}\nRevision: ${revision}`
}

function describe_bot ({ name, drive, output, log_length, running }) {
  return `Name: ${name}\nBot pack: ${drive}\nOut pack: ${output}\nBotlog: ${log_length} ${log_length === 1 ? 'line' : 'lines'}\nStatus: ${running ? 'running' : 'stopped'}`
}

async function listing (names, describe, none) {
  return (await Promise.all(names.map(describe))).join('\n\n') || none
}

// Ctrl+C stops watching the bot, not the bot
async function foreground (done, name) {
  const keep_alive = setInterval(() => {}, 1 << 30)
  try {
    return await new Promise((resolve, reject) => {
      process.once('SIGINT', () => resolve(`Detached. ${name} is still running; stop it with: cli bot ${name} --end`))
      done.then(seen => resolve(describe_bot(seen)), reject)
    })
  } finally {
    clearInterval(keep_alive)
  }
}

main()
  .then(() => process.exit(process.exitCode || 0))
  .catch(err => { console.error(err.message); process.exit(1) })
