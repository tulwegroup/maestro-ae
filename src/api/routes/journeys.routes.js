const express = require('express');
const router = express.Router();
const auth = require('../middleware/auth');
const rateLimit = require('../middleware/rateLimit');
const logger = require('../../utils/logger');

// Get user's journeys
router.get('/', auth, async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status, type, priority } = req.query;
    const offset = (page - 1) * limit;
    
    const whereClause = { userId: req.user.userId };
    
    if (status) whereClause.status = status;
    if (type) whereClause.type = type;
    if (priority) whereClause.priority = priority;
    
    const journeys = await Journey.findAndCountAll({
      where: whereClause,
      order: [['createdAt', 'DESC']],
      limit: parseInt(limit),
      offset: parseInt(offset),
      include: [
        {
          model: Task,
          as: 'tasks',
          attributes: ['id', 'name', 'status', 'type', 'startedAt', 'completedAt']
        }
      ]
    });
    
    res.json({
      success: true,
      data: {
        journeys: journeys.rows,
        pagination: {
          page: parseInt(page),
          limit: parseInt(limit),
          total: journeys.count,
          pages: Math.ceil(journeys.count / limit)
        }
      }
    });
  } catch (error) {
    next(error);
  }
});

// Get journey by ID
router.get('/:journeyId', auth, async (req, res, next) => {
  try {
    const { journeyId } = req.params;
    
    const journey = await Journey.findOne({
      where: { 
        id: journeyId, 
        userId: req.user.userId 
      },
      include: [
        {
          model: Task,
          as: 'tasks',
          order: [['order', 'ASC'], ['createdAt', 'ASC']]
        },
        {
          model: Transaction,
          as: 'transactions',
          order: [['createdAt', 'ASC']]
        }
      ]
    });
    
    if (!journey) {
      return res.status(404).json({ error: 'Journey not found' });
    }
    
    res.json({ success: true, data: journey });
  } catch (error) {
    next(error);
  }
});

// Create new journey
router.post('/', auth, rateLimit, async (req, res, next) => {
  try {
    const { name, description, type, configuration, requirements, priority } = req.body;
    
    if (!name || !type) {
      return res.status(400).json({ error: 'Name and type are required' });
    }
    
    const journey = await Journey.create({
      userId: req.user.userId,
      name,
      description,
      type,
      configuration: configuration || {},
      requirements: requirements || {},
      priority: priority || 'medium'
    });
    
    logger.info(`Journey created for user ${req.user.userId}`, {
      journeyId: journey.id,
      name,
      type
    });
    
    res.json({ success: true, data: journey });
  } catch (error) {
    next(error);
  }
});

// Update journey
router.put('/:journeyId', auth, rateLimit, async (req, res, next) => {
  try {
    const { journeyId } = req.params;
    const { name, description, configuration, requirements, priority } = req.body;
    
    const journey = await Journey.findOne({
      where: { 
        id: journeyId, 
        userId: req.user.userId 
      }
    });
    
    if (!journey) {
      return res.status(404).json({ error: 'Journey not found' });
    }
    
    if (journey.status !== 'draft') {
      return res.status(400).json({ error: 'Cannot update journey after it has started' });
    }
    
    const updates = {};
    if (name) updates.name = name;
    if (description !== undefined) updates.description = description;
    if (configuration) updates.configuration = configuration;
    if (requirements) updates.requirements = requirements;
    if (priority) updates.priority = priority;
    
    await journey.update(updates);
    
    logger.info(`Journey updated for user ${req.user.userId}`, {
      journeyId,
      updates: Object.keys(updates)
    });
    
    res.json({ success: true, data: journey });
  } catch (error) {
    next(error);
  }
});

