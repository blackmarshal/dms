import { Router } from 'express';
import { authenticate } from '@/middleware/auth';
import { SearchQuerySchema } from './search.schema';
import { searchDocuments } from './search.service';

export const searchRouter = Router();

// GET /search?q=&folderId=&mimeType=&ownerId=&from=&to=&cursor=&limit=
searchRouter.get('/', authenticate, async (req, res, next) => {
  try {
    const query = SearchQuerySchema.parse(req.query);
    const results = await searchDocuments(query, req.user!.id, req.user!.role);
    res.json(results);
  } catch (err) {
    next(err);
  }
});
