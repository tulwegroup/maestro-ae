const WioService = require('./WioService');
const logger = require('../../utils/logger');

class PaymentOrchestrator {
  constructor() {
    this.wioService = WioService;
    this.paymentMethods = ['card', 'aani', 'crypto'];
  }
  
  async createPaymentIntent(paymentData) {
    try {
      const { amount, description, customerId, journeyId, preferredMethod } = paymentData;
      
      // Validate payment data
      if (!amount || amount <= 0) {
        throw new Error('Invalid payment amount');
      }
      
      if (!description) {
        throw new Error('Payment description is required');
      }
      
      if (!customerId) {
        throw new Error('Customer ID is required');
      }
      
      // Create payment with Wio
      const payment = await this.wioService.createPayment({
        amount,
        description,
        customerId,
        metadata: {
          journeyId,
          preferredMethod,
          createdAt: new Date().toISOString()
        }
      });
      
      logger.info(`Payment intent created for customer ${customerId}`, {
        paymentId: payment.id,
        amount,
        journeyId
      });
      
      return {
        paymentId: payment.id,
        status: payment.status,
        amount: payment.amount,
        currency: payment.currency,
        availableMethods: this.getAvailableMethods(amount),
        expiresAt: payment.expiresAt
      };
    } catch (error) {
      logger.error('PaymentOrchestrator createPaymentIntent error:', error);
      throw error;
    }
  }
  
  async processPayment(paymentId, paymentMethod, paymentDetails) {
    try {
      if (!this.paymentMethods.includes(paymentMethod)) {
        throw new Error(`Unsupported payment method: ${paymentMethod}`);
      }
      
      let result;
      
      switch (paymentMethod) {
        case 'card':
          result = await this.wioService.processCardPayment(paymentId, paymentDetails);
          break;
          
        case 'aani':
          result = await this.wioService.processAANIPayment(paymentId, paymentDetails.phoneNumber);
          break;
          
        case 'crypto':
          // For crypto payments, we would typically generate a deposit address
          // and monitor for the payment. This is a placeholder implementation.
          result = await this.processCryptoPayment(paymentId, paymentDetails);
          break;
          
        default:
          throw new Error(`Payment method ${paymentMethod} not implemented`);
      }
      
      logger.info(`Payment processed via ${paymentMethod}`, {
        paymentId,
        status: result.status
      });
      
      return result;
    } catch (error) {
      logger.error('PaymentOrchestrator processPayment error:', error);
      throw error;
    }
  }
  
  async processCryptoPayment(paymentId, paymentDetails) {
    try {
      // This is a placeholder for crypto payment processing
      // In a real implementation, you would:
      // 1. Generate a unique deposit address
      // 2. Monitor blockchain for incoming payment
      // 3. Confirm payment and update status
      
      logger.info('Crypto payment initiated', {
        paymentId,
        currency: paymentDetails.currency,
        amount: paymentDetails.amount
      });
      
      return {
        paymentId,
        status: 'pending_crypto',
        depositAddress: `crypto-address-${paymentId}`,
        expectedAmount: paymentDetails.amount,
        currency: paymentDetails.currency,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000).toISOString() // 30 minutes
      };
    } catch (error) {
      logger.error('Crypto payment processing error:', error);
      throw new Error('Failed to process crypto payment');
    }
  }
  
  async getPaymentStatus(paymentId) {
    try {
      const status = await this.wioService.getPaymentStatus(paymentId);
      
      return {
        paymentId: status.id,
        status: status.status,
        amount: status.amount,
        currency: status.currency,
        createdAt: status.createdAt,
        completedAt: status.completedAt,
        failureReason: status.failureReason,
        metadata: status.metadata
      };
    } catch (error) {
      logger.error('PaymentOrchestrator getPaymentStatus error:', error);
      throw error;
    }
  }
  
  async refundPayment(paymentId, amount, reason) {
    try {
      const refund = await this.wioService.refundPayment(paymentId, amount, reason);
      
      logger.info('Payment refunded', {
        paymentId,
        refundId: refund.id,
        amount,
        reason
      });
      
      return refund;
    } catch (error) {
      logger.error('PaymentOrchestrator refundPayment error:', error);
      throw error;
    }
  }
  
  async createPayout(payoutData) {
    try {
      const { amount, recipientType, recipientDetails, description } = payoutData;
      
      if (!amount || amount <= 0) {
        throw new Error('Invalid payout amount');
      }
      
      if (!recipientType || !recipientDetails) {
        throw new Error('Recipient type and details are required');
      }
      
      const payout = await this.wioService.createPayout({
        amount,
        recipientType,
        recipientDetails,
        description: description || 'Maestro payout'
      });
      
      logger.info('Payout created', {
        payoutId: payout.id,
        amount,
        recipientType
      });
      
      return payout;
    } catch (error) {
      logger.error('PaymentOrchestrator createPayout error:', error);
      throw error;
    }
  }
  
  getAvailableMethods(amount) {
    const methods = [];
    
    // Card payments available for all amounts
    methods.push({
      id: 'card',
      name: 'Credit/Debit Card',
      available: true,
      fees: this.calculateFees('card', amount),
      processingTime: 'Instant'
    });
    
    // AANI available for amounts up to 10,000 AED
    if (amount <= 10000) {
      methods.push({
        id: 'aani',
        name: 'AANI Transfer',
        available: true,
        fees: this.calculateFees('aani', amount),
        processingTime: 'Instant'
      });
    }
    
    // Crypto available for amounts above 100 AED
    if (amount >= 100) {
      methods.push({
        id: 'crypto',
        name: 'Cryptocurrency',
        available: true,
        fees: this.calculateFees('crypto', amount),
        processingTime: '10-30 minutes'
      });
    }
    
    return methods;
  }
  
  calculateFees(method, amount) {
    switch (method) {
      case 'card':
        return {
          fixed: 1.0, // 1 AED fixed fee
          percentage: 2.5 // 2.5% of amount
        };
        
      case 'aani':
        return {
          fixed: 0.5, // 0.5 AED fixed fee
          percentage: 1.0 // 1% of amount
        };
        
      case 'crypto':
        return {
          fixed: 2.0, // 2 AED fixed fee
          percentage: 0.5 // 0.5% of amount
        };
        
      default:
        return { fixed: 0, percentage: 0 };
    }
  }
}

module.exports = new PaymentOrchestrator();