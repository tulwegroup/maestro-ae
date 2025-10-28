const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const RTAService = require('../../services/government/RTAService');
const DEWAService = require('../../services/government/DEWAService');
const PoliceService = require('../../services/government/PoliceService');
const ICPService = require('../../services/government/ICPService');
const logger = require('../../utils/logger');

// Scan for pending tasks across all government services
router.post('/scan', auth, rateLimit, async (req, res, next) => {
  try {
    const { emiratesId, licenseNumber, plateNumber, dewaAccountNumber } = req.body;
    
    if (!emiratesId) {
      return res.status(400).json({ error: 'Emirates ID is required for scanning' });
    }
    
    const scanResults = {
      timestamp: new Date().toISOString(),
      services: {},
      summary: {
        totalTasksFound: 0,
        totalAmountDue: 0,
        urgentActions: []
      }
    };
    
    // Scan RTA services
    try {
      if (licenseNumber) {
        const rtaFines = await RTAService.getFines(emiratesId);
        const licenseStatus = await RTAService.getLicenseStatus(licenseNumber);
        
        scanResults.services.rta = {
          fines: rtaFines.fines || [],
          licenseStatus,
          tasksFound: (rtaFines.fines?.length || 0) + (licenseStatus.needsRenewal ? 1 : 0)
        };
        
        // Update summary
        scanResults.summary.totalTasksFound += scanResults.services.rta.tasksFound;
        scanResults.summary.totalAmountDue += rtaFines.fines?.reduce((sum, fine) => sum + fine.amount, 0) || 0;
        
        // Check for urgent actions
        if (licenseStatus.needsRenewal && licenseStatus.daysUntilExpiry < 30) {
          scanResults.summary.urgentActions.push({
            service: 'RTA',
            action: 'License Renewal',
            urgency: licenseStatus.daysUntilExpiry < 7 ? 'critical' : 'high',
            dueDate: licenseStatus.expiryDate
          });
        }
      }
      
      if (plateNumber) {
        const registration = await RTAService.getVehicleRegistration(plateNumber);
        scanResults.services.rta.vehicleRegistration = registration;
        
        if (registration.needsRenewal) {
          scanResults.services.rta.tasksFound += 1;
          scanResults.summary.totalTasksFound += 1;
          
          if (registration.daysUntilExpiry < 30) {
            scanResults.summary.urgentActions.push({
              service: 'RTA',
              action: 'Vehicle Registration Renewal',
              urgency: registration.daysUntilExpiry < 7 ? 'critical' : 'high',
              dueDate: registration.expiryDate
            });
          }
        }
      }
    } catch (error) {
      logger.error('RTA scan error:', error);
      scanResults.services.rta = { error: 'Failed to scan RTA services' };
    }
    
    // Scan DEWA services
    try {
      if (dewaAccountNumber) {
        const dewaBills = await DEWAService.getBills(dewaAccountNumber);
        
        scanResults.services.dewa = {
          bills: dewaBills.bills || [],
          tasksFound: dewaBills.bills?.filter(bill => bill.status === 'unpaid').length || 0
        };
        
        // Update summary
        scanResults.summary.totalTasksFound += scanResults.services.dewa.tasksFound;
        const unpaidBills = dewaBills.bills?.filter(bill => bill.status === 'unpaid') || [];
        scanResults.summary.totalAmountDue += unpaidBills.reduce((sum, bill) => sum + bill.amount, 0);
        
        // Check for urgent actions
        unpaidBills.forEach(bill => {
          if (bill.daysUntilDue < 7) {
            scanResults.summary.urgentActions.push({
              service: 'DEWA',
              action: 'Bill Payment',
              urgency: bill.daysUntilDue < 3 ? 'critical' : 'high',
              dueDate: bill.dueDate,
              amount: bill.amount
            });
          }
        });
      }
    } catch (error) {
      logger.error('DEWA scan error:', error);
      scanResults.services.dewa = { error: 'Failed to scan DEWA services' };
    }
    
    // Scan Police services
    try {
      if (licenseNumber) {
        const policeFines = await PoliceService.getTrafficFines(emiratesId, licenseNumber);
        
        scanResults.services.police = {
          fines: policeFines.fines || [],
          tasksFound: policeFines.fines?.length || 0
        };
        
        // Update summary
        scanResults.summary.totalTasksFound += scanResults.services.police.tasksFound;
        scanResults.summary.totalAmountDue += policeFines.fines?.reduce((sum, fine) => sum + fine.amount, 0) || 0;
      }
    } catch (error) {
      logger.error('Police scan error:', error);
      scanResults.services.police = { error: 'Failed to scan Police services' };
    }
    
    // Scan ICP services
    try {
      const emiratesIdStatus = await ICPService.getEmiratesIdStatus(emiratesId);
      
      scanResults.services.icp = {
        emiratesIdStatus,
        tasksFound: emiratesIdStatus.needsRenewal ? 1 : 0
      };
      
      if (emiratesIdStatus.needsRenewal) {
        scanResults.summary.totalTasksFound += 1;
        
        if (emiratesIdStatus.daysUntilExpiry < 60) {
          scanResults.summary.urgentActions.push({
            service: 'ICP',
            action: 'Emirates ID Renewal',
            urgency: emiratesIdStatus.daysUntilExpiry < 30 ? 'critical' : 'high',
            dueDate: emiratesIdStatus.expiryDate
          });
        }
      }
    } catch (error) {
      logger.error('ICP scan error:', error);
      scanResults.services.icp = { error: 'Failed to scan ICP services' };
    }
    
    logger.info(`Government scan completed for user ${req.user.userId}`, {
      totalTasksFound: scanResults.summary.totalTasksFound,
      totalAmountDue: scanResults.summary.totalAmountDue,
      urgentActions: scanResults.summary.urgentActions.length
    });
    
    res.json({ success: true, data: scanResults });
  } catch (error) {
    next(error);
  }
});

