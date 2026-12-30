const fs = require('bare-fs')
const path = require('bare-path')
const process = require('bare-process')
const { createServer } = require('bare-pipe')
const runtime = require('./runtime')
const msg = require('msg')

// ../bin/DESIGN.md#the-daemon
main()

async function main () {
  const root = process.argv[2]
  const socket_path = path.join(root, 'ds.sock')
  const pidfile = path.join(root, 'ds.pid')

  // A daemon that crashed leaves its socket behind. Whichever one still answers wins.
  if (fs.existsSync(socket_path)) {
    const live = await msg.open(socket_path).then(socket => socket.end(), () => false)
    if (live !== false) return
    fs.rmSync(socket_path, { force: true })
  }

  const ds = await runtime(root)
  const clients = new Set()
  const running = new Map()

  const server = createServer(socket => {
    const channel = msg(socket, 'daemon')
    clients.add(socket)
    socket.on('error', () => socket.destroy()) // a command killed mid write must not take the daemon with it
    // bare-pipe reports the far end going away as `end`, and leaves this end open
    socket.on('end', () => {
      socket.end()
      clients.delete(socket)
      // a command that goes away, Ctrl+C included, stops watching and leaves the bot running
      for (const watchers of running.values()) watchers.delete(channel)
      finished()
    })
    channel.receive(message => serve(channel, message))
  })

  // a bot stops, on its own or by --end, and so do the commands attached to it
  ds.bot.on('done', async (name, error) => {
    const watchers = running.get(name)
    running.delete(name)
    const [type, data] = error ? ['error', { message: error.message }] : ['bot.attach', await ds.bot.see(name)]
    for (const [watcher, cause] of watchers) watcher.send(cause[0], type, data, { cause })
    finished()
  })

  server.listen(socket_path)
  fs.writeFileSync(pidfile, JSON.stringify({ pid: process.pid }) + '\n', { mode: 0o600 })

  // an answer names its request's head as refs.cause, and has the request's type
  async function serve (channel, { head, type, data: args = [] }) {
    const [kind, action] = type.split('.')
    try {
      if (action === 'attach' && running.has(args[0])) return await watch(channel, head, args[0])
      if (action === 'run' || action === 'attach') return await run(channel, head, action === 'attach', args[0])
      channel.send(head[0], type, await ds[kind][action](...args), { cause: head })
    } catch (err) {
      channel.send(head[0], 'error', { message: err.message }, { cause: head })
    }
  }

  // an attached command gets the bot's fields as bot.see, then each line the bot logs as log
  async function run (channel, head, attach, name) {
    const watchers = new Map()
    const print = line => { for (const [watcher, cause] of watchers) watcher.send(cause[0], 'log', line, { cause }) }
    // what the bot logs before its fields reach the attached command waits for them
    let held = attach ? [] : null
    const seen = await ds.bot.run(name, line => held ? held.push(line) : print(line))
    running.set(name, watchers)
    if (!attach) return channel.send(head[0], 'bot.run', seen, { cause: head })
    channel.send(head[0], 'bot.see', seen, { cause: head })
    watchers.set(channel, head)
    for (const line of held) print(line)
    held = null
  }

  async function watch (channel, head, name) {
    running.get(name).set(channel, head)
    channel.send(head[0], 'bot.see', await ds.bot.see(name), { cause: head })
  }

  async function finished () {
    if (clients.size || running.size) return
    server.close()
    fs.rmSync(pidfile, { force: true })
    await ds.close()
  }
}
