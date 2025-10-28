const crypto = require('crypto-js');
const logger = require('./logger');

const encrypt = (text) => {
  try {
    if (!process.env.ENCRYPTION_KEY) {
      throw new Error('Encryption key not configured');
    }
    
    const encrypted = crypto.AES.encrypt(text, process.env.ENCRYPTION_KEY).toString();
    return encrypted;
  } catch (error) {
    logger.error('Encryption error:', error);
    throw new Error('Failed to encrypt data');
  }
};

const decrypt = (encryptedText) => {
  try {
    if (!process.env.ENCRYPTION_KEY) {
      throw new Error('Encryption key not configured');
    }
    
    const decrypted = crypto.AES.decrypt(encryptedText, process.env.ENCRYPTION_KEY);
    const originalText = decrypted.toString(crypto.enc.Utf8);
    
    if (!originalText) {
      throw new Error('Failed to decrypt data - invalid format');
    }
    
    return originalText;
  } catch (error) {
    logger.error('Decryption error:', error);
    throw new Error('Failed to decrypt data');
  }
};

const hash = (text) => {
  try {
    return crypto.SHA256(text).toString();
  } catch (error) {
    logger.error('Hashing error:', error);
    throw new Error('Failed to hash data');
  }
};

module.exports = {
  encrypt,
  decrypt,
  hash
};