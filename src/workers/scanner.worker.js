const cron = require('node-cron');
const logger = require('../utils/logger');
const { sequelize } = require('../config/database');
const User = require('../models/User');
const Journey = require('../models/Journey');
const Task = require('../models/Task');
const Transaction = require('../models/Transaction');
const RTAService = require('../services/government/RTAService');
const DEWAService = require('../services/government/DEWAService');
const PoliceService = require('../services/government/PoliceService');
const ICPService = require('../services/government/ICPService');
const EmailService = require('../services/notifications/EmailService');
const SMSService = require('../services/notifications/SMSService');

class ScannerWorker {
  constructor() {
    this.isRunning = false;
    this.scanInterval = null;
  }

  async start() {
    if (this.isRunning) {
      logger.warn('Scanner worker is already running');
      return;
    }

    this.isRunning = true;
    logger.info('Scanner worker started');

    // Schedule scans every 6 hours
    this.scanInterval = cron.schedule('0 */6 * * *', async () => {
      await this.performScheduledScans();
    }, {
      scheduled: false
    });

    this.scanInterval.start();

    // Perform initial scan after 1 minute
    setTimeout(() => {
      this.performScheduledScans();
    }, 60000);

    logger.info('Scanner worker scheduled to run every 6 hours');
  }

  async stop() {
    if (this.scanInterval) {
      this.scanInterval.stop();
      this.scanInterval = null;
    }
    this.isRunning = false;
    logger.info('Scanner worker stopped');
  }

  async performScheduledScans() {
    try {
      logger.info('Starting scheduled government service scans');

      // Get all active users with Emirates ID
      const users = await User.findAll({
        where: {
          isActive: true,
          isVerified: true,
          emiratesId: { [sequelize.Sequelize.Op.ne]: null }
        }
      });

      logger.info(`Scanning government services for ${users.length} users`);

      for (const user of users) {
        try {
          await this.scanUserServices(user);
        } catch (error) {
          logger.error(`Failed to scan services for user ${user.id}:`, error);
        }
      }

      logger.info('Scheduled government service scans completed');
    } catch (error) {
      logger.error('Error during scheduled scans:', error);
    }
  }

