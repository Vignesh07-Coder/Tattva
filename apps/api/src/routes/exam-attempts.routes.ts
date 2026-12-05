import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { postExamAttempt } from '../controllers/examAttempt.controller';

export const examAttemptsRouter = Router();

examAttemptsRouter.post('/', requireAuth, postExamAttempt);
