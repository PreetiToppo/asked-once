# Question examples

| Instead of | Ask | Options |
|---|---|---|
| "How should refunds work?" | "For partial refunds in JPY (no minor unit), round half up or always round down?" | Round half up \| Always round down \| Use the payment provider's rounding |
| "Is this in scope?" | "Does PAY-142 include refunds to expired cards, or only active ones?" | Active cards only \| Include expired cards (fallback to store credit) |
| "What should the error say?" | "When a refund exceeds the original charge, should the API return 422 with code REFUND_EXCEEDS_CHARGE or silently cap the amount?" | 422 with error code \| Cap the amount and log a warning |
| "Which DB?" | "Should the refund audit log go in the existing `payments_audit` table or a new `refund_events` table?" | Reuse payments_audit \| New refund_events table |
| "Can I deploy?" | "Is it OK to ship this behind the `refunds_v2` feature flag before the Dec 20 freeze, defaulting to off?" | Yes, flag off by default \| No, wait until after the freeze |
| "Do we store emails?" | "Can we keep the customer's email on refund records for 7 years, or must it follow the 30-day PII retention policy?" | 7 years \| 30-day policy \| Store a hash only |

## Good defaults

A recommended default should be the safest choice that is easy to reverse: feature flag off, stricter validation,
no data deletion, no external notification, existing table over new schema.
