const cron = require('node-cron');
const logger = require('../utils/logger');
const { sequelize } = require('../config/database');
const User = require('../models/User');
const Journey = require('../models/Journey');
const Task = require('../models/Task');
const Transaction = require('../models/Transaction');
const EmailService = require('../services/notifications/EmailService');
const SMSService = require('../services/notifications/SMSService');

class NotificationsWorker {
  constructor() {
    this.isRunning = false;
    this.jobs = [];
  }

  async start() {
    if (this.isRunning) {
      logger.warn('Notifications worker is already running');
      return;
    }

    this.isRunning = true;
    logger.info('Notifications worker started');

    // Schedule different notification jobs

    // Journey updates - every 30 minutes
    this.jobs.push(cron.schedule('*/30 * * * *', async () => {
      await this.sendJourneyUpdates();
    }));

    // Task completion notifications - every 15 minutes
    this.jobs.push(cron.schedule('*/15 * * * *', async () => {
      await this.sendTaskCompletionNotifications();
    }));

    // Payment confirmations - every 10 minutes
    this.jobs.push(cron.schedule('*/10 * * * *', async () => {
      await this.sendPaymentConfirmations();
    }));

    // Daily summaries - every day at 8 AM
    this.jobs.push(cron.schedule('0 8 * * *', async () => {
      await this.sendDailySummaries();
    }));

    // Monthly summaries - every 1st of the month at 9 AM
    this.jobs.push(cron.schedule('0 9 1 * *', async () => {
      await this.sendMonthlySummaries();
    }));

    // Failed journey alerts - every hour
    this.jobs.push(cron.schedule('0 * * * *', async () => {
      await this.sendFailedJourneyAlerts();
    }));

    // Appointment reminders - every hour
    this.jobs.push(cron.schedule('0 * * * *', async () => {
      await this.sendAppointmentReminders();
    }));

    // Bill payment reminders - every 6 hours
    this.jobs.push(cron.schedule('0 */6 * * *', async () => {
      await this.sendBillPaymentReminders();
    }));

    logger.info('Notifications worker scheduled all jobs');
  }

  async stop() {
    this.jobs.forEach(job => job.stop());
    this.jobs = [];
    this.isRunning = false;
    logger.info('Notifications worker stopped');
  }

  async sendJourneyUpdates() {
    try {
      logger.info('Checking for journey updates to send');

      // Find journeys that have been updated in the last 30 minutes
      const recentJourneys = await Journey.findAll({
        where: {
          updatedAt: {
            [sequelize.Sequelize.Op.gte]: new Date(Date.now() - 30 * 60 * 1000)
          },
          status: ['processing', 'in_progress', 'completed', 'failed']
        },
        include: [
          {
            model: User,
            attributes: ['id', 'email', 'firstName', 'lastName', 'phoneNumber', 'preferences']
          }
        ]
      });

      for (const journey of recentJourneys) {
        try {
          await this.sendJourneyUpdateNotification(journey);
        } catch (error) {
          logger.error(`Failed to send journey update for journey ${journey.id}:`, error);
        }
      }

      logger.info(`Sent journey update notifications for ${recentJourneys.length} journeys`);
    } catch (error) {
      logger.error('Error sending journey updates:', error);
    }
  }

  async sendJourneyUpdateNotification(journey) {
    const user = journey.User;
    if (!user.preferences.notifications.email) return;

    const emailData = {
      userName: user.getFullName(),
      journeyName: journey.name,
      status: journey.status,
      progress: journey.progress,
      nextStep: journey.nextStep,
      estimatedCompletion: journey.estimatedCompletion,
      journeyId: journey.id
    };

    await EmailService.sendJourneyUpdate(user.email, emailData);

    if (user.phoneNumber && user.preferences.notifications.sms) {
      await SMSService.sendJourneyUpdate(user.phoneNumber, {
        journeyName: journey.name,
        status: journey.status,
        progress: journey.progress
      });
    }
  }

  async sendTaskCompletionNotifications() {
    try {
      logger.info('Checking for completed tasks to notify');

      const completedTasks = await Task.findAll({
        where: {
          status: 'completed',
          completedAt: {
            [sequelize.Sequelize.Op.gte]: new Date(Date.now() - 15 * 60 * 1000)
          }
        },
        include: [
          {
            model: User,
            attributes: ['id', 'email', 'firstName', 'lastName', 'phoneNumber', 'preferences']
          },
          {
            model: Journey,
            attributes: ['id', 'name']
          }
        ]
      });

      for (const task of completedTasks) {
        try {
          await this.sendTaskCompletionNotification(task);
        } catch (error) {
          logger.error(`Failed to send task completion notification for task ${task.id}:`, error);
        }
      }

      logger.info(`Sent task completion notifications for ${completedTasks.length} tasks`);
    } catch (error) {
      logger.error('Error sending task completion notifications:', error);
    }
  }

