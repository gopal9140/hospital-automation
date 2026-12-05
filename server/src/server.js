import app from './app.js';
import { env } from './config/env.js';
import { testDatabaseConnection } from './config/db.js';

async function startServer() {
  app.listen(env.port, '0.0.0.0', () => {
    console.log(`[API] Server listening on http://localhost:${env.port}`);
  });

  try {
    await testDatabaseConnection();
    console.log(`[DB] Connected to MySQL (${env.db.host}:${env.db.port}/${env.db.database})`);
  } catch (err) {
    console.warn(`[DB] Warning: Could not connect to MySQL yet (${err.message}).`);
  }
}

startServer();
