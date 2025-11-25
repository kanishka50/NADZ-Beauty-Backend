-- Create wishlist table
-- Wishlist is user-specific (requires login)

CREATE TABLE IF NOT EXISTS wishlists (
  id BIGINT UNSIGNED PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT UNSIGNED NOT NULL,
  product_id BIGINT UNSIGNED NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

  -- Foreign keys
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,

  -- Ensure one product per user in wishlist
  UNIQUE KEY unique_user_product (user_id, product_id),

  -- Indexes
  INDEX idx_user_id (user_id),
  INDEX idx_product_id (product_id)
);

-- Verify table was created
DESCRIBE wishlists;