  async scanUserServices(user) {
    const encryptedData = user.encryptedData;
    if (!encryptedData) {
      return;
    }

    const { licenseNumber, plateNumber, dewaAccountNumber } = encryptedData;
    const scanResults = {
      userId: user.id,
      timestamp: new Date().toISOString(),
      services: {},
      tasksFound: 0,
      urgentActions: []
    };

    try {
      // Scan RTA services
      if (licenseNumber) {
        try {
          const rtaFines = await RTAService.getFines(user.emiratesId);
          const licenseStatus = await RTAService.getLicenseStatus(licenseNumber);

          scanResults.services.rta = {
            fines: rtaFines.fines || [],
            licenseStatus,
            tasksFound: (rtaFines.fines?.length || 0) + (licenseStatus.needsRenewal ? 1 : 0)
          };

          scanResults.tasksFound += scanResults.services.rta.tasksFound;

          // Check for urgent actions
          if (licenseStatus.needsRenewal && licenseStatus.daysUntilExpiry < 30) {
            scanResults.urgentActions.push({
              service: 'RTA',
              action: 'License Renewal',
              urgency: licenseStatus.daysUntilExpiry < 7 ? 'critical' : 'high',
              dueDate: licenseStatus.expiryDate,
              details: licenseStatus
            });
          }

          // Create journeys for new fines
          if (rtaFines.fines && rtaFines.fines.length > 0) {
            await this.createJourneyForFines(user, rtaFines.fines, 'RTA');
          }
        } catch (error) {
          logger.error(`RTA scan failed for user ${user.id}:`, error);
          scanResults.services.rta = { error: 'Failed to scan RTA services' };
        }
      }

      if (plateNumber) {
        try {
          const registration = await RTAService.getVehicleRegistration(plateNumber);
          scanResults.services.rta.vehicleRegistration = registration;

          if (registration.needsRenewal) {
            scanResults.services.rta.tasksFound += 1;
            scanResults.tasksFound += 1;

            if (registration.daysUntilExpiry < 30) {
              scanResults.urgentActions.push({
                service: 'RTA',
                action: 'Vehicle Registration Renewal',
                urgency: registration.daysUntilExpiry < 7 ? 'critical' : 'high',
                dueDate: registration.expiryDate,
                details: registration
              });
            }

            // Create journey for registration renewal
            await this.createJourneyForRegistrationRenewal(user, registration);
          }
        } catch (error) {
          logger.error(`RTA vehicle registration scan failed for user ${user.id}:`, error);
        }
      }

      // Scan DEWA services
      if (dewaAccountNumber) {
        try {
          const dewaBills = await DEWAService.getBills(dewaAccountNumber);

          scanResults.services.dewa = {
            bills: dewaBills.bills || [],
            tasksFound: dewaBills.bills?.filter(bill => bill.status === 'unpaid').length || 0
          };

          scanResults.tasksFound += scanResults.services.dewa.tasksFound;

          // Check for urgent actions
          const unpaidBills = dewaBills.bills?.filter(bill => bill.status === 'unpaid') || [];
          unpaidBills.forEach(bill => {
            if (bill.daysUntilDue < 7) {
              scanResults.urgentActions.push({
                service: 'DEWA',
                action: 'Bill Payment',
                urgency: bill.daysUntilDue < 3 ? 'critical' : 'high',
                dueDate: bill.dueDate,
                amount: bill.amount,
                details: bill
              });
            }
          });

          // Create journeys for unpaid bills
          if (unpaidBills.length > 0) {
            await this.createJourneyForBills(user, unpaidBills, 'DEWA');
          }
        } catch (error) {
          logger.error(`DEWA scan failed for user ${user.id}:`, error);
          scanResults.services.dewa = { error: 'Failed to scan DEWA services' };
        }
      }

      // Scan Police services
      if (licenseNumber) {
        try {
          const policeFines = await PoliceService.getTrafficFines(user.emiratesId, licenseNumber);

          scanResults.services.police = {
            fines: policeFines.fines || [],
            tasksFound: policeFines.fines?.length || 0
          };

          scanResults.tasksFound += scanResults.services.police.tasksFound;

          // Create journeys for police fines
          if (policeFines.fines && policeFines.fines.length > 0) {
            await this.createJourneyForFines(user, policeFines.fines, 'Police');
          }
        } catch (error) {
          logger.error(`Police scan failed for user ${user.id}:`, error);
          scanResults.services.police = { error: 'Failed to scan Police services' };
        }
      }

      // Scan ICP services
      try {
        const emiratesIdStatus = await ICPService.getEmiratesIdStatus(user.emiratesId);

        scanResults.services.icp = {
          emiratesIdStatus,
          tasksFound: emiratesIdStatus.needsRenewal ? 1 : 0
        };

        if (emiratesIdStatus.needsRenewal) {
          scanResults.tasksFound += 1;

          if (emiratesIdStatus.daysUntilExpiry < 60) {
            scanResults.urgentActions.push({
              service: 'ICP',
              action: 'Emirates ID Renewal',
              urgency: emiratesIdStatus.daysUntilExpiry < 30 ? 'critical' : 'high',
              dueDate: emiratesIdStatus.expiryDate,
              details: emiratesIdStatus
            });

            // Create journey for Emirates ID renewal
            await this.createJourneyForEmiratesIdRenewal(user, emiratesIdStatus);
          }
        }
      } catch (error) {
        logger.error(`ICP scan failed for user ${user.id}:`, error);
        scanResults.services.icp = { error: 'Failed to scan ICP services' };
      }

      // Send notifications for urgent actions
      if (scanResults.urgentActions.length > 0) {
        await this.sendUrgentActionNotifications(user, scanResults.urgentActions);
      }

      // Log scan results
      logger.info(`Scan completed for user ${user.id}`, {
        tasksFound: scanResults.tasksFound,
        urgentActions: scanResults.urgentActions.length
      });

    } catch (error) {
      logger.error(`Error scanning services for user ${user.id}:`, error);
    }
  }

