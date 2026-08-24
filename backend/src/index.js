const app = require('./app');
const env = require('./config/env');
const logger = require('./utils/logger');
const { startScheduler } = require('./jobs/scheduler');

const server = app.listen(env.PORT, () => {
  logger.info(`Healthcare Appointment Manager API listening on port ${env.PORT} [${env.NODE_ENV}]`);
  startScheduler();
});

function shutdown(signal) {
  logger.info(`Received ${signal}, shutting down gracefully...`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 10_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('unhandledRejection', (reason) => logger.error('Unhandled rejection:', reason));
