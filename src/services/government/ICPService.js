const axios = require('axios');
const logger = require('../../utils/logger');

class ICPService {
  constructor() {
    this.baseURL = process.env.ICP_API_URL || 'https://icp.gov.ae/api';
    this.apiKey = process.env.ICP_API_KEY;
    
    this.client = axios.create({
      baseURL: this.baseURL,
      timeout: 30000,
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': this.apiKey
      }
    });
  }
  
  async getEmiratesIdStatus(emiratesId) {
    try {
      const response = await this.client.get(`/emirates-id/${emiratesId}/status`);
      return response.data;
    } catch (error) {
      logger.error('ICP getEmiratesIdStatus error:', error.response?.data || error.message);
      throw new Error('Failed to fetch Emirates ID status');
    }
  }
  
  async renewEmiratesId(renewalData) {
    try {
      const {
        emiratesId,
        fullName,
        nationality,
        dateOfBirth,
        expiryDate,
        phoneNumber,
        email,
        preferredCenter,
        appointmentTime
      } = renewalData;
      
      const response = await this.client.post('/emirates-id/renew', {
        emiratesId,
        fullName,
        nationality,
        dateOfBirth,
        expiryDate,
        phoneNumber,
        email,
        preferredCenter,
        appointmentTime,
        requestedAt: new Date().toISOString()
      });
      
      return response.data;
    } catch (error) {
      logger.error('ICP renewEmiratesId error:', error.response?.data || error.message);
      throw new Error('Failed to renew Emirates ID');
    }
  }
  
  async bookAppointment(appointmentData) {
    try {
      const {
        serviceType,
        emiratesId,
        fullName,
        phoneNumber,
        email,
        preferredCenter,
        preferredDate,
        preferredTime
      } = appointmentData;
      
      const response = await this.client.post('/appointments/book', {
        serviceType,
        emiratesId,
        fullName,
        phoneNumber,
        email,
        preferredCenter,
        preferredDate,
        preferredTime,
        requestedAt: new Date().toISOString()
      });
      
      return response.data;
    } catch (error) {
      logger.error('ICP bookAppointment error:', error.response?.data || error.message);
      throw new Error('Failed to book appointment');
    }
  }
  
  async getAppointmentStatus(appointmentId) {
    try {
      const response = await this.client.get(`/appointments/${appointmentId}`);
      return response.data;
    } catch (error) {
      logger.error('ICP getAppointmentStatus error:', error.response?.data || error.message);
      throw new Error('Failed to fetch appointment status');
    }
  }
  
  async rescheduleAppointment(appointmentId, newDate, newTime) {
    try {
      const response = await this.client.put(`/appointments/${appointmentId}/reschedule`, {
        newDate,
        newTime,
        requestedAt: new Date().toISOString()
      });
      return response.data;
    } catch (error) {
      logger.error('ICP rescheduleAppointment error:', error.response?.data || error.message);
      throw new Error('Failed to reschedule appointment');
    }
  }
  
  async cancelAppointment(appointmentId, reason) {
    try {
      const response = await this.client.delete(`/appointments/${appointmentId}`, {
        data: { reason, cancelledAt: new Date().toISOString() }
      });
      return response.data;
    } catch (error) {
      logger.error('ICP cancelAppointment error:', error.response?.data || error.message);
      throw new Error('Failed to cancel appointment');
    }
  }
  
  async getAvailableCenters(serviceType) {
    try {
      const response = await this.client.get('/centers', {
        params: { serviceType }
      });
      return response.data;
    } catch (error) {
      logger.error('ICP getAvailableCenters error:', error.response?.data || error.message);
      throw new Error('Failed to fetch available centers');
    }
  }
  
  async getAvailableSlots(centerId, serviceType, date) {
    try {
      const response = await this.client.get(`/centers/${centerId}/slots`, {
        params: { serviceType, date }
      });
      return response.data;
    } catch (error) {
      logger.error('ICP getAvailableSlots error:', error.response?.data || error.message);
      throw new Error('Failed to fetch available slots');
    }
  }
  
  async getDocumentStatus(applicationId) {
    try {
      const response = await this.client.get(`/documents/${applicationId}/status`);
      return response.data;
    } catch (error) {
      logger.error('ICP getDocumentStatus error:', error.response?.data || error.message);
      throw new Error('Failed to fetch document status');
    }
  }
  
  async updateContactDetails(emiratesId, contactData) {
    try {
      const { phoneNumber, email, address } = contactData;
      
      const response = await this.client.put(`/emirates-id/${emiratesId}/contact`, {
        phoneNumber,
        email,
        address,
        updatedAt: new Date().toISOString()
      });
      
      return response.data;
    } catch (error) {
      logger.error('ICP updateContactDetails error:', error.response?.data || error.message);
      throw new Error('Failed to update contact details');
    }
  }
}

module.exports = new ICPService();