  async createJourneyForFines(user, fines, provider) {
    try {
      for (const fine of fines) {
        // Check if journey already exists for this fine
        const existingJourney = await Journey.findOne({
          where: {
            userId: user.id,
            type: 'traffic_fine_payment',
            status: ['draft', 'pending_payment', 'processing', 'in_progress']
          }
        });

        if (!existingJourney) {
          const journey = await Journey.create({
            userId: user.id,
            name: `${provider} Traffic Fine Payment`,
            description: `Pay traffic fine ${fine.fineNumber}`,
            type: 'traffic_fine_payment',
            totalAmount: fine.amount,
            currency: fine.currency || 'AED',
            configuration: {
              provider,
              fineNumber: fine.fineNumber,
              fineDetails: fine
            },
            priority: fine.dueDate && new Date(fine.dueDate) < new Date(Date.now() + 7 * 24 * 60 * 60 * 1000) ? 'high' : 'medium'
          });

          // Create tasks for the journey
          await this.createTasksForJourney(journey, [
            {
              name: 'Validate fine details',
              type: 'data_validation',
              service: provider,
              configuration: { fineNumber: fine.fineNumber }
            },
            {
              name: 'Process payment',
              type: 'payment_processing',
              service: 'Wio',
              configuration: { amount: fine.amount, description: `Pay fine ${fine.fineNumber}` }
            },
            {
              name: 'Confirm payment with authority',
              type: 'api_call',
              service: provider,
              configuration: { fineNumber: fine.fineNumber, action: 'confirm_payment' }
            }
          ]);

          logger.info(`Created journey for ${provider} fine ${fine.fineNumber} for user ${user.id}`);
        }
      }
    } catch (error) {
      logger.error(`Error creating journey for fines:`, error);
    }
  }

  async createJourneyForBills(user, bills, provider) {
    try {
      for (const bill of bills) {
        const existingJourney = await Journey.findOne({
          where: {
            userId: user.id,
            type: 'utility_bill_payment',
            status: ['draft', 'pending_payment', 'processing', 'in_progress']
          }
        });

        if (!existingJourney) {
          const journey = await Journey.create({
            userId: user.id,
            name: `${provider} Bill Payment`,
            description: `Pay ${provider} bill ${bill.billNumber}`,
            type: 'utility_bill_payment',
            totalAmount: bill.amount,
            currency: bill.currency || 'AED',
            configuration: {
              provider,
              billNumber: bill.billNumber,
              billDetails: bill
            },
            priority: bill.dueDate && new Date(bill.dueDate) < new Date(Date.now() + 3 * 24 * 60 * 60 * 1000) ? 'high' : 'medium'
          });

          await this.createTasksForJourney(journey, [
            {
              name: 'Validate bill details',
              type: 'data_validation',
              service: provider,
              configuration: { billNumber: bill.billNumber }
            },
            {
              name: 'Process payment',
              type: 'payment_processing',
              service: 'Wio',
              configuration: { amount: bill.amount, description: `Pay ${provider} bill ${bill.billNumber}` }
            },
            {
              name: 'Confirm payment with utility',
              type: 'api_call',
              service: provider,
              configuration: { billNumber: bill.billNumber, action: 'confirm_payment' }
            }
          ]);

          logger.info(`Created journey for ${provider} bill ${bill.billNumber} for user ${user.id}`);
        }
      }
    } catch (error) {
      logger.error(`Error creating journey for bills:`, error);
    }
  }

  async createJourneyForRegistrationRenewal(user, registration) {
    try {
      const existingJourney = await Journey.findOne({
        where: {
          userId: user.id,
          type: 'vehicle_registration',
          status: ['draft', 'pending_payment', 'processing', 'in_progress']
        }
      });

      if (!existingJourney) {
        const journey = await Journey.create({
          userId: user.id,
          name: 'Vehicle Registration Renewal',
          description: `Renew vehicle registration for plate ${registration.plateNumber}`,
          type: 'vehicle_registration',
          totalAmount: registration.renewalFee || 0,
          currency: 'AED',
          configuration: {
            plateNumber: registration.plateNumber,
            registrationDetails: registration
          },
          priority: registration.daysUntilExpiry < 7 ? 'high' : 'medium'
        });

        await this.createTasksForJourney(journey, [
          {
            name: 'Check registration requirements',
            type: 'data_validation',
            service: 'RTA',
            configuration: { plateNumber: registration.plateNumber }
          },
          {
            name: 'Process renewal payment',
            type: 'payment_processing',
            service: 'Wio',
            configuration: { amount: registration.renewalFee, description: 'Vehicle registration renewal' }
          },
          {
            name: 'Submit renewal application',
            type: 'api_call',
            service: 'RTA',
            configuration: { plateNumber: registration.plateNumber, action: 'renew_registration' }
          }
        ]);

        logger.info(`Created journey for vehicle registration renewal for user ${user.id}`);
      }
    } catch (error) {
      logger.error(`Error creating journey for registration renewal:`, error);
    }
  }

