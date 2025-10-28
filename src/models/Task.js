const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Task = sequelize.define('Task', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  journeyId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'journeys',
      key: 'id'
    }
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  name: {
    type: DataTypes.STRING,
    allowNull: false,
    validate: {
      len: [1, 200]
    }
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  type: {
    type: DataTypes.ENUM(
      'api_call',
      'data_processing',
      'payment_processing',
      'document_generation',
      'email_notification',
      'sms_notification',
      'webhook_call',
      'data_validation',
      'external_service',
      'ai_processing',
      'manual_review'
    ),
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('pending', 'running', 'completed', 'failed', 'cancelled', 'skipped'),
    defaultValue: 'pending'
  },
  priority: {
    type: DataTypes.ENUM('low', 'medium', 'high', 'critical'),
    defaultValue: 'medium'
  },
  order: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  dependencies: {
    type: DataTypes.JSON,
    defaultValue: [] // Array of task IDs that must complete before this task
  },
  configuration: {
    type: DataTypes.JSON,
    defaultValue: {}
  },
  inputData: {
    type: DataTypes.JSON,
    defaultValue: {}
  },
  outputData: {
    type: DataTypes.JSON,
    defaultValue: {}
  },
  result: {
    type: DataTypes.JSON,
    defaultValue: {}
  },
  error: {
    type: DataTypes.JSON,
    defaultValue: null
  },
  service: {
    type: DataTypes.STRING, // Service name (e.g., 'RTA', 'DEWA', 'Wio', 'Rain')
    allowNull: true
  },
  endpoint: {
    type: DataTypes.STRING, // API endpoint or service method
    allowNull: true
  },
  method: {
    type: DataTypes.ENUM('GET', 'POST', 'PUT', 'DELETE', 'PATCH'),
    allowNull: true
  },
  timeout: {
    type: DataTypes.INTEGER, // in seconds
    defaultValue: 30
  },
  retryCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  maxRetries: {
    type: DataTypes.INTEGER,
    defaultValue: 3
  },
  retryDelay: {
    type: DataTypes.INTEGER, // in seconds
    defaultValue: 60
  },
  estimatedDuration: {
    type: DataTypes.INTEGER, // in seconds
    allowNull: true
  },
  actualDuration: {
    type: DataTypes.INTEGER, // in seconds
    allowNull: true
  },
  startedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  completedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  failedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  lastRetryAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  logs: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {}
  }
}, {
  tableName: 'tasks',
  timestamps: true,
  indexes: [
    {
      fields: ['journeyId']
    },
    {
      fields: ['userId']
    },
    {
      fields: ['type']
    },
    {
      fields: ['status']
    },
    {
      fields: ['priority']
    },
    {
      fields: ['order']
    },
    {
      fields: ['service']
    },
    {
      fields: ['createdAt']
    },
    {
      fields: ['startedAt']
    },
    {
      fields: ['completedAt']
    }
  ]
});

// Instance methods
Task.prototype.start = function() {
  this.status = 'running';
  this.startedAt = new Date();
  this.addLog('info', 'Task started');
  return this.save();
};

Task.prototype.complete = function(result = null) {
  this.status = 'completed';
  this.completedAt = new Date();
  if (result) {
    this.result = result;
    this.outputData = result;
  }
  if (this.startedAt) {
    this.actualDuration = Math.round((this.completedAt - this.startedAt) / 1000);
  }
  this.addLog('info', 'Task completed', { result });
  return this.save();
};

Task.prototype.fail = function(error, retryable = true) {
  this.status = 'failed';
  this.failedAt = new Date();
  this.error = {
    message: error.message || error,
    stack: error.stack,
    timestamp: new Date().toISOString(),
    retryable
  };
  if (this.startedAt) {
    this.actualDuration = Math.round((this.failedAt - this.startedAt) / 1000);
  }
  this.addLog('error', 'Task failed', { error: error.message || error });
  return this.save();
};

Task.prototype.cancel = function(reason) {
  this.status = 'cancelled';
  this.addLog('info', 'Task cancelled', { reason });
  return this.save();
};

Task.prototype.skip = function(reason) {
  this.status = 'skipped';
  this.addLog('info', 'Task skipped', { reason });
  return this.save();
};

Task.prototype.canRetry = function() {
  return this.retryCount < this.maxRetries && 
         this.status === 'failed' && 
         this.error?.retryable !== false;
};

Task.prototype.retry = function() {
  if (!this.canRetry()) {
    throw new Error('Task cannot be retried');
  }
  this.retryCount += 1;
  this.lastRetryAt = new Date();
  this.status = 'pending';
  this.error = null;
  this.failedAt = null;
  this.addLog('info', `Task retry ${this.retryCount}/${this.maxRetries}`);
  return this.save();
};

Task.prototype.addLog = function(level, message, data = null) {
  const logEntry = {
    timestamp: new Date().toISOString(),
    level,
    message,
    data
  };
  this.logs.push(logEntry);
  return this;
};

Task.prototype.isReady = async function() {
  if (this.status !== 'pending') {
    return false;
  }
  
  // Check if all dependencies are completed
  if (this.dependencies && this.dependencies.length > 0) {
    const dependencyTasks = await Task.findAll({
      where: {
        id: this.dependencies,
        journeyId: this.journeyId
      }
    });
    
    const allDependenciesCompleted = dependencyTasks.every(
      task => task.status === 'completed' || task.status === 'skipped'
    );
    
    return allDependenciesCompleted;
  }
  
  return true;
};

// Class methods
Task.findByJourney = function(journeyId, options = {}) {
  return this.findAll({
    where: { journeyId },
    order: [['order', 'ASC'], ['createdAt', 'ASC']],
    ...options
  });
};

Task.findPendingTasks = function() {
  return this.findAll({
    where: { status: 'pending' },
    order: [['priority', 'DESC'], ['order', 'ASC'], ['createdAt', 'ASC']]
  });
};

Task.findRunningTasks = function() {
  return this.findAll({
    where: { status: 'running' },
    order: [['startedAt', 'ASC']]
  });
};

Task.findFailedTasks = function() {
  return this.findAll({
    where: {
      status: 'failed',
      retryCount: {
        [sequelize.Sequelize.Op.lt]: sequelize.col('maxRetries')
      }
    },
    order: [['failedAt', 'ASC']]
  });
};

Task.findTasksByService = function(service) {
  return this.findAll({
    where: { service },
    order: [['createdAt', 'DESC']]
  });
};

// Scopes
Task.addScope('completed', {
  where: { status: 'completed' }
});

Task.addScope('failed', {
  where: { status: 'failed' }
});

Task.addScope('running', {
  where: { status: 'running' }
});

Task.addScope('pending', {
  where: { status: 'pending' }
});

Task.addScope('recent', (hours = 24) => ({
  where: {
    createdAt: {
      [sequelize.Sequelize.Op.gte]: new Date(Date.now() - hours * 60 * 60 * 1000)
    }
  }
}));

module.exports = Task;