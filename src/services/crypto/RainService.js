const axios = require('axios');
const crypto = require('crypto');
const logger = require('../../utils/logger');

class RainService {
  constructor() {
    this.baseURL = process.env.RAIN_API_URL;
    this.apiKey = process.env.RAIN_API_KEY;
    this.apiSecret = process.env.RAIN_API_SECRET;
    
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': this.apiKey
      }
    });
    
    // Add request interceptor for signing
    this.client.interceptors.request.use((config) => {
      const timestamp = Date.now();
      const signature = this.generateSignature(config.method, config.url, timestamp, config.data);
      
      config.headers['X-Timestamp'] = timestamp;
      config.headers['X-Signature'] = signature;
      
      return config;
    });
  }
  
  generateSignature(method, path, timestamp, body = '') {
    const message = `${method.toUpperCase()}${path}${timestamp}${JSON.stringify(body)}`;
    return crypto
      .createHmac('sha256', this.apiSecret)
      .update(message)
      .digest('hex');
  }
  
  async getBalance(userId) {
    try {
      const response = await this.client.get(`/users/${userId}/balances`);
      return response.data;
    } catch (error) {
      logger.error('Rain getBalance error:', error.response?.data || error.message);
      throw new Error('Failed to fetch crypto balances');
    }
  }
  
  async createDepositAddress(userId, currency) {
    try {
      const response = await this.client.post(`/users/${userId}/deposit-addresses`, {
        currency: currency.toUpperCase()
      });
      return response.data;
    } catch (error) {
      logger.error('Rain createDepositAddress error:', error.response?.data || error.message);
      throw new Error('Failed to create deposit address');
    }
  }
  
  async convertCryptoToFiat(userId, fromCurrency, toCurrency, amount) {
    try {
      const response = await this.client.post(`/conversions`, {
        userId,
        fromCurrency: fromCurrency.toUpperCase(),
        toCurrency: toCurrency.toUpperCase(),
        amount: parseFloat(amount)
      });
      return response.data;
    } catch (error) {
      logger.error('Rain conversion error:', error.response?.data || error.message);
      throw new Error('Failed to convert cryptocurrency');
    }
  }
  
  async withdrawCrypto(userId, currency, address, amount, network) {
    try {
      const response = await this.client.post(`/withdrawals`, {
        userId,
        currency: currency.toUpperCase(),
        address,
        amount: parseFloat(amount),
        network: network.toUpperCase()
      });
      return response.data;
    } catch (error) {
      logger.error('Rain withdrawal error:', error.response?.data || error.message);
      throw new Error('Failed to process withdrawal');
    }
  }
  
  async getConversionRate(fromCurrency, toCurrency) {
    try {
      const response = await this.client.get(`/rates/${fromCurrency.toUpperCase()}_${toCurrency.toUpperCase()}`);
      return response.data;
    } catch (error) {
      logger.error('Rain rate error:', error.response?.data || error.message);
      throw new Error('Failed to fetch conversion rate');
    }
  }
}

module.exports = new RainService();