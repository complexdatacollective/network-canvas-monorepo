import { describe, expectTypeOf, it } from 'vitest';

import type * as Core from '@codaco/protocol-builder-core/review/contract';
import type * as Service from '@codaco/protocol-review-worker/contract';

describe('the shapes of a review', () => {
  it('are the ones that the review service sends', () => {
    expectTypeOf<Core.ReviewResult>().toEqualTypeOf<Service.ReviewResult>();
    expectTypeOf<Core.Finding>().toEqualTypeOf<Service.Finding>();
    expectTypeOf<Core.FixOperation>().toEqualTypeOf<Service.FixOperation>();
    expectTypeOf<Core.ReviewErrorCode>().toEqualTypeOf<Service.ReviewErrorCode>();
    expectTypeOf<Core.ReviewProvider>().toEqualTypeOf<Service.ReviewProvider>();
    expectTypeOf<Core.ProviderAvailability>().toEqualTypeOf<Service.ProviderAvailability>();
  });
});
