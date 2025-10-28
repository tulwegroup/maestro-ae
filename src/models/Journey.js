const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Journey = sequelize.define('Journey', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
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
      'traffic_fine_payment',
      'utility_bill_payment',
      'visa_renewal',
      'license_renewal',
      'vehicle_registration',
      'government_service',
      'custom'
    ),
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('draft', 'pending_payment', 'processing', 'in_progress', 'completed', 'failed', 'cancelled'),
    defaultValue: 'draft'
  },
  priority: {
    type: DataTypes.ENUM('low', 'medium', 'high', 'urgent'),
    defaultValue: 'medium'
  },
  totalAmount: {
    type: DataTypes.DECIMAL(20, 2),
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  currency: {
    type: DataTypes.STRING(3),
    defaultValue: 'AED'
  },
  estimatedDuration: {
    type: DataTypes.INTEGER, // in minutes
    allowNull: true
  },
  actualDuration: {
    type: DataTypes.INTEGER, // in minutes
    allowNull: true
  },
  progress: {
    type: DataTypes.DECIMAL(5, 2),
    defaultValue: 0,
    validate: {
      min: 0,
      max: 100
    }
  },
  configuration: {
    type: DataTypes.JSON,
    defaultValue: {}
  },
  requirements: {
    type: DataTypes.JSON,
    defaultValue: {}
  },
  documents: {
    type: DataTypes.JSON,
    defaultValue: []
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {}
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
  failureReason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  nextStep: {
    type: DataTypes.STRING,
    allowNull: true
  },
  estimatedCompletion: {
    type: DataTypes.DATE,
    allowNull: true
  },
  retryCount: {
    type: DataTypes.INTEGER,
    defaultValue: 0
  },
  maxRetries: {
    type: DataTypes.INTEGER,
    defaultValue: 3
  },
  lastRetryAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  aiProcessed: {
    type: DataTypes.BOOLEAN,
    defaultValue: false
  },
  aiProcessingData: {
    type: DataTypes.JSON,
    defaultValue: {}
  }
}, {
  tableName: 'journeys',
  timestamps: true,
  indexes: [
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
      fields: ['createdAt']
    },
    {
      fields: ['startedAt']
    },
    {
      fields: ['completedAt']
    },
    {
      fields: ['aiProcessed']
    }
  ]
});

// Instance methods
Journey.prototype.start = function() {
  this.status = 'processing';
  this.startedAt = new Date();
  this.progress = 0;
  return this.save();
};

Journey.prototype.markAsInProgress = function() {
  this.status = 'in_progress';
  return this.save();
};

Journey.prototype.updateProgress = function(progress, nextStep = null) {
  this.progress = Math.min(100, Math.max(0, progress));
  if (nextStep) {
    this.nextStep = nextStep;
  }
  if (this.progress >= 100) {
    this.complete();
  }
  return this.save();
};

Journey.prototype.complete = function() {
  this.status = 'completed';
  this.completedAt = new Date();
  this.progress = 100;
  this.nextStep = null;
  if (this.startedAt) {
    this.actualDuration = Math.round((this.completedAt - this.startedAt) / (1000 * 60));
  }
  return this.save();
};

Journey.prototype.fail = function(reason) {
  this.status = 'failed';
  this.failedAt = new Date();
  this.failureReason = reason;
  if (this.startedAt) {
    this.actualDuration = Math.round((this.failedAt - this.startedAt) / (1000 * 60));
  }
  return this.save();
};

Journey.prototype.cancel = function() {
  this.status = 'cancelled';
  return this.save();
};

Journey.prototype.canRetry = function() {
  return this.retryCount < this.maxRetries && (this.status === 'failed' || this.status === 'cancelled');
};

Journey.prototype.retry = function() {
  if (!this.canRetry()) {
    throw new Error('Journey cannot be retried');
  }
  this.retryCount += 1;
  this.lastRetryAt = new Date();
  this.status = 'processing';
  this.failureReason = null;
  this.failedAt = null;
  return this.save();
};

// Class methods
Journey.findByUser = function(userId, options = {}) {
  return this.findAll({
    where: { userId },
    order: [['createdAt', 'DESC']],
    ...options
  });
};

Journey.findActiveJourneys = function() {
  return this.findAll({
    where: {
      status: ['pending_payment', 'processing', 'in_progress']
    },
    order: [['priority', 'DESC'], ['createdAt', 'ASC']]
  });
};

Journey.findFailedJourneys = function() {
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

Journey.findPendingPayment = function() {
  return this.findAll({
    where: { status: 'pending_payment' },
    order: [['createdAt', 'ASC']]
  });
};

// Scopes
Journey.addScope('completed', {
  where: { status: 'completed' }
});

Journey.addScope('failed', {
  where: { status: 'failed' }
});

Journey.addScope('recent', (days = 30) => ({
  where: {
    createdAt: {
      [sequelize.Sequelize.Op.gte]: new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    }
  }
}));

module.exports = Journey;