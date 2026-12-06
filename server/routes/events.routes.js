import { eventInputSchema } from '../validators/submission.validator.js';
import { createSubItemRouter } from './subItem.routes.js';

export default createSubItemRouter('events', 'Event', eventInputSchema);
