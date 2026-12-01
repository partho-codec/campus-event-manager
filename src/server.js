const app = require('./app');
const DatabaseSingleton = require('./patterns/dbSingleton');
const { seedDatabaseIfEmpty } = require('./services/seedService');

const PORT = Number(process.env.PORT) || 3000;

function startServer(port = PORT) {
  // Initialize Singleton SQLite database connection and seed demo records on first run
  DatabaseSingleton.getInstance();
  seedDatabaseIfEmpty();

  return app.listen(port, () => {
    console.log(`Campus Event Manager running at http://localhost:${port}`);
    console.log(`Swagger API Docs available at http://localhost:${port}/api-docs`);
  });
}

if (require.main === module) {
  startServer();
}

module.exports = { startServer };