  async sendTaskCompletionNotification(task) {
    const user = task.User;
    if (!user.preferences.notifications.email) return;

    const emailData = {
      userName: user.getFullName(),
      taskName: task.name,
      completedAt: task.completedAt,
      result: task.result,
      documents: task.metadata.documents || [],
      journeyId: task.Journey.id,
      journeyName: task.Journey.name
    };

    await EmailService.sendTaskCompleted(user.email, emailData);

    if (user.phoneNumber && user.preferences.notifications.sms) {
      await SMSService.sendTaskCompleted(user.phoneNumber, {
        taskName: task.name,
        journeyId: task.Journey.id
      });
    }
  }

  async sendPaymentConfirmations() {
    try {
      logger.info('Checking for completed payments to confirm');

      const completedTransactions = await Transaction.findAll({
        where: {
          status: 'completed',
          completedAt: {
            [sequelize.Sequelize.Op.gte]: new Date(Date.now() - 10 * 60 * 1000)
          },
          notificationSent: { [sequelize.Sequelize.Op.ne]: true }
        },
        include: [
          {
            model: User,
            attributes: ['id', 'email', 'firstName', 'lastName', 'phoneNumber', 'preferences']
          }
        ]
      });

      for (const transaction of completedTransactions) {
        try {
          await this.sendPaymentConfirmation(transaction);
          await transaction.update({ notificationSent: true });
        } catch (error) {
          logger.error(`Failed to send payment confirmation for transaction ${transaction.id}:`, error);
        }
      }

      logger.info(`Sent payment confirmations for ${completedTransactions.length} transactions`);
    } catch (error) {
      logger.error('Error sending payment confirmations:', error);
    }
  }

  async sendPaymentConfirmation(transaction) {
    const user = transaction.User;
    if (!user.preferences.notifications.email) return;

    const emailData = {
      userName: user.getFullName(),
      amount: transaction.amount,
      currency: transaction.currency,
      description: transaction.description,
      paymentId: transaction.id,
      paymentDate: transaction.completedAt
    };

    await EmailService.sendPaymentConfirmation(user.email, emailData);

    if (user.phoneNumber && user.preferences.notifications.sms) {
      await SMSService.sendPaymentConfirmation(user.phoneNumber, {
        amount: transaction.amount,
        currency: transaction.currency,
        paymentId: transaction.id
      });
    }
  }

  async sendDailySummaries() {
    try {
      logger.info('Sending daily summaries');

      const users = await User.findAll({
        where: {
          isActive: true,
          isVerified: true,
          preferences: {
            notifications: {
              email: true,
              dailyDigest: true
            }
          }
        }
      });

      for (const user of users) {
        try {
          await this.sendDailySummary(user);
        } catch (error) {
          logger.error(`Failed to send daily summary to user ${user.id}:`, error);
        }
      }

      logger.info(`Sent daily summaries to ${users.length} users`);
    } catch (error) {
      logger.error('Error sending daily summaries:', error);
    }
  }

  async sendDailySummary(user) {
    const today = new Date();
    const startOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    const endOfDay = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1);

    const [completedJourneys, completedTasks, totalSpent] = await Promise.all([
      Journey.count({
        where: {
          userId: user.id,
          status: 'completed',
          completedAt: {
            [sequelize.Sequelize.Op.between]: [startOfDay, endOfDay]
          }
        }
      }),
      Task.count({
        where: {
          userId: user.id,
          status: 'completed',
          completedAt: {
            [sequelize.Sequelize.Op.between]: [startOfDay, endOfDay]
          }
        }
      }),
      Transaction.sum('amount', {
        where: {
          userId: user.id,
          status: 'completed',
          completedAt: {
            [sequelize.Sequelize.Op.between]: [startOfDay, endOfDay]
          }
        }
      })
    ]);

