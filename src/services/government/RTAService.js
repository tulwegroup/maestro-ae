const axios = require('axios');
const logger = require('../../utils/logger');

class RTAService {
  constructor() {
    this.baseURL = process.env.RTA_API_URL;
    this.apiKey = process.env.RTA_API_KEY;
    
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': this.apiKey
      }
    });
  }
  
  async getFines(emiratesId) {
    try {
      const response = await this.client.get(`/fines`, {
        params: { emiratesId }
      });
      return response.data;
    } catch (error) {
      logger.error('RTA getFines error:', error.response?.data || error.message);
      throw new Error('Failed to fetch traffic fines');
    }
  }
  
  async payFine(fineId, paymentReference) {
    try {
      const response = await this.client.post(`/fines/${fineId}/pay`, {
        paymentReference
      });
      return response.data;
    } catch (error) {
      logger.error('RTA payFine error:', error.response?.data || error.message);
      throw new Error('Failed to pay traffic fine');
    }
  }
  
  async getLicenseStatus(licenseNumber) {
    try {
      const response = await this.client.get(`/licenses/${licenseNumber}`);
      return response.data;
    } catch (error) {
      logger.error('RTA getLicenseStatus error:', error.response?.data || error.message);
      throw new Error('Failed to fetch license status');
    }
  }
  
  async renewLicense(licenseNumber, paymentReference) {
    try {
      const response = await this.client.post(`/licenses/${licenseNumber}/renew`, {
        paymentReference
      });
      return response.data;
    } catch (error) {
      logger.error('RTA renewLicense error:', error.response?.data || error.message);
      throw new Error('Failed to renew license');
    }
  }
  
  async getVehicleRegistration(plateNumber) {
    try {
      const response = await this.client.get(`/vehicles/registration/${plateNumber}`);
      return response.data;
    } catch (error) {
      logger.error('RTA getVehicleRegistration error:', error.response?.data || error.message);
      throw new Error('Failed to fetch vehicle registration');
    }
  }
  
  async renewVehicleRegistration(plateNumber, paymentReference) {
    try {
      const response = await this.client.post(`/vehicles/registration/${plateNumber}/renew`, {
        paymentReference
      });
      return response.data;
    } catch (error) {
      logger.error('RTA renewVehicleRegistration error:', error.response?.data || error.message);
      throw new Error('Failed to renew vehicle registration');
    }
  }
  
  async getSalikBalance(plateNumber) {
    try {
      const response = await this.client.get(`/salik/balance/${plateNumber}`);
      return response.data;
    } catch (error) {
      logger.error('RTA getSalikBalance error:', error.response?.data || error.message);
      throw new Error('Failed to fetch Salik balance');
    }
  }
  
  async topUpSalik(plateNumber, amount, paymentReference) {
    try {
      const response = await this.client.post(`/salik/topup/${plateNumber}`, {
        amount,
        paymentReference
      });
      return response.data;
    } catch (error) {
      logger.error('RTA topUpSalik error:', error.response?.data || error.message);
      throw new Error('Failed to top up Salik balance');
    }
  }
  
  async getParkingPermit(emiratesId, areaCode) {
    try {
      const response = await this.client.get(`/parking/permits`, {
        params: { emiratesId, areaCode }
      });
      return response.data;
    } catch (error) {
      logger.error('RTA getParkingPermit error:', error.response?.data || error.message);
      throw new Error('Failed to fetch parking permit');
    }
  }
  
  async purchaseParkingPermit(emiratesId, areaCode, duration, paymentReference) {
    try {
      const response = await this.client.post(`/parking/permits/purchase`, {
        emiratesId,
        areaCode,
        duration,
        paymentReference
      });
      return response.data;
    } catch (error) {
      logger.error('RTA purchaseParkingPermit error:', error.response?.data || error.message);
      throw new Error('Failed to purchase parking permit');
    }
  }
}

module.exports = new RTAService();