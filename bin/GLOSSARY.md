# Glossary

The words the datashell readmes use, each after the words it needs.

## [hypercore](https://github.com/holepunchto/hypercore)

A p2p replicatable append only log of data blocks, which all higher level data structures are
built from, such as [disks](#disk) and [packs](#pack). A [botlog](#botlog) and an
[audit core](#audit-core) are each one hypercore.

## [disk](../lib/node_modules/pkg/README.md)

A Hyperdrive, a set of files stored as data, with its own id.

## [disk id](../lib/node_modules/ref/README.md#the-forms)

A [disk](#disk)'s public key, a long string like `8enyhokh…qfyy`. It stays the same when the
disk's files change.

## [dat uri](../lib/node_modules/ref/README.md)

`dat://<id>` names a [disk](#disk), and `dat://<length>.<fork>.<id>.<hash>` names one revision
of it, whose hash is checked when it is opened. The forms in between, and a pack name in the
place of the id, are in the [ref](../lib/node_modules/ref/README.md) module, which reads and writes
one.

## [pack](../lib/node_modules/pkg/README.md)

A [disk](#disk) with a name, made with `cli pkg +<name>`. A pack can hold code or only data.

## [specifier](README.md#specifiers)

What follows the name in `cli pkg +<name>` and `cli bot +<name>`: a local path, or a `ref`: a
[dat uri](#dat-uri) or a [pack](#pack) name.

## [generator](GENERATORS.md)

A js file that fills a new [pack](#pack). A [specifier](#specifier) names it with a file path
after it, like `demo/generate`.

## [builtin](../lib/node_modules/cap/README.md#builtins-and-caps)

One of three modules, `bare-path`, `bare-url` and `bare-crypto`, that the code in any
[pack](#pack) may require without a grant. They only compute: they read no files and open no
connections.

## [code pack](../lib/node_modules/bot/README.md#what-a-bot-is)

The [pack](#pack) that holds a [bot](#bot)'s code. The [dat uri](#dat-uri) in
[`bot.json`](#botjson) names it, at one revision.

## [bot pack](../lib/node_modules/bot/README.md#what-a-bot-is)

The [pack](#pack) a [bot](#bot) keeps its own files in, including its [`bot.json`](#botjson).
Every bot has its own.

## [`bot.json`](../lib/node_modules/bot/README.md#what-a-bot-is)

A file in a [bot pack](#bot-pack) that says which code the bot runs:
`{ "run": "dat://…/index.js" }`.

## [sandbox](../lib/node_modules/sandbox/README.md)

A small virtual machine on this machine, made with `msb`, the command line tool of microsandbox.
Code inside it cannot reach this machine's files or network, apart from what its [caps](#cap)
allow. A bot's `index.js` gets it from `require('sandbox')`: `run`, `start`, `put`, `get` and
`logs`.

## [out pack](../lib/node_modules/bot/README.md#buildjs)

The [pack](#pack) `cli bot <name> --build` saves into. Every [bot](#bot) has its own.

## [build](../lib/node_modules/bot/README.md#buildjs)

`build.js`, an optional file in the [code pack](#code-pack). `cli bot <name> --build` runs it
once, with its commands inside a [sandbox](#sandbox), to prepare what the bot needs.

## [bot](../lib/node_modules/bot/README.md)

Code from a [pack](#pack) that keeps running until it is stopped. `cli bot +<name>` makes one,
`cli bot <name> --run` starts it, and `cli bot <name> --end` stops it. Its `index.js`, the file
in the [code pack](#code-pack) that it runs, exports one async function, which is called when
the bot starts.

## [cap](../lib/node_modules/sandbox/cap.md)

A capability that can be granted or denied. For a [bot](#bot), one thing its
[sandbox](#sandbox) may do, like reach one IP on the network, granted to that bot with
`cli bot <name> --cap`. For a [generator](#generator), a module that is not a
[builtin](#builtin), for example `bare-fs`, granted with `cli cap +<name>`.

## [botlog](../lib/node_modules/bot/README.md#commands)

Everything a [bot](#bot) has logged, line by line, across all of its runs.
`cli bot <name> --log` prints it.

## [audit core](../lib/node_modules/sandbox/README.md#identity)

A [hypercore](#hypercore) every [bot](#bot) has. Each step its [sandbox](#sandbox) takes is
written to it as a [message](#message): how a run started, each command, each file copied in or
out, and how it ended.

## [message](../lib/node_modules/sandbox/README.md#identity)

One record on an [audit core](#audit-core), or one message between a command, the [daemon](#daemon)
and a [bot](#bot): `{ head, refs, type, data, meta }`.

## [daemon](DESIGN.md#the-daemon)

The background process that keeps the storage folder open and runs the [bots](#bot). Every
`cli` command talks to it. It starts by itself and stops when no command and no bot needs it.

## [box pack](../lib/node_modules/sandbox/README.md#box-packs)

A [pack](#pack) that runs in a [sandbox](#sandbox). It is usually not run directly, but used as
a [gen pack](#gen-pack) or as a [cap pack](#cap-pack). datashell has one, built in: the
`sandbox` module.

## [gen pack](../lib/node_modules/sandbox/README.md#box-packs)

A [box pack](#box-pack) used as a builder, for a [build](#build). The built in one runs
`build.js` and sends its `sh` commands into a [sandbox](#sandbox).

## [cap pack](../lib/node_modules/sandbox/README.md#box-packs)

A [box pack](#box-pack) that other modules use as a leaf dependency, with
`require('<box-pack-name>')`, which loads the box pack's `index.js`: a driver.

## [driver api commands](../lib/node_modules/sandbox/README.md#the-api-requiresandbox)

What a [cap pack](#cap-pack) exports to the modules that use it. A driver translates between js
and [sandbox](#sandbox) commands: sometimes one request and one response, sometimes an answer
from memory instead of the sandbox, and sometimes several sandbox commands.
