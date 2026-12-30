const pkg = require('pkg')
const bot = require('bot')

module.exports = runtime

async function runtime (root) {
  const pkgs = await pkg(root)
  const bots = await bot(pkgs)

  return {
    root: pkgs.root,
    close: async () => { await bots.close(); await pkgs.close() },
    pkg: {
      add: (name, spec) => pkgs.add(name, spec, { generate: bots.generate }),
      all: pkgs.all,
      see: pkgs.see,
      out: pkgs.out,
      // a bot keeps its drive, and what it saved in it
      del: name => pkgs.del(name, { keep: bots.owner })
    },
    cap: pkgs.caps,
    bot: {
      add: bots.add,
      all: bots.all,
      see: bots.see,
      out: bots.out,
      del: bots.del,
      build: bots.build,
      run: bots.run,
      end: bots.end,
      cap: bots.cap,
      on: bots.on
    }
  }
}
