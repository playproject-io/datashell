# datashell
datashell command line tool

## description

<img src="logo/datashell-logo.png" width="120" height="120">

**A Peer-to-Peer Prototyping Environment for Web Apps with User-Owned Data Vaults**

Moving data to the cloud solved users' early issues with backups and data loss, but today Big Tech companies own most of our data and control how it is used, leaving users vulnerable to privacy violations and data manipulation.

As a response to this unhealthy dependency to the Big Tech, Dat Ecosystem projects have been building a neutral common p2p infrastructure over the past 10 years. But cross-platform packaging, standards on how to build p2p apps, which give users sovereignity over their data, and educating developers how to build and bring p2p apps to the users still remains a challenge.

To address this problem, DataShell aims to create a new open standard for user-owned, GDPR compliant data vaults. Furthermore, we aim to provide developers with an open in-browser prototyping environment which they can use (or self-host) to build web apps based on the vault standard in order to create an open resilient app ecosystem that gives users full control, data portability and the ability to self-authenticate, verify data and permissionlessly combine it in new ways.

> [Read the paper](https://github.com/playproject-io/datashell/blob/main/paper/paper.pdf)

> [See the demo](https://playproject-io.github.io/datashell) (work in progress)

## usage
`npm install -g datashell`

---

### cli
```bash
ds # prints help
```

`ds` and `cli` are the same command. What each command does is in [bin/README.md](bin/README.md).

---

### config
1. add `./index.html`
```html
<!DOCTYPE html>
<html>
  <head><meta charset="utf-8"><link rel="icon" href="data:,"></head>
  <body><script src="boot.js"></script></body>
</html>
```
2. add `./boot.js` and append a version number or label to imported `shim.js` url (see code below)
   * for available version numbers or labels, check [drive.json](http://playproject.io/datashell/drive.json)
```js
const env = { version: 'latest' }
const arg = { x: 321, y: 543 }
const url = 'https://playproject.io/datashell/shim.js'
const src = `${url}?${new URLSearchParams(env)}#${new URLSearchParams(arg)}`
this.open ? document.body.append(Object.assign(document.createElement('script'), { src })) : importScripts(src)
```
3. add a `./bundle.js` file using [browserify](https://www.npmjs.com/package/browserify) in the same folder as `boot.js`
   * e.g. run `npx browserify -i STATE your-app.js -o bundle.js`
4. open `index.html` in your browser

---

### packages
How the shim loads the files of a package (the `$ref` files of modules under `<page>/node_modules/<name>/`, e.g. css and json):

- every url outside `<page>/node_modules/` is fetched as it is
- on `localhost`, `*.localhost` or an IP address: always from the page's own `node_modules/`, so local edits show up
- everywhere else (e.g. GitHub Pages, which doesn't serve `node_modules/`):
  1. the shim reads the page's root `package.json`
  2. a package listed there as a github dependency (`github:<owner>/<repo>#<commit>`) loads from `https://raw.githubusercontent.com/<owner>/<repo>/<commit>/`, and so do the github dependencies listed in that package's own `package.json`
  3. every other package loads from `<page>/node_modules/<name>/`
- pin github dependencies to a commit, without one they load from the repo's default branch
- list every dependency in the root `package.json`. internal modules (`src/node_modules/`) have no dependencies of their own
- a repository without a `package.json` (404) counts as one with 0 dependencies
- a `package.json` that can't be loaded for another reason or can't be parsed throws an error with its url
- a missing file comes back as the 404 response, so STATE shows its own fetch error
- known limitation: a package listed as a github dependency always loads from github, also when `<page>/node_modules/<name>/` holds something else with the same name. to revisit when we move off budo / browserify

---

### api

#### ⬡js - bootloader


#### ⬢js - system

Following the usage steps above, `your-app.js` will have access to the following api:
##### `const STATE = require('STATE')`
* see [doc/](https://github.com/playproject-io/datashell/tree/main/doc)
