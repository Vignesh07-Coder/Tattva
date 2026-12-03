import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { getExams } from '../controllers/exam.controller';

export const examsRouter = Router();

examsRouter.get('/', requireAuth, getExams);
