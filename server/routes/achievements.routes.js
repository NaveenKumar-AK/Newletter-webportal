import { achievementInputSchema, achievementUpdateSchema } from '../validators/submission.validator.js';
import { createSubItemRouter } from './subItem.routes.js';

export default createSubItemRouter(
  'achievements',
  'Achievement',
  achievementInputSchema,
  achievementUpdateSchema,
);
