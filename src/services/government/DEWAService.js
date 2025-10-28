const axios = require('axios');
const logger = require('../../utils/logger');

class DEWAService {
  constructor() {
    this.baseURL = process.env.DEWA_API_URL;
    this.apiKey = process.env.DEWA_API_KEY;
    
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`
      }
    });
  }
  
  async getBills(accountNumber) {
    try {
      const response = await this.client.get(`/accounts/${accountNumber}/bills`);
      return response.data;
    } catch (error) {
      logger.error('DEWA getBills error:', error.response?.data || error.message);
      throw new Error('Failed to fetch DEWA bills');
    }
  }
  
  async payBill(accountNumber, billId, paymentReference) {
    try {
      const response = await this.client.post(`/accounts/${accountNumber}/bills/${billId}/pay`, {
        paymentReference
      });
      return response.data;
    } catch (error) {
      logger.error('DEWA payBill error:', error.response?.data || error.message);
      throw new Error('Failed to pay DEWA bill');
    }
  }
  
  async getAccountDetails(accountNumber) {
    try {
      const response = await this.client.get(`/accounts/${accountNumber}`);
      return response.data;
    } catch (error) {
      logger.error('DEWA getAccountDetails error:', error.response?.data || error.message);
      throw new Error('Failed to fetch DEWA account details');
    }
  }
  
  async getConsumptionHistory(accountNumber, startDate, endDate) {
    try {
      const response = await this.client.get(`/accounts/${accountNumber}/consumption`, {
        params: { startDate, endDate }
      });
      return response.data;
    } catch (error) {
      logger.error('DEWA getConsumptionHistory error:', error.response?.data || error.message);
      throw new Error('Failed to fetch consumption history');
    }
  }
  
  async requestServiceConnection(connectionData) {
    try {
      const { 
        fullName, 
        emiratesId, 
        email, 
        phone, 
        address, 
        propertyType,
        connectionType 
      } = connectionData;
      
      const response = await this.client.post('/connections/request', {
        fullName,
        emiratesId,
        email,
        phone,
        address,
        propertyType,
        connectionType
      });
      
      return response.data;
    } catch (error) {
      logger.error('DEWA requestServiceConnection error:', error.response?.data || error.message);
      throw new Error('Failed to request service connection');
    }
  }
  
  async scheduleMoveOut(accountNumber, moveOutDate, forwardingAddress) {
    try {
      const response = await this.client.post(`/accounts/${accountNumber}/move-out`, {
        moveOutDate,
        forwardingAddress
      });
      return response.data;
    } catch (error) {
      logger.error('DEWA scheduleMoveOut error:', error.response?.data || error.message);
      throw new Error('Failed to schedule move out');
    }
  }
  
  async reportOutage(accountNumber, outageType, description) {
    try {
      const response = await this.client.post(`/accounts/${accountNumber}/outages/report`, {
        outageType,
        description,
        reportedAt: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      logger.error('DEWA reportOutage error:', error.response?.data || error.message);
      throw new Error('Failed to report outage');
    }
  }
  
  async getOutageStatus(areaCode) {
    try {
      const response = await this.client.get(`/outages/${areaCode}`);
      return response.data;
    } catch (error) {
      logger.error('DEWA getOutageStatus error:', error.response?.data || error.message);
      throw new Error('Failed to fetch outage status');
    }
  }
  
  async updateAccountDetails(accountNumber, updates) {
    try {
      const response = await this.client.put(`/accounts/${accountNumber}`, updates);
      return response.data;
    } catch (error) {
      logger.error('DEWA updateAccountDetails error:', error.response?.data || error.message);
      throw new Error('Failed to update account details');
    }
  }
}

module.exports = new DEWAService();