// Start journey processing
router.post('/:journeyId/start', auth, rateLimit, async (req, res, next) => {
  try {
    const { journeyId } = req.params;
    
    const journey = await Journey.findOne({
      where: { 
        id: journeyId, 
        userId: req.user.userId 
      }
    });
    
    if (!journey) {
      return res.status(404).json({ error: 'Journey not found' });
    }
    
    if (journey.status !== 'draft') {
      return res.status(400).json({ error: 'Journey has already been started' });
    }
    
    await journey.start();
    
    // TODO: Queue journey for processing
    // This would typically add the journey to a processing queue
    
    logger.info(`Journey started for user ${req.user.userId}`, {
      journeyId,
      name: journey.name
    });
    
    res.json({ success: true, data: journey });
  } catch (error) {
    next(error);
  }
});

// Cancel journey
router.post('/:journeyId/cancel', auth, rateLimit, async (req, res, next) => {
  try {
    const { journeyId } = req.params;
    const { reason } = req.body;
    
    const journey = await Journey.findOne({
      where: { 
        id: journeyId, 
        userId: req.user.userId 
      }
    });
    
    if (!journey) {
      return res.status(404).json({ error: 'Journey not found' });
    }
    
    if (['completed', 'cancelled'].includes(journey.status)) {
      return res.status(400).json({ error: 'Cannot cancel completed or cancelled journey' });
    }
    
    await journey.cancel();
    
    // Cancel any running tasks
    await Task.update(
      { status: 'cancelled' },
      { 
        where: { 
          journeyId,
          status: ['pending', 'running']
        }
      }
    );
    
    logger.info(`Journey cancelled for user ${req.user.userId}`, {
      journeyId,
      reason
    });
    
    res.json({ success: true, data: journey });
  } catch (error) {
    next(error);
  }
});

// Retry failed journey
router.post('/:journeyId/retry', auth, rateLimit, async (req, res, next) => {
  try {
    const { journeyId } = req.params;
    
    const journey = await Journey.findOne({
      where: { 
        id: journeyId, 
        userId: req.user.userId 
      }
    });
    
    if (!journey) {
      return res.status(404).json({ error: 'Journey not found' });
    }
    
    if (!journey.canRetry()) {
      return res.status(400).json({ error: 'Journey cannot be retried' });
    }
    
    await journey.retry();
    
    // Reset failed tasks to pending
    await Task.update(
      { 
        status: 'pending',
        error: null,
        failedAt: null
      },
      { 
        where: { 
          journeyId,
          status: 'failed'
        }
      }
    );
    
    logger.info(`Journey retry initiated for user ${req.user.userId}`, {
      journeyId,
      retryCount: journey.retryCount
    });
    
    res.json({ success: true, data: journey });
  } catch (error) {
    next(error);
  }
});

// Get journey tasks
router.get('/:journeyId/tasks', auth, async (req, res, next) => {
  try {
    const { journeyId } = req.params;
    
    // Verify journey ownership
    const journey = await Journey.findOne({
      where: { 
        id: journeyId, 
        userId: req.user.userId 
      }
    });
    
    if (!journey) {
      return res.status(404).json({ error: 'Journey not found' });
    }
    
    const tasks = await Task.findAll({
      where: { journeyId },
      order: [['order', 'ASC'], ['createdAt', 'ASC']]
    });
    
    res.json({ success: true, data: tasks });
  } catch (error) {
    next(error);
  }
});

// Get journey statistics
router.get('/stats/overview', auth, async (req, res, next) => {
  try {
    const userId = req.user.userId;
    
    const stats = await Promise.all([
      Journey.count({ where: { userId, status: 'completed' } }),
      Journey.count({ where: { userId, status: 'failed' } }),
      Journey.count({ where: { userId, status: ['processing', 'in_progress'] } }),
      Journey.count({ where: { userId, status: 'pending_payment' } }),
      Journey.sum('totalAmount', { where: { userId, status: 'completed' } })
    ]);
    
    const [completed, failed, active, pendingPayment, totalSpent] = stats;
    
    res.json({
      success: true,
      data: {
        completed,
        failed,
        active,
        pendingPayment,
        totalSpent: totalSpent || 0,
        total: completed + failed + active + pendingPayment
      }
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;