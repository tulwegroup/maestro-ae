const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const logger = require('../../utils/logger');
const Transaction = require('../../models/Transaction');
const Journey = require('../../models/Journey');
const Task = require('../../models/Task');
const EmailService = require('../../services/notifications/EmailService');
const SMSService = require('../../services/notifications/SMSService');

// Rain webhook handler
router.post('/rain', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const signature = req.headers['x-rain-signature'];
    const payload = req.body.toString();
    
    // Verify webhook signature
    const expectedSignature = crypto
      .createHmac('sha256', process.env.RAIN_WEBHOOK_SECRET)
      .update(payload)
      .digest('hex');
    
    if (signature !== expectedSignature) {
      logger.warn('Invalid Rain webhook signature');
      return res.status(401).json({ error: 'Invalid signature' });
    }
    
    const event = JSON.parse(payload);
    logger.info('Rain webhook received:', event.type);
    
    // Handle different event types
    switch (event.type) {
      case 'deposit.confirmed':
        await handleRainDepositConfirmed(event.data);
        break;
        
      case 'withdrawal.completed':
        await handleRainWithdrawalCompleted(event.data);
        break;
        
      case 'conversion.completed':
        await handleRainConversionCompleted(event.data);
        break;
        
      case 'deposit.failed':
        await handleRainDepositFailed(event.data);
        break;
        
      case 'withdrawal.failed':
        await handleRainWithdrawalFailed(event.data);
        break;
        
      case 'conversion.failed':
        await handleRainConversionFailed(event.data);
        break;
        
      default:
        logger.warn('Unhandled Rain event type:', event.type);
    }
    
    res.json({ received: true });
  } catch (error) {
    logger.error('Rain webhook error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// Wio webhook handler
router.post('/wio', express.raw({ type: 'application/json' }), async (req, res) => {
  try {
    const signature = req.headers['x-wio-signature'];
    const payload = req.body.toString();
    
    // Verify webhook signature
    const expectedSignature = crypto
      .createHmac('sha256', process.env.WIO_WEBHOOK_SECRET)
      .update(payload)
      .digest('hex');
    
    if (signature !== expectedSignature) {
      logger.warn('Invalid Wio webhook signature');
      return res.status(401).json({ error: 'Invalid signature' });
    }
    
    const event = JSON.parse(payload);
    logger.info('Wio webhook received:', event.type);
    
    // Handle different event types
    switch (event.type) {
      case 'payment.succeeded':
        await handleWioPaymentSucceeded(event.data);
        break;
        
      case 'payment.failed':
        await handleWioPaymentFailed(event.data);
        break;
        
      case 'payment.refunded':
        await handleWioPaymentRefunded(event.data);
        break;
        
      case 'payout.completed':
        await handleWioPayoutCompleted(event.data);
        break;
        
      case 'payout.failed':
        await handleWioPayoutFailed(event.data);
        break;
        
      default:
        logger.warn('Unhandled Wio event type:', event.type);
    }
    
    res.json({ received: true });
  } catch (error) {
    logger.error('Wio webhook error:', error);
    res.status(500).json({ error: 'Webhook processing failed' });
  }
});

// Rain webhook handlers
async function handleRainDepositConfirmed(data) {
  try {
    logger.info('Rain deposit confirmed:', data);
    
    // Find and update transaction
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.depositId,
        provider: 'Rain',
        type: 'deposit'
      }
    });
    
    if (transaction) {
      await transaction.markAsCompleted();
      
      // Update user's vault balance (handled by separate process)
      
      // Send notification
      const user = await User.findByPk(transaction.userId);
      if (user) {
        await EmailService.sendPaymentConfirmation(user.email, {
          userName: user.getFullName(),
          amount: transaction.amount,
          currency: transaction.currency,
          description: 'Crypto deposit confirmed',
          paymentId: transaction.id,
          paymentDate: transaction.completedAt
        });
      }
    }
  } catch (error) {
    logger.error('Error handling Rain deposit confirmed:', error);
  }
}

async function handleRainWithdrawalCompleted(data) {
  try {
    logger.info('Rain withdrawal completed:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.withdrawalId,
        provider: 'Rain',
        type: 'withdrawal'
      }
    });
    
    if (transaction) {
      await transaction.markAsCompleted();
      
      const user = await User.findByPk(transaction.userId);
      if (user) {
        await EmailService.sendPaymentConfirmation(user.email, {
          userName: user.getFullName(),
          amount: transaction.amount,
          currency: transaction.currency,
          description: 'Crypto withdrawal completed',
          paymentId: transaction.id,
          paymentDate: transaction.completedAt
        });
      }
    }
  } catch (error) {
    logger.error('Error handling Rain withdrawal completed:', error);
  }
}

