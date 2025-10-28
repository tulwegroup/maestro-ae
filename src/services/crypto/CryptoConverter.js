const RainService = require('./RainService');
const logger = require('../../utils/logger');

class CryptoConverter {
  constructor() {
    this.rainService = RainService;
    this.supportedCurrencies = ['BTC', 'ETH', 'USDT', 'USDC', 'BNB', 'ADA', 'DOT', 'SOL'];
    this.fiatCurrencies = ['AED', 'USD', 'EUR', 'GBP'];
  }
  
  async getBestRate(fromCurrency, toCurrency, amount) {
    try {
      // For now, we only use Rain. In future, we could compare multiple exchanges
      const rate = await this.rainService.getConversionRate(fromCurrency, toCurrency);
      
      return {
        exchange: 'Rain',
        rate: rate.rate,
        fee: rate.fee || 0,
        total: parseFloat(amount) * rate.rate,
        estimatedTime: rate.estimatedTime || '5-10 minutes'
      };
    } catch (error) {
      logger.error('CryptoConverter getBestRate error:', error);
      throw new Error('Failed to get conversion rate');
    }
  }
  
  async convertToAED(userId, fromCurrency, amount) {
    try {
      if (!this.supportedCurrencies.includes(fromCurrency.toUpperCase())) {
        throw new Error(`Unsupported currency: ${fromCurrency}`);
      }
      
      const conversion = await this.rainService.convertCryptoToFiat(
        userId,
        fromCurrency,
        'AED',
        amount
      );
      
      logger.info(`Converted ${amount} ${fromCurrency} to AED for user ${userId}`, {
        conversionId: conversion.id,
        rate: conversion.rate,
        amountReceived: conversion.amountReceived
      });
      
      return conversion;
    } catch (error) {
      logger.error('CryptoConverter convertToAED error:', error);
      throw new Error('Failed to convert cryptocurrency to AED');
    }
  }
  
  async getPortfolioSummary(userId) {
    try {
      const balances = await this.rainService.getBalance(userId);
      const summary = {
        totalValueAED: 0,
        currencies: []
      };
      
      for (const balance of balances.balances) {
        if (parseFloat(balance.balance) > 0) {
          let valueInAED = 0;
          
          if (balance.currency === 'AED') {
            valueInAED = parseFloat(balance.balance);
          } else {
            try {
              const rate = await this.rainService.getConversionRate(balance.currency, 'AED');
              valueInAED = parseFloat(balance.balance) * rate.rate;
            } catch (error) {
              logger.warn(`Failed to get rate for ${balance.currency}:`, error);
            }
          }
          
          summary.currencies.push({
            currency: balance.currency,
            balance: balance.balance,
            valueInAED
          });
          
          summary.totalValueAED += valueInAED;
        }
      }
      
      return summary;
    } catch (error) {
      logger.error('CryptoConverter getPortfolioSummary error:', error);
      throw new Error('Failed to get portfolio summary');
    }
  }
  
  validateCurrency(currency) {
    return this.supportedCurrencies.includes(currency.toUpperCase()) ||
           this.fiatCurrencies.includes(currency.toUpperCase());
  }
  
  getSupportedCurrencies() {
    return {
      crypto: this.supportedCurrencies,
      fiat: this.fiatCurrencies
    };
  }
}

module.exports = new CryptoConverter();