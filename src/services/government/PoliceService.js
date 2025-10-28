const axios = require('axios');
const logger = require('../../utils/logger');

class PoliceService {
  constructor() {
    this.baseURL = process.env.POLICE_API_URL;
    this.apiKey = process.env.POLICE_API_KEY;
    
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': this.apiKey
      }
    });
  }
  
  async getTrafficFines(emiratesId, licenseNumber) {
    try {
      const response = await this.client.get(`/traffic/fines`, {
        params: { emiratesId, licenseNumber }
      });
      return response.data;
    } catch (error) {
      logger.error('Police getTrafficFines error:', error.response?.data || error.message);
      throw new Error('Failed to fetch traffic fines');
    }
  }
  
  async payTrafficFine(fineId, paymentReference) {
    try {
      const response = await this.client.post(`/traffic/fines/${fineId}/pay`, {
        paymentReference
      });
      return response.data;
    } catch (error) {
      logger.error('Police payTrafficFine error:', error.response?.data || error.message);
      throw new Error('Failed to pay traffic fine');
    }
  }
  
  async reportCrime(crimeReport) {
    try {
      const {
        reporterName,
        reporterEmiratesId,
        reporterPhone,
        reporterEmail,
        crimeType,
        description,
        location,
        incidentDate,
        incidentTime,
        priority
      } = crimeReport;
      
      const response = await this.client.post('/crimes/report', {
        reporterName,
        reporterEmiratesId,
        reporterPhone,
        reporterEmail,
        crimeType,
        description,
        location,
        incidentDate,
        incidentTime,
        priority: priority || 'medium',
        reportedAt: new Date().toISOString()
      });
      
      return response.data;
    } catch (error) {
      logger.error('Police reportCrime error:', error.response?.data || error.message);
      throw new Error('Failed to report crime');
    }
  }
  
  async getReportStatus(reportId) {
    try {
      const response = await this.client.get(`/crimes/reports/${reportId}`);
      return response.data;
    } catch (error) {
      logger.error('Police getReportStatus error:', error.response?.data || error.message);
      throw new Error('Failed to fetch report status');
    }
  }
  
  async requestPoliceCertificate(certificateData) {
    try {
      const {
        fullName,
        emiratesId,
        email,
        phone,
        purpose,
        deliveryMethod
      } = certificateData;
      
      const response = await this.client.post('/certificates/request', {
        fullName,
        emiratesId,
        email,
        phone,
        purpose,
        deliveryMethod,
        requestedAt: new Date().toISOString()
      });
      
      return response.data;
    } catch (error) {
      logger.error('Police requestPoliceCertificate error:', error.response?.data || error.message);
      throw new Error('Failed to request police certificate');
    }
  }
  
  async getCertificateStatus(requestId) {
    try {
      const response = await this.client.get(`/certificates/requests/${requestId}`);
      return response.data;
    } catch (error) {
      logger.error('Police getCertificateStatus error:', error.response?.data || error.message);
      throw new Error('Failed to fetch certificate status');
    }
  }
  
  async reportLostItem(lostItemReport) {
    try {
      const {
        reporterName,
        reporterEmiratesId,
        reporterPhone,
        itemType,
        description,
        lastLocation,
        lostDate,
        lostTime,
        identifyingMarks
      } = lostItemReport;
      
      const response = await this.client.post('/lost-items/report', {
        reporterName,
        reporterEmiratesId,
        reporterPhone,
        itemType,
        description,
        lastLocation,
        lostDate,
        lostTime,
        identifyingMarks,
        reportedAt: new Date().toISOString()
      });
      
      return response.data;
    } catch (error) {
      logger.error('Police reportLostItem error:', error.response?.data || error.message);
      throw new Error('Failed to report lost item');
    }
  }
  
  async searchLostItems(itemType, location, dateRange) {
    try {
      const response = await this.client.get('/lost-items/search', {
        params: { itemType, location, ...dateRange }
      });
      return response.data;
    } catch (error) {
      logger.error('Police searchLostItems error:', error.response?.data || error.message);
      throw new Error('Failed to search lost items');
    }
  }
  
  async getEmergencyContacts(areaCode) {
    try {
      const response = await this.client.get(`/emergency/contacts/${areaCode}`);
      return response.data;
    } catch (error) {
      logger.error('Police getEmergencyContacts error:', error.response?.data || error.message);
      throw new Error('Failed to fetch emergency contacts');
    }
  }
}

module.exports = new PoliceService();