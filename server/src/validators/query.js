import { z } from 'zod';

const MAX_PAGE_SIZE = 100;

export const paginationQuerySchema = z.object({
  page: z.coerce
    .number('Use a page number.')
    .int('Use a whole page number.')
    .min(1, 'Pages start at 1.')
    .default(1),
  limit: z.coerce
    .number('Use a page size.')
    .int('Use a whole page size.')
    .min(1, `Use a page size from 1 to ${MAX_PAGE_SIZE}.`)
    .max(MAX_PAGE_SIZE, `Use a page size from 1 to ${MAX_PAGE_SIZE}.`)
    .default(20),
});
