const sgMail = require('@sendgrid/mail');
const logger = require('../../utils/logger');

class EmailService {
  constructor() {
    this.fromEmail = process.env.FROM_EMAIL || 'noreply@maestro.ae';
    
    if (process.env.SENDGRID_API_KEY) {
      sgMail.setApiKey(process.env.SENDGRID_API_KEY);
    } else {
      logger.warn('SendGrid API key not configured');
    }
  }
  
  async sendWelcomeEmail(userEmail, userName) {
    try {
      const msg = {
        to: userEmail,
        from: this.fromEmail,
        subject: 'Welcome to Maestro - Your Life Automation Platform',
        templateId: 'welcome-template-id', // Replace with actual template ID
        dynamicTemplateData: {
          userName,
          loginUrl: 'https://app.maestro.ae/login',
          supportEmail: 'support@maestro.ae'
        }
      };
      
      await sgMail.send(msg);
      logger.info(`Welcome email sent to ${userEmail}`);
    } catch (error) {
      logger.error('EmailService sendWelcomeEmail error:', error);
      throw new Error('Failed to send welcome email');
    }
  }
  
  async sendPaymentConfirmation(userEmail, paymentDetails) {
    try {
      const msg = {
        to: userEmail,
        from: this.fromEmail,
        subject: 'Payment Confirmation - Maestro',
        templateId: 'payment-confirmation-template-id',
        dynamicTemplateData: {
          userName: paymentDetails.userName,
          amount: paymentDetails.amount,
          currency: paymentDetails.currency,
          description: paymentDetails.description,
          paymentId: paymentDetails.paymentId,
          paymentDate: new Date(paymentDetails.paymentDate).toLocaleDateString(),
          receiptUrl: `https://app.maestro.ae/receipts/${paymentDetails.paymentId}`
        }
      };
      
      await sgMail.send(msg);
      logger.info(`Payment confirmation sent to ${userEmail}`);
    } catch (error) {
      logger.error('EmailService sendPaymentConfirmation error:', error);
      throw new Error('Failed to send payment confirmation');
    }
  }
  
  async sendJourneyUpdate(userEmail, journeyDetails) {
    try {
      const msg = {
        to: userEmail,
        from: this.fromEmail,
        subject: `Journey Update: ${journeyDetails.status}`,
        templateId: 'journey-update-template-id',
        dynamicTemplateData: {
          userName: journeyDetails.userName,
          journeyName: journeyDetails.journeyName,
          status: journeyDetails.status,
          progress: journeyDetails.progress,
          nextStep: journeyDetails.nextStep,
          estimatedCompletion: journeyDetails.estimatedCompletion,
          journeyUrl: `https://app.maestro.ae/journeys/${journeyDetails.journeyId}`
        }
      };
      
      await sgMail.send(msg);
      logger.info(`Journey update sent to ${userEmail}`);
    } catch (error) {
      logger.error('EmailService sendJourneyUpdate error:', error);
      throw new Error('Failed to send journey update');
    }
  }
  
  async sendTaskCompleted(userEmail, taskDetails) {
    try {
      const msg = {
        to: userEmail,
        from: this.fromEmail,
        subject: `Task Completed: ${taskDetails.taskName}`,
        templateId: 'task-completed-template-id',
        dynamicTemplateData: {
          userName: taskDetails.userName,
          taskName: taskDetails.taskName,
          completedAt: new Date(taskDetails.completedAt).toLocaleString(),
          result: taskDetails.result,
          documents: taskDetails.documents,
          journeyUrl: `https://app.maestro.ae/journeys/${taskDetails.journeyId}`
        }
      };
      
      await sgMail.send(msg);
      logger.info(`Task completion notification sent to ${userEmail}`);
    } catch (error) {
      logger.error('EmailService sendTaskCompleted error:', error);
      throw new Error('Failed to send task completion notification');
    }
  }
  
  async sendGovernmentServiceUpdate(userEmail, serviceDetails) {
    try {
      const msg = {
        to: userEmail,
        from: this.fromEmail,
        subject: `Government Service Update: ${serviceDetails.serviceName}`,
        templateId: 'government-service-template-id',
        dynamicTemplateData: {
          userName: serviceDetails.userName,
          serviceName: serviceDetails.serviceName,
          provider: serviceDetails.provider,
          status: serviceDetails.status,
          referenceNumber: serviceDetails.referenceNumber,
          nextAction: serviceDetails.nextAction,
          dueDate: serviceDetails.dueDate,
          serviceUrl: `https://app.maestro.ae/services/${serviceDetails.serviceId}`
        }
      };
      
      await sgMail.send(msg);
      logger.info(`Government service update sent to ${userEmail}`);
    } catch (error) {
      logger.error('EmailService sendGovernmentServiceUpdate error:', error);
      throw new Error('Failed to send government service update');
    }
  }
  
  async sendSecurityAlert(userEmail, securityDetails) {
    try {
      const msg = {
        to: userEmail,
        from: this.fromEmail,
        subject: 'Security Alert - Maestro',
        templateId: 'security-alert-template-id',
        dynamicTemplateData: {
          userName: securityDetails.userName,
          alertType: securityDetails.alertType,
          description: securityDetails.description,
          ipAddress: securityDetails.ipAddress,
          location: securityDetails.location,
          timestamp: new Date(securityDetails.timestamp).toLocaleString(),
          actionUrl: 'https://app.maestro.ae/security'
        }
      };
      
      await sgMail.send(msg);
      logger.info(`Security alert sent to ${userEmail}`);
    } catch (error) {
      logger.error('EmailService sendSecurityAlert error:', error);
      throw new Error('Failed to send security alert');
    }
  }
  
  async sendMonthlySummary(userEmail, summaryData) {
    try {
      const msg = {
        to: userEmail,
        from: this.fromEmail,
        subject: 'Your Monthly Maestro Summary',
        templateId: 'monthly-summary-template-id',
        dynamicTemplateData: {
          userName: summaryData.userName,
          month: summaryData.month,
          year: summaryData.year,
          journeysCompleted: summaryData.journeysCompleted,
          tasksCompleted: summaryData.tasksCompleted,
          moneySaved: summaryData.moneySaved,
          timeSaved: summaryData.timeSaved,
          topServices: summaryData.topServices,
          dashboardUrl: 'https://app.maestro.ae/dashboard'
        }
      };
      
      await sgMail.send(msg);
      logger.info(`Monthly summary sent to ${userEmail}`);
    } catch (error) {
      logger.error('EmailService sendMonthlySummary error:', error);
      throw new Error('Failed to send monthly summary');
    }
  }
  
  async sendCustomEmail(to, subject, content, templateData = {}) {
    try {
      const msg = {
        to,
        from: this.fromEmail,
        subject,
        text: content,
        html: content,
        ...templateData
      };
      
      await sgMail.send(msg);
      logger.info(`Custom email sent to ${to}`);
    } catch (error) {
      logger.error('EmailService sendCustomEmail error:', error);
      throw new Error('Failed to send custom email');
    }
  }
}

module.exports = new EmailService();