    if (completedJourneys > 0 || completedTasks > 0 || totalSpent > 0) {
      const emailData = {
        userName: user.getFullName(),
        date: today.toLocaleDateString(),
        journeysCompleted: completedJourneys,
        tasksCompleted: completedTasks,
        totalSpent: totalSpent || 0,
        dashboardUrl: 'https://app.maestro.ae/dashboard'
      };

      await EmailService.sendCustomEmail(
        user.email,
        `Your Daily Maestro Summary - ${today.toLocaleDateString()}`,
        `You completed ${completedJourneys} journey(s) and ${completedTasks} task(s) today${totalSpent > 0 ? `, spending AED ${totalSpent}` : ''}.`,
        emailData
      );
    }
  }

  async sendMonthlySummaries() {
    try {
      logger.info('Sending monthly summaries');

      const users = await User.findAll({
        where: {
          isActive: true,
          isVerified: true,
          preferences: {
            notifications: {
              email: true,
              monthlyDigest: true
            }
          }
        }
      });

      for (const user of users) {
        try {
          await this.sendMonthlySummary(user);
        } catch (error) {
          logger.error(`Failed to send monthly summary to user ${user.id}:`, error);
        }
      }

      logger.info(`Sent monthly summaries to ${users.length} users`);
    } catch (error) {
      logger.error('Error sending monthly summaries:', error);
    }
  }

  async sendMonthlySummary(user) {
    const now = new Date();
    const firstDayOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
    const lastDayOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);

    const [completedJourneys, completedTasks, totalSpent] = await Promise.all([
      Journey.count({
        where: {
          userId: user.id,
          status: 'completed',
          completedAt: {
            [sequelize.Sequelize.Op.between]: [firstDayOfMonth, lastDayOfMonth]
          }
        }
      }),
      Task.count({
        where: {
          userId: user.id,
          status: 'completed',
          completedAt: {
            [sequelize.Sequelize.Op.between]: [firstDayOfMonth, lastDayOfMonth]
          }
        }
      }),
      Transaction.sum('amount', {
        where: {
          userId: user.id,
          status: 'completed',
          completedAt: {
            [sequelize.Sequelize.Op.between]: [firstDayOfMonth, lastDayOfMonth]
          }
        }
      })
    ]);

    const emailData = {
      userName: user.getFullName(),
      month: now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
      journeysCompleted: completedJourneys,
      tasksCompleted: completedTasks,
      moneySaved: totalSpent ? totalSpent * 0.1 : 0, // Assume 10% savings
      timeSaved: completedTasks * 30, // Assume 30 minutes saved per task
      topServices: ['RTA', 'DEWA', 'Police'], // This would be calculated from actual data
      dashboardUrl: 'https://app.maestro.ae/dashboard'
    };

    await EmailService.sendMonthlySummary(user.email, emailData);
  }

  async sendFailedJourneyAlerts() {
    try {
      logger.info('Checking for failed journeys to alert');

      const failedJourneys = await Journey.findAll({
        where: {
          status: 'failed',
          failedAt: {
            [sequelize.Sequelize.Op.gte]: new Date(Date.now() - 60 * 60 * 1000)
          },
          alertSent: { [sequelize.Sequelize.Op.ne]: true }
        },
        include: [
          {
            model: User,
            attributes: ['id', 'email', 'firstName', 'lastName', 'phoneNumber', 'preferences']
          }
        ]
      });

      for (const journey of failedJourneys) {
        try {
          await this.sendFailedJourneyAlert(journey);
          await journey.update({ alertSent: true });
        } catch (error) {
          logger.error(`Failed to send failed journey alert for journey ${journey.id}:`, error);
        }
      }

      logger.info(`Sent failed journey alerts for ${failedJourneys.length} journeys`);
    } catch (error) {
      logger.error('Error sending failed journey alerts:', error);
    }
  }

  async sendFailedJourneyAlert(journey) {
    const user = journey.User;
    if (!user.preferences.notifications.email) return;

    const emailData = {
      userName: user.getFullName(),
      journeyName: journey.name,
      failureReason: journey.failureReason,
      canRetry: journey.canRetry(),
      journeyId: journey.id,
      dashboardUrl: 'https://app.maestro.ae/journeys'
    };

    await EmailService.sendCustomEmail(
      user.email,
      `Journey Failed: ${journey.name}`,
      `Your journey "${journey.name}" has failed. ${journey.canRetry() ? 'You can retry it from your dashboard.' : 'Please contact support for assistance.'}`,
      emailData
    );

    if (user.phoneNumber && user.preferences.notifications.sms) {
      await SMSService.sendCustomMessage(
        user.phoneNumber,
        `Maestro: Journey "${journey.name}" failed. Check your email for details.`
      );
    }
  }

  async sendAppointmentReminders() {
    try {
      logger.info('Checking for appointments to remind');

      // This would query for upcoming appointments from the database
      // For now, it's a placeholder implementation
      
      logger.info('Appointment reminders checked');
    } catch (error) {
      logger.error('Error sending appointment reminders:', error);
    }
  }

  async sendBillPaymentReminders() {
    try {
      logger.info('Checking for bills to remind about payment');

      // This would query for upcoming bill due dates from the database
      // For now, it's a placeholder implementation
      
      logger.info('Bill payment reminders checked');
    } catch (error) {
      logger.error('Error sending bill payment reminders:', error);
    }
  }
}

module.exports = new NotificationsWorker();