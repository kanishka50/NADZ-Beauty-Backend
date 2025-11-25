-- Add 'restock' to inventory_adjustments adjustment_type enum
-- Run this migration to add restock option for purchase/restock tracking

ALTER TABLE inventory_adjustments
MODIFY COLUMN adjustment_type ENUM('recount', 'damage', 'loss', 'found', 'expired', 'restock', 'other') NOT NULL;
