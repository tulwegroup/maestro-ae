const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const PaymentOrchestrator = require('../../services/payments/PaymentOrchestrator');
const logger = require('../../utils/logger');

// Create payment intent
router.post('/create', auth, rateLimit, async (req, res, next) => {
  try {
    const { amount, description, journeyId, preferredMethod } = req.body;
    
    if (!amount || !description) {
      return res.status(400).json({ error: 'Amount and description are required' });
    }
    
    if (parseFloat(amount) <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than 0' });
    }
    
    const payment = await PaymentOrchestrator.createPaymentIntent({
      amount: parseFloat(amount),
      description,
      customerId: req.user.userId,
      journeyId,
      preferredMethod
    });
    
    logger.info(`Payment intent created for user ${req.user.userId}`, {
      paymentId: payment.paymentId,
      amount,
      journeyId
    });
    
    res.json({ success: true, data: payment });
  } catch (error) {
    next(error);
  }
});

// Process payment
router.post('/process', auth, rateLimit, async (req, res, next) => {
  try {
    const { paymentId, paymentMethod, paymentDetails } = req.body;
    
    if (!paymentId || !paymentMethod || !paymentDetails) {
      return res.status(400).json({ 
        error: 'Payment ID, payment method, and payment details are required' 
      });
    }
    
    const result = await PaymentOrchestrator.processPayment(
      paymentId,
      paymentMethod,
      paymentDetails
    );
    
    logger.info(`Payment processed for user ${req.user.userId}`, {
      paymentId,
      paymentMethod,
      status: result.status
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// Process card payment
router.post('/card', auth, rateLimit, async (req, res, next) => {
  try {
    const { paymentId, cardDetails } = req.body;
    
    if (!paymentId || !cardDetails) {
      return res.status(400).json({ error: 'Payment ID and card details are required' });
    }
    
    // Validate card details
    const { cardNumber, expiryMonth, expiryYear, cvv, cardholderName } = cardDetails;
    
    if (!cardNumber || !expiryMonth || !expiryYear || !cvv || !cardholderName) {
      return res.status(400).json({ error: 'All card fields are required' });
    }
    
    const result = await PaymentOrchestrator.processPayment(paymentId, 'card', cardDetails);
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// Process AANI payment
router.post('/aani', auth, rateLimit, async (req, res, next) => {
  try {
    const { paymentId, phoneNumber } = req.body;
    
    if (!paymentId || !phoneNumber) {
      return res.status(400).json({ error: 'Payment ID and phone number are required' });
    }
    
    // Validate UAE phone number
    const phoneRegex = /^(971[5][0-9]{8}|05[0-9]{8})$/;
    if (!phoneRegex.test(phoneNumber.replace(/\D/g, ''))) {
      return res.status(400).json({ error: 'Invalid UAE phone number' });
    }
    
    const result = await PaymentOrchestrator.processPayment(paymentId, 'aani', { phoneNumber });
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// Get payment status
router.get('/:paymentId/status', auth, async (req, res, next) => {
  try {
    const { paymentId } = req.params;
    const status = await PaymentOrchestrator.getPaymentStatus(paymentId);
    res.json({ success: true, data: status });
  } catch (error) {
    next(error);
  }
});

// Create payout (withdrawal to bank)
router.post('/payout', auth, rateLimit, async (req, res, next) => {
  try {
    const { amount, recipientType, recipientDetails, description } = req.body;
    
    if (!amount || !recipientType || !recipientDetails) {
      return res.status(400).json({ 
        error: 'Amount, recipient type, and recipient details are required' 
      });
    }
    
    if (parseFloat(amount) <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than 0' });
    }
    
    const payout = await PaymentOrchestrator.createPayout({
      amount: parseFloat(amount),
      recipientType,
      recipientDetails,
      description
    });
    
    logger.info(`Payout created for user ${req.user.userId}`, {
      payoutId: payout.id,
      amount,
      recipientType
    });
    
    res.json({ success: true, data: payout });
  } catch (error) {
    next(error);
  }
});

// Refund payment
router.post('/:paymentId/refund', auth, rateLimit, async (req, res, next) => {
  try {
    const { paymentId } = req.params;
    const { amount, reason } = req.body;
    
    if (!amount || !reason) {
      return res.status(400).json({ error: 'Refund amount and reason are required' });
    }
    
    const refund = await PaymentOrchestrator.refundPayment(paymentId, parseFloat(amount), reason);
    
    logger.info(`Payment refunded for user ${req.user.userId}`, {
      paymentId,
      refundId: refund.id,
      amount,
      reason
    });
    
    res.json({ success: true, data: refund });
  } catch (error) {
    next(error);
  }
});

// Get payment methods for amount
router.get('/methods/:amount', auth, async (req, res, next) => {
  try {
    const { amount } = req.params;
    const methods = PaymentOrchestrator.getAvailableMethods(parseFloat(amount));
    res.json({ success: true, data: methods });
  } catch (error) {
    next(error);
  }
});

// Get user payment history
router.get('/history', auth, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, method } = req.query;
    const offset = (page - 1) * limit;
    
    const whereClause = { userId: req.user.userId };
    
    if (status) whereClause.status = status;
    if (method) whereClause.paymentMethod = method;
    
    const transactions = await Transaction.findAndCountAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset)
    });
    
    res.json({
      success: true,
      data: {
        transactions: transactions.rows,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: transactions.count,
          pages: Math.ceil(transactions.count / limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;