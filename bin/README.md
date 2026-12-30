# datashell

The `cli` command: named packs (`cli pkg`), bots that run from them (`cli bot`), and the
modules a generator may require (`cli cap`). In a clone of this repository it is `npx cli`.

Each section lists every command in one line, and links to the module readme that explains
it in full. 📦 marks a command that works. The words these readmes use are explained in
[GLOSSARY.md](GLOSSARY.md). How to write a generator is in [GENERATORS.md](GENERATORS.md), what
the code in a pack may do on this machine, and who decides, is in
[CAPABILITIES.md](CAPABILITIES.md), and how the cli, the daemon and the storage fit together is
in [DESIGN.md](DESIGN.md).

## Packs

A pack is a name for a [disk](GLOSSARY.md#disk). A disk is addressed by its public key, which stays the
same when its files change; a [dat uri](../lib/node_modules/ref/README.md), `dat://<id>`, names
it, and a dat uri with a length and a hash names one revision of it. The key is a long string,
so the name is what you type. In full:
[pkg/README.md](../lib/node_modules/pkg/README.md).

| Command | What it does | |
| --- | --- | --- |
| `cli pkg` | List every pack | 📦 |
| `cli pkg +<name> <specifier>` | Make a new pack from a folder, a pack, or a generator | 📦 |
| `cli pkg <name>` | Its name, the dat uri of its disk, and of the disk's revision now | 📦 |
| `cli pkg <name> <dirpath>` | Copy its files into a new folder | 📦 |
| `cli pkg -<name>` | Delete it and its disk's data. A bot made from it keeps the disk | 📦 |

```sh
cli pkg +demo ./demo
# Name: demo
# Disk: dat://8enyhokhcquxofnzbr1n7dgkktbmmzy5i8x7go1x4gjb8f58qfyy
# Revision: dat://3.0.8enyhokhcquxofnzbr1n7dgkktbmmzy5i8x7go1x4gjb8f58qfyy.b81d8037…
```

## Bots

A bot runs code from a pack, and can be stopped and started again. It keeps what it
saves in a bot pack of its own, so two bots made from one pack are two separate things. In
full: [bot/README.md](../lib/node_modules/bot/README.md).

| Command | What it does | |
| --- | --- | --- |
| `cli bot` | List every bot | 📦 |
| `cli bot +<name> <specifier>` | Make a new bot. Its bot pack must end up with a `bot.json` | 📦 |
| `cli bot <name>` | Its bot pack, out pack, botlog length, and whether it runs | 📦 |
| `cli bot <name> <dirpath>` | Copy its bot pack's files into a new folder | 📦 |
| `cli bot <name> --build` | Run the code pack's `build.js`, with its commands in a sandbox, and save the sandbox into the out pack | 📦 |
| `cli bot <name> --run` | Start it in the background | 📦 |
| `cli bot <name> --run --attach` | Watch it in this terminal, starting it first if needed. Ctrl+C stops watching, not the bot | 📦 |
| `cli bot <name> --log` | Everything it has logged, across every run | 📦 |
| `cli bot <name> --log=<count>` | Only its newest `<count>` lines | 📦 |
| `cli bot <name> --end` | Stop it. Nothing else stops a bot | 📦 |
| `cli bot <name> --cap` | The caps its code pack asks for, and which are granted. `+` grants them all, `-` takes them all back, and `+<cap>` or `-<cap>` one ([caps](../lib/node_modules/sandbox/cap.md)) | 📦 |
| `cli bot -<name>` | Delete it, its bot pack, and its botlog and audit core | 📦 |

```sh
cli bot +mybot demo/generate
# Name: mybot
# Bot pack: dat://2.0.wrueczrc91su5jpaaa58sh98x1dqy6ogam4s98nssxaj59qt7ioo.df2721aa…
# Out pack: dat://0.0.y4qhrwwa75m3rtixyjuwcmfenoytep1kuej8fnqc18rr641swpsy.bb30a42c…
# Botlog: 0 lines
# Status: stopped

cli bot mybot --run
# … the same lines, with Status: running
# Running in the background. Its botlog: cli bot mybot --log
```

A bot also needs a `bot.json`, the file that says what code it runs
([bot](../lib/node_modules/bot/README.md#what-a-bot-is)). For a generator in a pack, the cli
writes it, pointing at `index.js` in that same pack. A local folder must already contain one,
and a local generator file must write one.

## Caps

A bot's caps are what its sandbox may do, granted with `cli bot <name> --cap`, above. A
generator's caps are modules it may `require`. Three modules, the builtins, only compute, so a
generator may require them without a grant. Every other module is a cap, and a generator gets it
only once it is granted. In full: [cap/README.md](../lib/node_modules/cap/README.md).

| Command | What it does | |
| --- | --- | --- |
| `cli cap` | List what is granted | 📦 |
| `cli cap --expand` | List the builtins and what is granted | 📦 |
| `cli cap <name>` | Whether it is a builtin or a cap, and whether it is granted | 📦 |
| `cli cap +<name>` | Grant it | 📦 |
| `cli cap -<name>` | Revoke it, for every generator | 📦 |

## Specifiers

`cli pkg +<name> <specifier>` and `cli bot +<name> <specifier>` take three kinds of
specifier. Each kind either copies, or, with a file path after it, runs that file as a
[generator](GENERATORS.md) into the new pack:

| Kind | Copies | Runs a generator |
| --- | --- | --- |
| a local path | a folder: `./demo` | a file: `./lib/build.js` |
| a dat uri | `dat://8eny…`, or `dat://3.0.8eny….b81d…` | `dat://8eny…/generate`, or `dat://3.0.8eny….b81d…/generate` |
| a pack name | `demo`, or `3.0.demo` | `demo/generate` |

- **A local path** starts with `./`, `../` or `/`, so a plain name is never a folder.
- **A dat uri** names a pack, as it is now, or one revision of it when it has a length. A hash
  in it is checked. A disk id alone is written as a dat uri, `dat://<id>`. The forms are in
  [ref/README.md](../lib/node_modules/ref/README.md#the-forms).
- **A pack name** stands for its pack as it is now, and can take a fork and a length in
  front, like a dat uri: `3.0.demo` is revision 3.
- Every pack named must already be on this machine.
- `?key=value` after a generator path becomes its options, for example
  `demo/generate?ask=no`, and `.js` may be left off the file name.

## Names

A name uses letters, numbers, underscores and hyphens, and starts with a letter or a number.

## Paths

The cli resolves a relative path against the folder the command was typed in.