  async createJourneyForEmiratesIdRenewal(user, emiratesIdStatus) {
    try {
      const existingJourney = await Journey.findOne({
        where: {
          userId: user.id,
          type: 'visa_renewal',
          status: ['draft', 'pending_payment', 'processing', 'in_progress']
        }
      });

      if (!existingJourney) {
        const journey = await Journey.create({
          userId: user.id,
          name: 'Emirates ID Renewal',
          description: 'Renew Emirates ID card',
          type: 'visa_renewal',
          totalAmount: emiratesIdStatus.renewalFee || 0,
          currency: 'AED',
          configuration: {
            emiratesId: user.emiratesId,
            emiratesIdStatus
          },
          priority: emiratesIdStatus.daysUntilExpiry < 30 ? 'high' : 'medium'
        });

        await this.createTasksForJourney(journey, [
          {
            name: 'Check renewal requirements',
            type: 'data_validation',
            service: 'ICP',
            configuration: { emiratesId: user.emiratesId }
          },
          {
            name: 'Book appointment',
            type: 'api_call',
            service: 'ICP',
            configuration: { serviceType: 'emirates_id_renewal', emiratesId: user.emiratesId }
          },
          {
            name: 'Process renewal payment',
            type: 'payment_processing',
            service: 'Wio',
            configuration: { amount: emiratesIdStatus.renewalFee, description: 'Emirates ID renewal' }
          }
        ]);

        logger.info(`Created journey for Emirates ID renewal for user ${user.id}`);
      }
    } catch (error) {
      logger.error(`Error creating journey for Emirates ID renewal:`, error);
    }
  }

  async createTasksForJourney(journey, taskDefinitions) {
    try {
      const tasks = taskDefinitions.map((taskDef, index) => ({
        journeyId: journey.id,
        userId: journey.userId,
        name: taskDef.name,
        type: taskDef.type,
        service: taskDef.service,
        order: index,
        configuration: taskDef.configuration || {}
      }));

      await Task.bulkCreate(tasks);
      logger.info(`Created ${tasks.length} tasks for journey ${journey.id}`);
    } catch (error) {
      logger.error(`Error creating tasks for journey ${journey.id}:`, error);
    }
  }

  async sendUrgentActionNotifications(user, urgentActions) {
    try {
      const emailContent = {
        subject: `Urgent: ${urgentActions.length} Action(s) Required - Maestro`,
        actions: urgentActions
      };

      await EmailService.sendGovernmentServiceUpdate(user.email, {
        userName: user.getFullName(),
        serviceName: 'Multiple Services',
        provider: 'Various',
        status: 'Action Required',
        nextAction: `${urgentActions.length} urgent action(s) required`,
        dueDate: urgentActions[0].dueDate,
        serviceId: 'scan-results'
      });

      if (user.phoneNumber && user.preferences.notifications.sms) {
        const message = `Maestro: ${urgentActions.length} urgent action(s) required. Check your email for details.`;
        await SMSService.sendGovernmentServiceAlert(user.phoneNumber, {
          serviceName: 'Multiple Services',
          provider: 'Various',
          nextAction: `${urgentActions.length} urgent action(s) required`
        });
      }

      logger.info(`Sent urgent action notifications to user ${user.id}`);
    } catch (error) {
      logger.error(`Error sending urgent action notifications to user ${user.id}:`, error);
    }
  }
}

module.exports = new ScannerWorker();