import { createServer } from 'vite'
import { indexedDB, IDBKeyRange } from 'fake-indexeddb'

globalThis.indexedDB = indexedDB
globalThis.IDBKeyRange = IDBKeyRange

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
try {
  const module = await server.ssrLoadModule('/scripts/arena-test.ts')
  await module.runArenaTests()
  console.log('arena-test: passed')
  const { __closeTestDatabaseConnections } = await server.ssrLoadModule('/src/db.ts')
  __closeTestDatabaseConnections()
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(module.arenaTestDatabaseName)
    request.onsuccess = () => resolve(undefined)
    request.onerror = () => reject(request.error)
  })
} finally {
  await server.close()
}
