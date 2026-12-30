# Generators

A generator is a js file that fills a new pack. It exports one async function. The cli makes a
new, empty pack and calls the function once with it, and the function writes the pack's first
files.

## Running one

A file in a pack is named after that pack: `cli pkg +home site/generate` runs `/generate.js`
from the pack `site` into a new pack `home`. `.js` can be left off. A file on this machine
is named by its path: `cli pkg +home ./generate.js`.

`cli bot +<name> site/generate` makes a bot the same way. When the generator is done, the cli also
writes the bot's `bot.json`, pointing at `index.js` in the generator's pack
([bot](../lib/node_modules/bot/README.md#what-a-bot-is)).

## The function

The function gets two arguments. `drive` is the new pack. `options` holds the `?key=value` pairs
after the file name, as strings: `site/generate?title=Hello&n=2` gives
`{ title: 'Hello', n: '2' }`, and no pairs give `{}`. The [example](#example) below shows one.

The pack or bot is saved only once the function returns, and what it returns is ignored. If
it throws, the cli prints the error and deletes the new pack, so the name can be used again.

## What it can use

| | |
| --- | --- |
| a builtin, `bare-path`, `bare-url` or `bare-crypto` | always |
| another module | once it is granted with `cli cap +<name>`, as [cap](../lib/node_modules/cap/README.md#which-code-gets-what) says |
| `require('./other.js')` | another file in the same pack |
| `module`, `exports`, `__filename`, `__dirname`, the globals, `Bare` | the same as a bot's [`index.js`](../lib/node_modules/bot/README.md#what-indexjs-can-use), but `Bare` is the daemon's |

A generator gets no `sandbox`. It runs in the daemon's own process, which has no terminal, so
`console.log` goes nowhere.

## Example

A pack `site` whose generator writes a page, with the html in a helper file:

```text
site/
├── package.json        { "name": "site" }
├── generate.js
└── lib/page.js
```

`lib/page.js`:

```js
module.exports = title => `<h1>${title}</h1>\n`
```

`generate.js`:

```js
const path = require('bare-path')

module.exports = async function (drive, options) {
  const page = require('./lib/page.js')
  await drive.put('/options.json', Buffer.from(JSON.stringify(options)))
  await drive.put(path.join('/site', 'index.html'), Buffer.from(page(options.title || 'untitled')))
}
```

```sh
cli pkg +site ./site
cli pkg +home 'site/generate?title=Hello'
cli pkg home ./home
```

```text
Name: site
Disk: dat://jqk9sg38…
Revision: dat://5.0.jqk9sg38….ae4e3951…
Name: home
Disk: dat://h477zgbc…
Revision: dat://3.0.h477zgbc….2995f96b…
Exported to: /…/home
```

`./home` has `options.json`, which is `{"title":"Hello"}`, and `site/index.html`, which is
`<h1>Hello</h1>`.
