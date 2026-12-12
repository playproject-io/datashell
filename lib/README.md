# lib

the internal modules of datashell, each one is a folder in `node_modules/` with its own README

**the vault**
- [vault-base](node_modules/vault-base/README.md) the vault, one autobase with 2 views, the bee (automap) and the audit log (auditcore)
- [vault-records](node_modules/vault-records/README.md) every key the vault bee uses, in one place
- [automap](node_modules/automap/README.md) a key value store many devices write to, autobase + hyperbee
- [auditcore](node_modules/auditcore/README.md) an append only audit log many devices write to, on autobase
- [autodisk](node_modules/autodisk/README.md) a file system many devices write to, autobase + hyperdrive
- [sdb-disk](node_modules/sdb-disk/README.md) a folder of the one autodisk of an app as a disk of its own, with the calls of a hyperdrive

**the identity**
- [identity](node_modules/identity/README.md) one identity on many devices, it puts networking and the vault together
- [identity-networking](node_modules/identity-networking/README.md) the p2p connections of the identity
- [identity-operations](node_modules/identity-operations/README.md) reading and writing the vault for the identity, with the audit log
- [pairing-manager](node_modules/pairing-manager/README.md) blind pairing, how a new device gets into the vault
- [datastructure-manager](node_modules/datastructure-manager/README.md) the hypercore structures an app asks for, the identity needs it to open them
- [crypto-helpers](node_modules/crypto-helpers/README.md) small crypto functions the others share

**tools**
- [performance-monitor](node_modules/performance-monitor/README.md) how busy a page is, its memory and storage, sampled every few seconds
