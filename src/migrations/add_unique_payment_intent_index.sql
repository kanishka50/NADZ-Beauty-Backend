-- Add unique index on stripe_payment_intent_id to prevent duplicate orders
-- This is a safety measure in case both /place-order and webhook try to create order simultaneously

-- Check if index already exists before creating
-- MySQL will error if we try to create duplicate index

-- Add unique index (allows NULL values, but ensures non-NULL values are unique)
ALTER TABLE orders
ADD UNIQUE INDEX idx_orders_stripe_payment_intent_id (stripe_payment_intent_id);

-- This prevents the race condition where:
-- 1. /place-order checks if order exists (NO)
-- 2. Webhook checks if order exists (NO)
-- 3. Both try to INSERT
-- 4. Second INSERT fails due to unique constraint (GOOD!)
-- 5. Second caller catches error and fetches existing order
