const axios = require('axios');
const logger = require('../../utils/logger');

class SMSService {
  constructor() {
    // This is a placeholder for SMS service configuration
    // In production, you would use a service like Twilio, AWS SNS, or local UAE SMS providers
    this.apiKey = process.env.SMS_API_KEY;
    this.baseURL = process.env.SMS_API_URL;
    this.senderId = process.env.SMS_SENDER_ID || 'Maestro';
    
    if (this.baseURL && this.apiKey) {
      this.client = axios.create({
        baseURL: this.baseURL,
        timeout: 30000,
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${this.apiKey}`
        }
      });
    }
  }
  
  async sendSMS(phoneNumber, message) {
    try {
      if (!this.client) {
        logger.warn('SMS service not configured, skipping SMS send');
        return { success: false, message: 'SMS service not configured' };
      }
      
      // Validate phone number (UAE format)
      if (!this.validateUAEPhoneNumber(phoneNumber)) {
        throw new Error('Invalid UAE phone number format');
      }
      
      const response = await this.client.post('/send', {
        to: phoneNumber,
        from: this.senderId,
        message: message,
        unicode: true
      });
      
      logger.info(`SMS sent to ${phoneNumber}`, {
        messageId: response.data.messageId,
        status: response.data.status
      });
      
      return {
        success: true,
        messageId: response.data.messageId,
        status: response.data.status
      };
    } catch (error) {
      logger.error('SMSService sendSMS error:', error);
      throw new Error('Failed to send SMS');
    }
  }
  
  async sendOTP(phoneNumber, otp) {
    try {
      const message = `Your Maestro verification code is: ${otp}. Valid for 5 minutes.`;
      return await this.sendSMS(phoneNumber, message);
    } catch (error) {
      logger.error('SMSService sendOTP error:', error);
      throw new Error('Failed to send OTP');
    }
  }
  
  async sendPaymentConfirmation(phoneNumber, paymentDetails) {
    try {
      const message = `Maestro: Payment of ${paymentDetails.amount} ${paymentDetails.currency} confirmed. Ref: ${paymentDetails.paymentId}. Thank you!`;
      return await this.sendSMS(phoneNumber, message);
    } catch (error) {
      logger.error('SMSService sendPaymentConfirmation error:', error);
      throw new Error('Failed to send payment confirmation');
    }
  }
  
  async sendJourneyUpdate(phoneNumber, journeyDetails) {
    try {
      const message = `Maestro: Journey "${journeyDetails.journeyName}" is ${journeyDetails.status}. Progress: ${journeyDetails.progress}%.`;
      return await this.sendSMS(phoneNumber, message);
    } catch (error) {
      logger.error('SMSService sendJourneyUpdate error:', error);
      throw new Error('Failed to send journey update');
    }
  }
  
  async sendTaskCompleted(phoneNumber, taskDetails) {
    try {
      const message = `Maestro: Task "${taskDetails.taskName}" completed successfully. Check your email for details.`;
      return await this.sendSMS(phoneNumber, message);
    } catch (error) {
      logger.error('SMSService sendTaskCompleted error:', error);
      throw new Error('Failed to send task completion notification');
    }
  }
  
  async sendGovernmentServiceAlert(phoneNumber, serviceDetails) {
    try {
      const message = `Maestro: Action required for ${serviceDetails.serviceName} with ${serviceDetails.provider}. ${serviceDetails.nextAction}`;
      return await this.sendSMS(phoneNumber, message);
    } catch (error) {
      logger.error('SMSService sendGovernmentServiceAlert error:', error);
      throw new Error('Failed to send government service alert');
    }
  }
  
  async sendSecurityAlert(phoneNumber, alertDetails) {
    try {
      const message = `Maestro Security Alert: ${alertDetails.alertType} detected. If this wasn't you, please secure your account immediately.`;
      return await this.sendSMS(phoneNumber, message);
    } catch (error) {
      logger.error('SMSService sendSecurityAlert error:', error);
      throw new Error('Failed to send security alert');
    }
  }
  
  async sendAppointmentReminder(phoneNumber, appointmentDetails) {
    try {
      const message = `Maestro: Reminder - Appointment for ${appointmentDetails.serviceType} at ${appointmentDetails.center} on ${appointmentDetails.date} at ${appointmentDetails.time}.`;
      return await this.sendSMS(phoneNumber, message);
    } catch (error) {
      logger.error('SMSService sendAppointmentReminder error:', error);
      throw new Error('Failed to send appointment reminder');
    }
  }
  
  async sendBillPaymentReminder(phoneNumber, billDetails) {
    try {
      const message = `Maestro: Reminder - ${billDetails.provider} bill of ${billDetails.amount} ${billDetails.currency} due on ${billDetails.dueDate}. Avoid late fees!`;
      return await this.sendSMS(phoneNumber, message);
    } catch (error) {
      logger.error('SMSService sendBillPaymentReminder error:', error);
      throw new Error('Failed to send bill payment reminder');
    }
  }
  
  validateUAEPhoneNumber(phoneNumber) {
    // Remove any non-digit characters
    const cleanNumber = phoneNumber.replace(/\D/g, '');
    
    // Check if it's a valid UAE number
    // UAE numbers start with 971 and are 12 digits total, or start with 05 and are 10 digits total
    const uaePattern = /^(971[5][0-9]{8}|05[0-9]{8})$/;
    return uaePattern.test(cleanNumber);
  }
  
  formatUAEPhoneNumber(phoneNumber) {
    const cleanNumber = phoneNumber.replace(/\D/g, '');
    
    // Convert to international format if it's in local format
    if (cleanNumber.startsWith('05') && cleanNumber.length === 10) {
      return '971' + cleanNumber.substring(1);
    }
    
    return cleanNumber;
  }
  
  async getDeliveryStatus(messageId) {
    try {
      if (!this.client) {
        return { status: 'unknown', reason: 'SMS service not configured' };
      }
      
      const response = await this.client.get(`/status/${messageId}`);
      return {
        status: response.data.status,
        deliveredAt: response.data.deliveredAt,
        reason: response.data.reason
      };
    } catch (error) {
      logger.error('SMSService getDeliveryStatus error:', error);
      throw new Error('Failed to get SMS delivery status');
    }
  }
}

module.exports = new SMSService();