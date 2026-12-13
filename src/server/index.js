// The same API as json-server's command line, which can't be extended with a WebSocket.
//   node src/server/index.js [database]
const http = require('http')
const path = require('path')
const jsonServer = require('json-server')
const createLive = require('./live')
const { middleware, render } = require('./middleware/conversations')
const routes = require('./routes.json')
const saveLater = require('./saveLater')

/** `source` is a file, or an object whose changes stay in memory. */
function createServer(source, { logger = true } = {}) {
  const app = jsonServer.create()
  const server = http.createServer(app)
  const router = jsonServer.router(source)

  app.db = router.db
  app.live = createLive(server, router.db)
  router.render = render
  if (typeof source === 'string') server.saveNow = saveLater(router.db, source)

  app.use(jsonServer.defaults({ logger }))
  app.use(jsonServer.bodyParser)
  app.use(jsonServer.rewriter(routes))
  app.use(middleware)
  app.use(router)
  return server
}

if (require.main === module) {
  const file = path.resolve(process.argv[2] ?? path.join(__dirname, 'db.json'))
  const port = Number(process.env.PORT ?? 3005)

  const server = createServer(file)
  server.listen(port, () => {
    console.log(`Mock API: http://localhost:${port}, with ${path.relative('.', file)}`)
  })

  // Ctrl+C, or the terminal is closed
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      server.saveNow()
      process.exit()
    })
  }
}

module.exports = createServer
