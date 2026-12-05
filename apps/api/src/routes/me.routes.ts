import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { getMe, getMyProfile, patchMyProfile } from '../controllers/me.controller';

export const meRouter = Router();

meRouter.get('/', requireAuth, getMe);
meRouter.get('/profile', requireAuth, getMyProfile);
meRouter.patch('/profile', requireAuth, patchMyProfile);
