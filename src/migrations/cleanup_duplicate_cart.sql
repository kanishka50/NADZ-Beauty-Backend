-- Cleanup duplicate cart table
-- The application uses 'carts' table (with proper structure)
-- The 'cart' table is an old/unused table that should be removed

-- First check if cart table has any data
SELECT 'cart table contents:' as info;
SELECT * FROM cart;

-- Drop the old empty cart table if it exists
-- Note: Only run this if the cart table is empty or not needed
DROP TABLE IF EXISTS cart;

-- Verify only carts and cart_items remain
SELECT 'Remaining cart-related tables:' as info;
SHOW TABLES LIKE '%cart%';
