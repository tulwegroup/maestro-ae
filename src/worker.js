require('dotenv').config();
const logger = require('./utils/logger');
const { sequelize } = require('./config/database');
const ScannerWorker = require('./workers/scanner.worker');
const NotificationsWorker = require('./workers/notifications.worker');

// Worker process configuration
const WORKER_TYPE = process.env.WORKER_TYPE || 'all';

class WorkerManager {
  constructor() {
    this.scannerWorker = ScannerWorker;
    this.notificationsWorker = NotificationsWorker;
    this.isRunning = false;
  }

  async start() {
    if (this.isRunning) {
      logger.warn('Worker manager is already running');
      return;
    }

    try {
      // Test database connection
      await sequelize.authenticate();
      logger.info('Worker database connection established successfully');

      this.isRunning = true;

      // Start workers based on configuration
      switch (WORKER_TYPE) {
        case 'scanner':
          await this.scannerWorker.start();
          logger.info('Scanner worker started');
          break;

        case 'notifications':
          await this.notificationsWorker.start();
          logger.info('Notifications worker started');
          break;

        case 'all':
        default:
          await this.scannerWorker.start();
          await this.notificationsWorker.start();
          logger.info('All workers started');
          break;
      }

      logger.info(`Worker manager started with type: ${WORKER_TYPE}`);

    } catch (error) {
      logger.error('Failed to start worker manager:', error);
      process.exit(1);
    }
  }

  async stop() {
    if (!this.isRunning) {
      logger.warn('Worker manager is not running');
      return;
    }

    try {
      await this.scannerWorker.stop();
      await this.notificationsWorker.stop();
      
      await sequelize.close();
      
      this.isRunning = false;
      logger.info('Worker manager stopped gracefully');
    } catch (error) {
      logger.error('Error stopping worker manager:', error);
      process.exit(1);
    }
  }
}

// Graceful shutdown handling
const workerManager = new WorkerManager();

process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down worker gracefully');
  await workerManager.stop();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down worker gracefully');
  await workerManager.stop();
  process.exit(0);
});

// Unhandled promise rejection handler
process.on('unhandledRejection', (reason, promise) => {
  logger.error('Unhandled Rejection at:', promise, 'reason:', reason);
});

// Uncaught exception handler
process.on('uncaughtException', (error) => {
  logger.error('Uncaught Exception:', error);
  process.exit(1);
});

// Start the worker manager
if (require.main === module) {
  workerManager.start().catch(error => {
    logger.error('Failed to start worker manager:', error);
    process.exit(1);
  });
}

module.exports = WorkerManager;