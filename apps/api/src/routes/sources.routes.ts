import { Router } from 'express';
import { listSourcesResponseSchema } from '@tattva/contracts';
import { listCuratedSources } from '../repositories/learningSourceRepository';

export const sourcesRouter = Router();

sourcesRouter.get('/', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : undefined;
  const payload = listSourcesResponseSchema.parse({
    data: listCuratedSources(category),
  });
  res.status(200).json(payload);
});
