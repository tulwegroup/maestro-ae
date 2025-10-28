const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Transaction = sequelize.define('Transaction', {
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
  journeyId: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'journeys',
      key: 'id'
    }
  },
  type: {
    type: DataTypes.ENUM('payment', 'refund', 'conversion', 'withdrawal', 'deposit'),
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed', 'cancelled', 'refunded'),
    defaultValue: 'pending'
  },
  amount: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: false,
    validate: {
      min: 0
    }
  },
  currency: {
    type: DataTypes.STRING(3),
    allowNull: false,
    defaultValue: 'AED'
  },
  fromCurrency: {
    type: DataTypes.STRING(10),
    allowNull: true
  },
  toCurrency: {
    type: DataTypes.STRING(10),
    allowNull: true
  },
  exchangeRate: {
    type: DataTypes.DECIMAL(20, 8),
    allowNull: true
  },
  fees: {
    type: DataTypes.DECIMAL(20, 8),
    defaultValue: 0,
    validate: {
      min: 0
    }
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  provider: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  providerTransactionId: {
    type: DataTypes.STRING,
    allowNull: true
  },
  paymentMethod: {
    type: DataTypes.ENUM('card', 'aani', 'crypto', 'bank_transfer'),
    allowNull: true
  },
  metadata: {
    type: DataTypes.JSON,
    defaultValue: {}
  },
  processedAt: {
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
  refundedAt: {
    type: DataTypes.DATE,
    allowNull: true
  },
  refundReason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  webhookData: {
    type: DataTypes.JSON,
    defaultValue: {}
  }
}, {
  tableName: 'transactions',
  timestamps: true,
  indexes: [
    {
      fields: ['userId']
    },
    {
      fields: ['journeyId']
    },
    {
      fields: ['type']
    },
    {
      fields: ['status']
    },
    {
      fields: ['provider']
    },
    {
      fields: ['providerTransactionId']
    },
    {
      fields: ['createdAt']
    },
    {
      fields: ['processedAt']
    }
  ]
});

// Instance methods
Transaction.prototype.markAsProcessing = function() {
  this.status = 'processing';
  this.processedAt = new Date();
  return this.save();
};

Transaction.prototype.markAsCompleted = function() {
  this.status = 'completed';
  this.completedAt = new Date();
  return this.save();
};

Transaction.prototype.markAsFailed = function(reason) {
  this.status = 'failed';
  this.failedAt = new Date();
  this.failureReason = reason;
  return this.save();
};

Transaction.prototype.markAsRefunded = function(reason) {
  this.status = 'refunded';
  this.refundedAt = new Date();
  this.refundReason = reason;
  return this.save();
};

// Class methods
Transaction.findByUser = function(userId, options = {}) {
  return this.findAll({
    where: { userId },
    order: [['createdAt', 'DESC']],
    ...options
  });
};

Transaction.findByJourney = function(journeyId) {
  return this.findAll({
    where: { journeyId },
    order: [['createdAt', 'ASC']]
  });
};

Transaction.findPendingTransactions = function() {
  return this.findAll({
    where: { status: 'pending' },
    order: [['createdAt', 'ASC']]
  });
};

Transaction.findByProviderTransactionId = function(provider, providerTransactionId) {
  return this.findOne({
    where: { 
      provider,
      providerTransactionId 
    }
  });
};

// Scopes
Transaction.addScope('completed', {
  where: { status: 'completed' }
});

Transaction.addScope('failed', {
  where: { status: 'failed' }
});

Transaction.addScope('recent', (days = 30) => ({
  where: {
    createdAt: {
      [sequelize.Sequelize.Op.gte]: new Date(Date.now() - days * 24 * 60 * 60 * 1000)
    }
  }
}));

module.exports = Transaction;