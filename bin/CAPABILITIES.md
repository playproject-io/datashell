# Capabilities

What code from a pack may do on this machine, and who decides. This page covers every kind
of code datashell runs, what each one gets now, and what it gets under the rule.

## The rule

One rule for every kind of code: **javascript from a pack only computes.** It gets the
builtins and `sandbox`, and nothing else that reaches this machine. Reading files, starting
programs and using the network all happen inside a [sandbox](../lib/node_modules/sandbox/README.md), a small virtual machine, or in a module that drives one. What a sandbox
may do is its **caps**, and a bot's caps are granted to that bot, with `cli bot <name> --cap`.
A generator is a lib pack that exports a function taking a pack, and gets what its dependencies
are granted.

- **builtins**: `bare-path`, `bare-url` and `bare-crypto`. They only compute: they read no
  files, start no programs and open no connections, so every pack's code gets them.
- **`sandbox`**: the module that starts a sandbox and sends it commands.
- **cap**: one thing a sandbox may do, like reach one host on the network.
- **grant**: saying yes to a cap, for one bot.

The word cap means two things. For a bot, a cap is what its sandbox may do, asked for in the
code pack's `package.json` and granted with `cli bot <name> --cap`
([caps](../lib/node_modules/sandbox/cap.md)). For a generator, a cap is a module it may `require`,
granted with `cli cap +<name>` ([cap](../lib/node_modules/cap/README.md)). Under the rule, only the
first stays.

## Every kind of code

| code | what it is | gets now | under the rule |
| --- | --- | --- | --- |
| a bot's `index.js` | what `cli bot <name> --run` runs, in a process of its own | the builtins and `sandbox`; a `cli cap` grant changes nothing | the same |
| a bot's sandbox at `--run` | the sandbox `index.js` sends commands to | the caps the code pack asks for in `package.json`, once granted with `cli bot <name> --cap`. A run without them is refused | the same |
| a bot's build | `build.js`, which `cli bot <name> --build` runs, with its commands inside a sandbox | the caps the code pack asks for in `gen.json`, once granted with `cli bot <name> --cap` | the same |
| a gen pack | a builder a box pack names instead of the default `sh` one, like one based on nix | not there | the caps in its own `package.json`, plus the caps in `gen.json` of the box pack it builds |
| a cap pack | a module that drives a sandbox, the "driver" ([box packs](../lib/node_modules/sandbox/README.md#box-packs)). Now only `sandbox` | built in | the caps its sandbox needs, in its `package.json` |
| a lib pack | a p2p javascript module, a pack with its dependencies in its `package.json` | nothing: pack code can't require another pack | like a generator in a pack: the builtins, plus what its dependencies are granted |
| a generator in a pack | what `cli pkg +<name> <pack>/generate` and `cli bot +<name> <pack>/generate` run | the builtins, plus each module its `package.json` lists that `cli cap` granted | a lib pack that exports a function taking a pack. Its caps are its dependencies' caps |
| a generator from a local file | the same, run from a file on this machine | the builtins, plus every module `cli cap` granted | the same as a generator in a pack |
| an app | like a bot, but one app can run on several devices at once | not there | worked out after bot caps |

Decided, and not in the code: a dependency that loads a native addon, with `require.addon`, or
uses `bare-subprocess`, is a cap too. datashell finds it by reading every dependency before the
code runs, and the user is asked before the app runs. That ask comes with a stronger warning than a sandbox cap, because that code
runs outside any sandbox and can reach the whole machine.

## The command

```text
cli bot <name> --cap         # what the bot asks for, and what is granted
cli bot <name> --cap +       # grant everything it asks for
cli bot <name> --cap -       # take back every grant
cli bot <name> --cap <cap>   # whether one cap is asked for and granted
cli bot <name> --cap +<cap>  # grant one cap
cli bot <name> --cap -<cap>  # take one back
```

Only what the code pack asks for can be granted. A grant is for exactly that cap, so a later
revision that asks for more needs a new grant. Grants are kept for each bot, in `~/.ds/caps.json`,
and `cli bot -<name>` removes them. Details: [bot](../lib/node_modules/bot/README.md#commands).

## How code asks for caps

A bot's code pack lists the caps of its sandbox in its `package.json`, under `caps`, one key per
kind ([caps](../lib/node_modules/sandbox/cap.md)), and the caps of its build sandbox in `gen.json`, in the same shape. That page lists every cap with its `msb` option,
its `crun` field, and what a sandbox gets without it, which is nothing.

Decided, and not in the code:

- a pack can also list caps it will never ask for. If its code asks for one of them while it
  runs, datashell says no without asking the user.
- a module lists either `dependencies` or `caps`, never both, so only a leaf module, the one
  that drives a sandbox, asks for sandbox caps.
- before a bot runs, the caps of every pack it depends on are collected and asked for once.
- memory, cpus and other limits are not caps. They go in `package.json` under `resources`.
