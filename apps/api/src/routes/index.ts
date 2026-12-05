import { Router } from 'express';
import { healthRouter } from './health.routes';
import { meRouter } from './me.routes';
import { inquiriesRouter } from './inquiries.routes';
import { questionNodesRouter } from './question-nodes.routes';
import { staminaRouter } from './stamina.routes';
import { voiceRouter } from './voice.routes';
import { sourcesRouter } from './sources.routes';
import { communityRouter } from './community.routes';
import { enrollmentsRouter } from './enrollments.routes';
import { examsRouter } from './exams.routes';
import { examAttemptsRouter } from './exam-attempts.routes';
import { quizzesRouter } from './quizzes.routes';

/**
 * Root router. Product routes mount under /api/v1 (docs/API_CONTRACTS.md);
 * /health stays unversioned.
 */
export const rootRouter = Router();

rootRouter.use('/health', healthRouter);

const v1Router = Router();
v1Router.use('/me', meRouter);
v1Router.use('/inquiries', inquiriesRouter);
v1Router.use('/question-nodes', questionNodesRouter);
v1Router.use('/stamina', staminaRouter);
v1Router.use('/voice', voiceRouter);
v1Router.use('/sources', sourcesRouter);
v1Router.use('/community', communityRouter);
v1Router.use('/enrollments', enrollmentsRouter);
v1Router.use('/exams', examsRouter);
v1Router.use('/exam-attempts', examAttemptsRouter);
v1Router.use('/quizzes', quizzesRouter);

rootRouter.use('/api/v1', v1Router);