// RTA endpoints
router.post('/rta/pay-fine', auth, rateLimit, async (req, res, next) => {
  try {
    const { fineId, amount, paymentReference } = req.body;
    
    if (!fineId || !paymentReference) {
      return res.status(400).json({ error: 'Fine ID and payment reference are required' });
    }
    
    const result = await RTAService.payFine(fineId, paymentReference);
    
    logger.info(`RTA fine paid for user ${req.user.userId}`, {
      fineId,
      amount,
      paymentReference
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.post('/rta/renew-license', auth, rateLimit, async (req, res, next) => {
  try {
    const { licenseNumber, paymentReference } = req.body;
    
    if (!licenseNumber || !paymentReference) {
      return res.status(400).json({ error: 'License number and payment reference are required' });
    }
    
    const result = await RTAService.renewLicense(licenseNumber, paymentReference);
    
    logger.info(`RTA license renewed for user ${req.user.userId}`, {
      licenseNumber,
      paymentReference
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.post('/rta/renew-registration', auth, rateLimit, async (req, res, next) => {
  try {
    const { plateNumber, paymentReference } = req.body;
    
    if (!plateNumber || !paymentReference) {
      return res.status(400).json({ error: 'Plate number and payment reference are required' });
    }
    
    const result = await RTAService.renewVehicleRegistration(plateNumber, paymentReference);
    
    logger.info(`RTA vehicle registration renewed for user ${req.user.userId}`, {
      plateNumber,
      paymentReference
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// DEWA endpoints
router.post('/dewa/pay-bill', auth, rateLimit, async (req, res, next) => {
  try {
    const { accountNumber, billId, paymentReference } = req.body;
    
    if (!accountNumber || !billId || !paymentReference) {
      return res.status(400).json({ error: 'Account number, bill ID, and payment reference are required' });
    }
    
    const result = await DEWAService.payBill(accountNumber, billId, paymentReference);
    
    logger.info(`DEWA bill paid for user ${req.user.userId}`, {
      accountNumber,
      billId,
      paymentReference
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.get('/dewa/consumption/:accountNumber', auth, async (req, res, next) => {
  try {
    const { accountNumber } = req.params;
    const { startDate, endDate } = req.query;
    
    if (!startDate || !endDate) {
      return res.status(400).json({ error: 'Start date and end date are required' });
    }
    
    const consumption = await DEWAService.getConsumptionHistory(accountNumber, startDate, endDate);
    res.json({ success: true, data: consumption });
  } catch (error) {
    next(error);
  }
});

// Police endpoints
router.post('/police/pay-fine', auth, rateLimit, async (req, res, next) => {
  try {
    const { fineId, paymentReference } = req.body;
    
    if (!fineId || !paymentReference) {
      return res.status(400).json({ error: 'Fine ID and payment reference are required' });
    }
    
    const result = await PoliceService.payTrafficFine(fineId, paymentReference);
    
    logger.info(`Police fine paid for user ${req.user.userId}`, {
      fineId,
      paymentReference
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.post('/police/report-crime', auth, rateLimit, async (req, res, next) => {
  try {
    const crimeReport = req.body;
    
    // Validate required fields
    const requiredFields = ['reporterName', 'reporterEmiratesId', 'reporterPhone', 'crimeType', 'description', 'location'];
    for (const field of requiredFields) {
      if (!crimeReport[field]) {
        return res.status(400).json({ error: `${field} is required` });
      }
    }
    
    const result = await PoliceService.reportCrime(crimeReport);
    
    logger.info(`Crime reported for user ${req.user.userId}`, {
      reportId: result.reportId,
      crimeType: crimeReport.crimeType
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

// ICP endpoints
router.post('/icp/renew-emirates-id', auth, rateLimit, async (req, res, next) => {
  try {
    const renewalData = req.body;
    
    // Validate required fields
    const requiredFields = ['emiratesId', 'fullName', 'nationality', 'dateOfBirth', 'expiryDate', 'phoneNumber', 'email'];
    for (const field of requiredFields) {
      if (!renewalData[field]) {
        return res.status(400).json({ error: `${field} is required` });
      }
    }
    
    const result = await ICPService.renewEmiratesId(renewalData);
    
    logger.info(`Emirates ID renewal requested for user ${req.user.userId}`, {
      emiratesId: renewalData.emiratesId,
      requestId: result.requestId
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.post('/icp/book-appointment', auth, rateLimit, async (req, res, next) => {
  try {
    const appointmentData = req.body;
    
    // Validate required fields
    const requiredFields = ['serviceType', 'emiratesId', 'fullName', 'phoneNumber', 'email', 'preferredCenter', 'preferredDate', 'preferredTime'];
    for (const field of requiredFields) {
      if (!appointmentData[field]) {
        return res.status(400).json({ error: `${field} is required` });
      }
    }
    
    const result = await ICPService.bookAppointment(appointmentData);
    
    logger.info(`ICP appointment booked for user ${req.user.userId}`, {
      appointmentId: result.appointmentId,
      serviceType: appointmentData.serviceType
    });
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

router.get('/icp/centers', auth, async (req, res, next) => {
  try {
    const { serviceType } = req.query;
    
    if (!serviceType) {
      return res.status(400).json({ error: 'Service type is required' });
    }
    
    const centers = await ICPService.getAvailableCenters(serviceType);
    res.json({ success: true, data: centers });
  } catch (error) {
    next(error);
  }
});

// Get government service status
router.get('/status/:service', auth, async (req, res, next) => {
  try {
    const { service } = req.params;
    const { identifier } = req.query;
    
    if (!identifier) {
      return res.status(400).json({ error: 'Service identifier is required' });
    }
    
    let result;
    switch (service.toLowerCase()) {
      case 'rta':
        result = await RTAService.getLicenseStatus(identifier);
        break;
      case 'dewa':
        result = await DEWAService.getAccountDetails(identifier);
        break;
      case 'icp':
        result = await ICPService.getEmiratesIdStatus(identifier);
        break;
      default:
        return res.status(400).json({ error: 'Unsupported service' });
    }
    
    res.json({ success: true, data: result });
  } catch (error) {
    next(error);
  }
});

module.exports = router;