import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { getEnrollments, postEnrollment } from '../controllers/enrollment.controller';

export const enrollmentsRouter = Router();

enrollmentsRouter.get('/', requireAuth, getEnrollments);
enrollmentsRouter.post('/', requireAuth, postEnrollment);
