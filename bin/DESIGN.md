# datashell design

How the `cli` command is put together. How to use it is in [README.md](README.md).

## The command line

| File | Runs under | What it does |
| --- | --- | --- |
| [bin.js](bin.js) | Node | What the `cli` command points at (`package.json#bin`). Starts Bare with `bare-runtime`, the runtime npm installed, so `bare` does not have to be on `PATH`, and hands it the command line |
| [cli.js](cli.js) | Bare | Matches the command line against the commands `datashell.help()` returns, each one an api function, makes relative paths absolute against the folder the command was typed in, calls that function through `datashell()`, and turns what it returns into the printed lines. Ctrl+C while it watches a bot stops watching and leaves the bot running |

## The npm package

The repository is its own npm package, `datashell` ([package.json](../package.json)). A dependent
installs it with `npm install ./scripts --save`. `require('datashell')` gives one function,
[lib/datashell.js](../lib/datashell.js):

```js
const datashell = require('datashell')
const api = await datashell() // or datashell(root) for another storage folder
```

It returns the api in [the daemon](#the-daemon), over its socket, and starts the daemon if it
is not up. `root` is the storage folder, `~/.ds` unless given. `datashell.help()` returns every
command as json, `{ cli, api }`, like `{ "cli": "pkg -<name>", "api": "pkg.del" }`, and is what
`cli.js` reads the command line with. Besides the daemon's api, `datashell()` gives
`bot.attach(name, show)`, which `cli bot <name> --run --attach` calls: `show` gets what
`bot.see(name)` returns, then each line the bot logs, and the call settles with the bot's fields
once the bot stops ([bot/DESIGN.md](../lib/node_modules/bot/DESIGN.md#attached-commands)).

flamingo starts its container with the older Docker module,
`require('datashell/lib/node_modules/sandbox/docker')`
([sandbox/README.md](../lib/node_modules/sandbox/README.md#the-prepared-image)), because it runs
under Node and `lib/datashell.js` only under Bare.

## The modules

The parts of datashell are modules in [lib/node_modules](../lib/node_modules), so they are
required by name, like `require('pkg')`, from `lib` and from each other.

| Module | What it does |
| --- | --- |
| [pkg](../lib/node_modules/pkg/README.md) | named packs, the `cli pkg` commands |
| [bot](../lib/node_modules/bot/README.md) | bots, the `cli bot` commands. For now it gives the api of `job` |
| [job](../lib/node_modules/job/README.md) | runs the code in a pack: a bot's `index.js`, and generators for `pkg` |
| [load](../lib/node_modules/load/README.md) | loads a `.js` file from a pack for `job`, and checks every `require` in it |
| [cap](../lib/node_modules/cap/README.md) | which modules code from a pack may `require`, the `cli cap` commands |
| [sandbox](../lib/node_modules/sandbox/README.md) | the sandbox a bot's code runs commands in, and the older Docker module flamingo uses |
| [ref](../lib/node_modules/ref/README.md) | `datlink.js`, which reads and writes `dat://` references |
| [json](../lib/node_modules/json/README.md) | reads and writes datashell's json files |
| [mirror](../lib/node_modules/mirror/README.md) | copies a folder into a pack and back |
| [msg](../lib/node_modules/msg/README.md) | the messages a command and the daemon, and the daemon and a bot, send each other |

## The daemon

One daemon per storage folder owns the disk storage and runs the bots. Every command talks to
it over a unix socket, `ds.sock`, instead of opening the storage itself. So two commands can
run at the same time, a pack can be made while a bot runs, and a running bot's botlog can be
read.

| File | What it does |
| --- | --- |
| [lib/runtime.js](../lib/runtime.js) | The api over [pkg](../lib/node_modules/pkg/README.md), [bot](../lib/node_modules/bot/README.md) and [cap](../lib/node_modules/cap/README.md), in one process. The daemon runs this |
| [lib/daemon.js](../lib/daemon.js) | Owns the storage, runs the bots, and serves the api on `ds.sock` |
| [lib/datashell.js](../lib/datashell.js) | The same api, over the socket. `cli` and flamingo's `fw` use this. It starts the daemon if it is not up |

Each bot runs in a process of its own, which the daemon starts, and a command can attach to it while it runs. How a
bot runs there, and what runs in the sandbox instead, is in
[bot/DESIGN.md](../lib/node_modules/bot/DESIGN.md#where-a-bot-runs). A generator runs in the
daemon's own process.

The first command that needs the daemon starts it. While it is up, `ds.pid` holds its pid. It
exits once no command is connected and no bot is running, and because the bots ask it for their storage,
it stays up for as long as one of them runs. A daemon that crashed leaves `ds.sock` behind; the
next one checks whether anything still answers there before it takes over.

## Storage

```text
~/.ds/
├── pkgs.json       # { "<pack-name>": "dat://...", ... }, see pkg
├── bots.json       # { "<bot-name>": "dat://...", ... }, see job
├── caps.json       # { "<bot-name>": ["<kind>:<value>", ...], ... }, see job
├── grants.json     # { "<module-name>": true, ... }, see cap
├── corestore/      # every disk and hypercore, in the namespaces below
├── ds.sock         # where the daemon listens
├── ds.pid          # the daemon's pid, while it is up
└── run/            # <bot-name>.pid while that bot runs
```

`pkgs.json`, `bots.json`, `caps.json` and `grants.json` are each written to a temporary file and then
renamed into place ([json.js](../lib/node_modules/json/json.js)), so a crash never leaves half a file behind.

| Namespace in `corestore/` | What is in it |
| --- | --- |
| `pkg/<name>/<random id>` | the disk of a pack made with `cli pkg +<name>` |
| `bot/<name>/<random id>` | a bot pack made by `cli bot +<name>` |
| `build/<name>` | a bot's out pack, which `--build` writes into |
| `log/<name>` | a bot's botlog |
| `audit/<name>` | a bot's audit core, see [sandbox](../lib/node_modules/sandbox/README.md#identity) |
