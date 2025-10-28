require('dotenv').config();
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const morgan = require('morgan');
const { sequelize } = require('./config/database');
const logger = require('./utils/logger');
const errorHandler = require('./api/middleware/errorHandler');
const loggerMiddleware = require('./api/middleware/logger');

// Import models
const User = require('./models/User');
const Journey = require('./models/Journey');
const Task = require('./models/Task');
const Transaction = require('./models/Transaction');

// Set up model associations
User.hasMany(Journey, { foreignKey: 'userId', as: 'journeys' });
User.hasMany(Transaction, { foreignKey: 'userId', as: 'transactions' });
User.hasMany(Task, { foreignKey: 'userId', as: 'tasks' });

Journey.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Journey.hasMany(Task, { foreignKey: 'journeyId', as: 'tasks' });
Journey.hasMany(Transaction, { foreignKey: 'journeyId', as: 'transactions' });

Task.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Task.belongsTo(Journey, { foreignKey: 'journeyId', as: 'journey' });

Transaction.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Transaction.belongsTo(Journey, { foreignKey: 'journeyId', as: 'journey' });

// Import routes
const vaultRoutes = require('./api/routes/vault.routes');
const paymentsRoutes = require('./api/routes/payments.routes');
const journeysRoutes = require('./api/routes/journeys.routes');
const governmentRoutes = require('./api/routes/government.routes');
const webhooksRoutes = require('./api/routes/webhooks.routes');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(helmet());
app.use(cors({
  origin: process.env.NODE_ENV === 'production' 
    ? ['https://maestro.ae', 'https://app.maestro.ae']
    : '*',
  credentials: true
}));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(morgan('combined', { stream: { write: message => logger.info(message.trim()) } }));
app.use(loggerMiddleware);

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ 
    status: 'healthy', 
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    version: process.env.npm_package_version || '1.0.0',
    environment: process.env.NODE_ENV || 'development'
  });
});

// API routes
app.use('/api/vault', vaultRoutes);
app.use('/api/payments', paymentsRoutes);
app.use('/api/journeys', journeysRoutes);
app.use('/api/government', governmentRoutes);
app.use('/api/webhooks', webhooksRoutes);

// API documentation endpoint
app.get('/api', (req, res) => {
  res.json({
    name: 'Maestro API',
    version: '1.0.0',
    description: 'AI-powered life automation platform for UAE residents',
    endpoints: {
      vault: '/api/vault',
      payments: '/api/payments',
      journeys: '/api/journeys',
      government: '/api/government',
      webhooks: '/api/webhooks'
    },
    documentation: 'https://docs.maestro.ae',
    status: 'operational'
  });
});

// 404 handler
app.use((req, res) => {
  res.status(404).json({ 
    error: 'Route not found',
    path: req.path,
    method: req.method,
    availableEndpoints: [
      '/health',
      '/api',
      '/api/vault',
      '/api/payments',
      '/api/journeys',
      '/api/government',
      '/api/webhooks'
    ]
  });
});

// Global error handler
app.use(errorHandler);

// Graceful shutdown handling
process.on('SIGTERM', async () => {
  logger.info('SIGTERM received, shutting down gracefully');
  
  server.close(async () => {
    logger.info('HTTP server closed');
    
    try {
      await sequelize.close();
      logger.info('Database connection closed');
      process.exit(0);
    } catch (error) {
      logger.error('Error during shutdown:', error);
      process.exit(1);
    }
  });
});

process.on('SIGINT', async () => {
  logger.info('SIGINT received, shutting down gracefully');
  
  server.close(async () => {
    logger.info('HTTP server closed');
    
    try {
      await sequelize.close();
      logger.info('Database connection closed');
      process.exit(0);
    } catch (error) {
      logger.error('Error during shutdown:', error);
      process.exit(1);
    }
  });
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

// Database connection and server start
async function startServer() {
  try {
    // Test database connection
    await sequelize.authenticate();
    logger.info('Database connection established successfully');
    
    // Sync database models (in development, alter tables; in production, don't change)
    await sequelize.sync({ 
      alter: process.env.NODE_ENV === 'development',
      force: false 
    });
    logger.info('Database models synchronized');
    
    // Start HTTP server
    const server = app.listen(PORT, () => {
      logger.info(`Maestro API server running on port ${PORT} in ${process.env.NODE_ENV || 'development'} mode`);
      logger.info(`Health check available at http://localhost:${PORT}/health`);
      logger.info(`API documentation at http://localhost:${PORT}/api`);
    });

    // Store server reference for graceful shutdown
    global.server = server;
    
    return server;
  } catch (error) {
    logger.error('Unable to start server:', error);
    process.exit(1);
  }
}

// Start the server
if (require.main === module) {
  startServer();
}

module.exports = app;