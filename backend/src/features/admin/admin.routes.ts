import { Router } from 'express';
import { authenticate, requireAdmin } from '@/middleware/auth';
import {
  InviteUserSchema,
  UpdateUserSchema,
  ActivityFilterSchema,
} from './admin.schema';
import {
  listUsers,
  inviteUser,
  updateUser,
  disableUser,
  getStorageUsage,
  getDocumentOverview,
  getActivityLog,
  getQueueHealth,
} from './admin.service';

export const adminRouter = Router();

// All admin routes require authentication + ADMIN role
adminRouter.use(authenticate, requireAdmin);

// User Management (§9)
adminRouter.get('/users', async (req, res, next) => {
  try { res.json(await listUsers()); } catch (err) { next(err); }
});

adminRouter.post('/users/invite', async (req, res, next) => {
  try {
    const body = InviteUserSchema.parse(req.body);
    res.status(201).json(await inviteUser(body, req.user!.id));
  } catch (err) { next(err); }
});

adminRouter.patch('/users/:id', async (req, res, next) => {
  try {
    const body = UpdateUserSchema.parse(req.body);
    res.json(await updateUser(req.params.id, body, req.user!.id));
  } catch (err) { next(err); }
});

adminRouter.patch('/users/:id/disable', async (req, res, next) => {
  try { res.json(await disableUser(req.params.id, req.user!.id)); } catch (err) { next(err); }
});

// Storage Usage (§9)
adminRouter.get('/storage-usage', async (req, res, next) => {
  try { res.json(await getStorageUsage()); } catch (err) { next(err); }
});

// Document Overview — recent, quarantined, failed (§9)
adminRouter.get('/documents', async (req, res, next) => {
  try { res.json(await getDocumentOverview()); } catch (err) { next(err); }
});

// Activity Log with filters (§9)
adminRouter.get('/activity', async (req, res, next) => {
  try {
    const filters = ActivityFilterSchema.parse(req.query);
    res.json(await getActivityLog(filters));
  } catch (err) { next(err); }
});

// Queue Health — BullMQ job counts (§9)
adminRouter.get('/queue-health', async (req, res, next) => {
  try { res.json(await getQueueHealth()); } catch (err) { next(err); }
});
