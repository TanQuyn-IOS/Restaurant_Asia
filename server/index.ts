import dotenv from 'dotenv';
import { initDatabaseEngine, logJson } from './db/mysqlPool';
import { createAcRmsApp } from './app';

dotenv.config();

const PORT = Number(process.env.PORT || 4000);
const { server } = createAcRmsApp();

initDatabaseEngine().then((dbInfo) => {
  if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
    logJson('WARN', 'JWT_SECRET is not set in production; using ephemeral per-process secret');
  }
  server.listen(PORT, () => {
    logJson('INFO', `AC-RMS Full-Stack Server (Express + Socket.io + MySQL 3NF) running on port ${PORT}`, {
      port: PORT,
      databaseMode: dbInfo.mode,
      tables: dbInfo.tables,
    });
  });
});