async function handleRainConversionCompleted(data) {
  try {
    logger.info('Rain conversion completed:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.conversionId,
        provider: 'Rain',
        type: 'conversion'
      }
    });
    
    if (transaction) {
      await transaction.markAsCompleted();
      
      // Credit user's wallet with converted amount
      // This would typically be handled by a separate wallet service
      
      const user = await User.findByPk(transaction.userId);
      if (user) {
        await EmailService.sendPaymentConfirmation(user.email, {
          userName: user.getFullName(),
          amount: transaction.amount,
          currency: transaction.toCurrency,
          description: `Crypto conversion: ${transaction.fromCurrency} to ${transaction.toCurrency}`,
          paymentId: transaction.id,
          paymentDate: transaction.completedAt
        });
      }
      
      // If this conversion was for a journey, update journey status
      if (transaction.journeyId) {
        const journey = await Journey.findByPk(transaction.journeyId);
        if (journey && journey.status === 'pending_payment') {
          await journey.markAsInProgress();
          // Queue journey for processing
        }
      }
    }
  } catch (error) {
    logger.error('Error handling Rain conversion completed:', error);
  }
}

async function handleRainDepositFailed(data) {
  try {
    logger.error('Rain deposit failed:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.depositId,
        provider: 'Rain',
        type: 'deposit'
      }
    });
    
    if (transaction) {
      await transaction.markAsFailed(data.reason);
    }
  } catch (error) {
    logger.error('Error handling Rain deposit failed:', error);
  }
}

async function handleRainWithdrawalFailed(data) {
  try {
    logger.error('Rain withdrawal failed:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.withdrawalId,
        provider: 'Rain',
        type: 'withdrawal'
      }
    });
    
    if (transaction) {
      await transaction.markAsFailed(data.reason);
    }
  } catch (error) {
    logger.error('Error handling Rain withdrawal failed:', error);
  }
}

async function handleRainConversionFailed(data) {
  try {
    logger.error('Rain conversion failed:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.conversionId,
        provider: 'Rain',
        type: 'conversion'
      }
    });
    
    if (transaction) {
      await transaction.markAsFailed(data.reason);
      
      // If this conversion was for a journey, fail the journey
      if (transaction.journeyId) {
        const journey = await Journey.findByPk(transaction.journeyId);
        if (journey && journey.status === 'pending_payment') {
          await journey.fail('Payment conversion failed');
        }
      }
    }
  } catch (error) {
    logger.error('Error handling Rain conversion failed:', error);
  }
}

// Wio webhook handlers
async function handleWioPaymentSucceeded(data) {
  try {
    logger.info('Wio payment succeeded:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.paymentId,
        provider: 'Wio',
        type: 'payment'
      }
    });
    
    if (transaction) {
      await transaction.markAsCompleted();
      
      const user = await User.findByPk(transaction.userId);
      if (user) {
        await EmailService.sendPaymentConfirmation(user.email, {
          userName: user.getFullName(),
          amount: transaction.amount,
          currency: transaction.currency,
          description: transaction.description,
          paymentId: transaction.id,
          paymentDate: transaction.completedAt
        });
      }
      
      // If this payment was for a journey, start journey processing
      if (transaction.journeyId) {
        const journey = await Journey.findByPk(transaction.journeyId);
        if (journey && journey.status === 'pending_payment') {
          await journey.markAsInProgress();
          // Queue journey for processing
          logger.info(`Journey ${journey.id} ready for processing after payment`);
        }
      }
    }
  } catch (error) {
    logger.error('Error handling Wio payment succeeded:', error);
  }
}

async function handleWioPaymentFailed(data) {
  try {
    logger.error('Wio payment failed:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.paymentId,
        provider: 'Wio',
        type: 'payment'
      }
    });
    
    if (transaction) {
      await transaction.markAsFailed(data.reason);
      
      // If this payment was for a journey, fail the journey
      if (transaction.journeyId) {
        const journey = await Journey.findByPk(transaction.journeyId);
        if (journey && journey.status === 'pending_payment') {
          await journey.fail('Payment failed');
        }
      }
    }
  } catch (error) {
    logger.error('Error handling Wio payment failed:', error);
  }
}

async function handleWioPaymentRefunded(data) {
  try {
    logger.info('Wio payment refunded:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.paymentId,
        provider: 'Wio',
        type: 'payment'
      }
    });
    
    if (transaction) {
      await transaction.markAsRefunded(data.reason);
    }
  } catch (error) {
    logger.error('Error handling Wio payment refunded:', error);
  }
}

async function handleWioPayoutCompleted(data) {
  try {
    logger.info('Wio payout completed:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.payoutId,
        provider: 'Wio',
        type: 'refund'
      }
    });
    
    if (transaction) {
      await transaction.markAsCompleted();
    }
  } catch (error) {
    logger.error('Error handling Wio payout completed:', error);
  }
}

async function handleWioPayoutFailed(data) {
  try {
    logger.error('Wio payout failed:', data);
    
    const transaction = await Transaction.findOne({
      where: { 
        providerTransactionId: data.payoutId,
        provider: 'Wio',
        type: 'refund'
      }
    });
    
    if (transaction) {
      await transaction.markAsFailed(data.reason);
    }
  } catch (error) {
    logger.error('Error handling Wio payout failed:', error);
  }
}

module.exports = router;