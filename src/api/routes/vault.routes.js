const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const RainService = require('../../services/crypto/RainService');
const CryptoConverter = require('../../services/crypto/CryptoConverter');
const logger = require('../../utils/logger');

// Get vault balance
router.get('/balance', auth, rateLimit, async (req, res, next) => {
  try {
    const balance = await RainService.getBalance(req.user.userId);
    res.json({ success: true, data: balance });
  } catch (error) {
    next(error);
  }
});

// Get portfolio summary
router.get('/portfolio', auth, async (req, res, next) => {
  try {
    const summary = await CryptoConverter.getPortfolioSummary(req.user.userId);
    res.json({ success: true, data: summary });
  } catch (error) {
    next(error);
  }
});

// Get deposit address
router.post('/deposit-address', auth, rateLimit, async (req, res, next) => {
  try {
    const { currency } = req.body;
    
    if (!currency) {
      return res.status(400).json({ error: 'Currency is required' });
    }
    
    if (!CryptoConverter.validateCurrency(currency)) {
      return res.status(400).json({ error: 'Unsupported currency' });
    }
    
    const address = await RainService.createDepositAddress(req.user.userId, currency);
    res.json({ success: true, data: address });
  } catch (error) {
    next(error);
  }
});

// Convert crypto to AED (vault to wallet)
router.post('/convert', auth, rateLimit, async (req, res, next) => {
  try {
    const { fromCurrency, amount } = req.body;
    
    if (!fromCurrency || !amount) {
      return res.status(400).json({ error: 'Currency and amount are required' });
    }
    
    if (!CryptoConverter.validateCurrency(fromCurrency)) {
      return res.status(400).json({ error: 'Unsupported currency' });
    }
    
    if (parseFloat(amount) <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than 0' });
    }
    
    const conversion = await CryptoConverter.convertToAED(
      req.user.userId,
      fromCurrency,
      amount
    );
    
    logger.info(`Crypto conversion completed for user ${req.user.userId}`, {
      fromCurrency,
      amount,
      conversionId: conversion.id
    });
    
    res.json({ success: true, data: conversion });
  } catch (error) {
    next(error);
  }
});

// Withdraw crypto
router.post('/withdraw', auth, rateLimit, async (req, res, next) => {
  try {
    const { currency, address, amount, network } = req.body;
    
    if (!currency || !address || !amount || !network) {
      return res.status(400).json({ 
        error: 'Currency, address, amount, and network are required' 
      });
    }
    
    if (!CryptoConverter.validateCurrency(currency)) {
      return res.status(400).json({ error: 'Unsupported currency' });
    }
    
    if (parseFloat(amount) <= 0) {
      return res.status(400).json({ error: 'Amount must be greater than 0' });
    }
    
    const withdrawal = await RainService.withdrawCrypto(
      req.user.userId,
      currency,
      address,
      amount,
      network
    );
    
    logger.info(`Crypto withdrawal initiated for user ${req.user.userId}`, {
      currency,
      amount,
      address: address.substring(0, 10) + '...', // Partial address for logging
      withdrawalId: withdrawal.id
    });
    
    res.json({ success: true, data: withdrawal });
  } catch (error) {
    next(error);
  }
});

// Get conversion rate
router.get('/rate/:from/:to', auth, async (req, res, next) => {
  try {
    const { from, to } = req.params;
    
    if (!CryptoConverter.validateCurrency(from) || !CryptoConverter.validateCurrency(to)) {
      return res.status(400).json({ error: 'Unsupported currency pair' });
    }
    
    const rate = await RainService.getConversionRate(from, to);
    res.json({ success: true, data: rate });
  } catch (error) {
    next(error);
  }
});

// Get supported currencies
router.get('/currencies', auth, async (req, res, next) => {
  try {
    const currencies = CryptoConverter.getSupportedCurrencies();
    res.json({ success: true, data: currencies });
  } catch (error) {
    next(error);
  }
});

// Get transaction history
router.get('/transactions', auth, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, type, status } = req.query;
    const offset = (page - 1) * limit;
    
    const whereClause = {
      userId: req.user.userId,
      type: ['conversion', 'withdrawal', 'deposit']
    };
    
    if (type) whereClause.type = type;
    if (status) whereClause.status = status;
    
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