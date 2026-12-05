import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { getQuiz, getQuizzes } from '../controllers/quiz.controller';

export const quizzesRouter = Router();

quizzesRouter.get('/', requireAuth, getQuizzes);
quizzesRouter.get('/:quizId', requireAuth, getQuiz);
