-- Inventory Management Tables
-- Run this migration to add inventory tracking capabilities

-- Table: inventory_movements
-- Tracks all stock changes (orders, returns, adjustments, damage, etc.)
CREATE TABLE IF NOT EXISTS inventory_movements (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    variant_id BIGINT UNSIGNED NOT NULL,
    movement_type ENUM('order', 'order_cancel', 'adjustment', 'damage', 'restock', 'return', 'correction') NOT NULL,
    quantity_change INT NOT NULL COMMENT 'Positive for additions, negative for deductions',
    quantity_before INT NOT NULL,
    quantity_after INT NOT NULL,
    reference_type VARCHAR(50) NULL COMMENT 'order, adjustment, etc.',
    reference_id BIGINT UNSIGNED NULL COMMENT 'ID of the related record',
    reason TEXT NULL,
    notes TEXT NULL,
    admin_id BIGINT UNSIGNED NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
    FOREIGN KEY (admin_id) REFERENCES users(id) ON DELETE SET NULL,

    INDEX idx_variant_id (variant_id),
    INDEX idx_movement_type (movement_type),
    INDEX idx_reference (reference_type, reference_id),
    INDEX idx_created_at (created_at),
    INDEX idx_admin_id (admin_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: inventory_adjustments
-- Formal adjustment records with approval workflow
CREATE TABLE IF NOT EXISTS inventory_adjustments (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    adjustment_number VARCHAR(50) NOT NULL UNIQUE,
    variant_id BIGINT UNSIGNED NOT NULL,
    adjustment_type ENUM('recount', 'damage', 'loss', 'found', 'expired', 'other') NOT NULL,
    quantity_before INT NOT NULL,
    quantity_after INT NOT NULL,
    quantity_change INT NOT NULL,
    reason TEXT NOT NULL,
    notes TEXT NULL,
    status ENUM('pending', 'approved', 'rejected') DEFAULT 'approved',
    created_by BIGINT UNSIGNED NOT NULL,
    approved_by BIGINT UNSIGNED NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    approved_at TIMESTAMP NULL,

    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,

    INDEX idx_variant_id (variant_id),
    INDEX idx_adjustment_type (adjustment_type),
    INDEX idx_status (status),
    INDEX idx_created_at (created_at),
    INDEX idx_created_by (created_by)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Table: stock_alerts
-- Track low stock notifications sent
CREATE TABLE IF NOT EXISTS stock_alerts (
    id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    variant_id BIGINT UNSIGNED NOT NULL,
    alert_type ENUM('low_stock', 'out_of_stock', 'back_in_stock') NOT NULL,
    stock_quantity INT NOT NULL,
    threshold INT NOT NULL,
    notified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    acknowledged_at TIMESTAMP NULL,
    acknowledged_by BIGINT UNSIGNED NULL,

    FOREIGN KEY (variant_id) REFERENCES product_variants(id) ON DELETE CASCADE,
    FOREIGN KEY (acknowledged_by) REFERENCES users(id) ON DELETE SET NULL,

    INDEX idx_variant_id (variant_id),
    INDEX idx_alert_type (alert_type),
    INDEX idx_notified_at (notified_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Add last_restocked_at column to product_variants if not exists
SET @dbname = DATABASE();
SET @tablename = 'product_variants';
SET @columnname = 'last_restocked_at';
SET @preparedStatement = (SELECT IF(
  (SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
   WHERE TABLE_SCHEMA = @dbname AND TABLE_NAME = @tablename AND COLUMN_NAME = @columnname) > 0,
  'SELECT 1',
  'ALTER TABLE product_variants ADD COLUMN last_restocked_at TIMESTAMP NULL'
));
PREPARE alterIfNotExists FROM @preparedStatement;
EXECUTE alterIfNotExists;
DEALLOCATE PREPARE alterIfNotExists;
