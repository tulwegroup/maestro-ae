const axios = require('axios');
const crypto = require('crypto');
const logger = require('../../utils/logger');

class WioService {
  constructor() {
    this.baseURL = process.env.WIO_API_URL;
    this.apiKey = process.env.WIO_API_KEY;
    this.apiSecret = process.env.WIO_API_SECRET;
    this.merchantId = process.env.WIO_MERCHANT_ID;
    
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      }
    });
  }
  
  async createPayment(paymentData) {
    try {
      const response = await this.client.post('/payments', {
        merchantId: this.merchantId,
        amount: paymentData.amount,
        currency: paymentData.currency || 'AED',
        description: paymentData.description,
        customerId: paymentData.customerId,
        metadata: paymentData.metadata
      });
      return response.data;
    } catch (error) {
      logger.error('Wio payment error:', error.response?.data || error.message);
      throw new Error('Failed to create payment');
    }
  }
  
  async processCardPayment(paymentId, cardDetails) {
    try {
      const response = await this.client.post(`/payments/${paymentId}/card`, {
        cardNumber: cardDetails.cardNumber,
        expiryMonth: cardDetails.expiryMonth,
        expiryYear: cardDetails.expiryYear,
        cvv: cardDetails.cvv,
        cardholderName: cardDetails.cardholderName
      });
      return response.data;
    } catch (error) {
      logger.error('Wio card payment error:', error.response?.data || error.message);
      throw new Error('Failed to process card payment');
    }
  }
  
  async processAANIPayment(paymentId, phoneNumber) {
    try {
      const response = await this.client.post(`/payments/${paymentId}/aani`, {
        phoneNumber,
        merchantId: this.merchantId
      });
      return response.data;
    } catch (error) {
      logger.error('Wio AANI payment error:', error.response?.data || error.message);
      throw new Error('Failed to process AANI payment');
    }
  }
  
  async createPayout(payoutData) {
    try {
      const response = await this.client.post('/payouts', {
        merchantId: this.merchantId,
        amount: payoutData.amount,
        currency: payoutData.currency || 'AED',
        recipientType: payoutData.recipientType, // 'bank' or 'aani'
        recipientDetails: payoutData.recipientDetails,
        description: payoutData.description
      });
      return response.data;
    } catch (error) {
      logger.error('Wio payout error:', error.response?.data || error.message);
      throw new Error('Failed to create payout');
    }
  }
  
  async getPaymentStatus(paymentId) {
    try {
      const response = await this.client.get(`/payments/${paymentId}`);
      return response.data;
    } catch (error) {
      logger.error('Wio payment status error:', error.response?.data || error.message);
      throw new Error('Failed to fetch payment status');
    }
  }
  
  async refundPayment(paymentId, amount, reason) {
    try {
      const response = await this.client.post(`/payments/${paymentId}/refund`, {
        amount,
        reason
      });
      return response.data;
    } catch (error) {
      logger.error('Wio refund error:', error.response?.data || error.message);
      throw new Error('Failed to process refund');
    }
  }
  
  generateWebhookSignature(payload) {
    return crypto
      .createHmac('sha256', this.apiSecret)
      .update(JSON.stringify(payload))
      .digest('hex');
  }
  
  verifyWebhookSignature(payload, signature) {
    const expectedSignature = this.generateWebhookSignature(payload);
    return signature === expectedSignature;
  }
}

module.exports = new WioService();