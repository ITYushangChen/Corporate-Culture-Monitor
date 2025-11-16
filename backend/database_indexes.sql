-- Database Indexes for Performance Optimization
-- Run this script in Supabase SQL Editor to improve query performance

-- ============================================
-- Single Column Indexes
-- ============================================

-- Date index (most critical for date range queries)
CREATE INDEX IF NOT EXISTS idx_cb_date ON cb(date);

-- Theme indexes (frequently used in filters)
CREATE INDEX IF NOT EXISTS idx_cb_base_theme ON cb(base_theme);
CREATE INDEX IF NOT EXISTS idx_cb_sub_theme ON cb(sub_theme);

-- Dimension indexes (for source/language filtering)
CREATE INDEX IF NOT EXISTS idx_cb_source ON cb(source);
CREATE INDEX IF NOT EXISTS idx_cb_language ON cb(language);

-- Sentiment index (for sentiment-based queries)
CREATE INDEX IF NOT EXISTS idx_cb_sentiment ON cb(sentiment);

-- Likes index (for likes-based calculations)
CREATE INDEX IF NOT EXISTS idx_cb_likes ON cb(likes);

-- ============================================
-- Composite Indexes (for common query patterns)
-- ============================================

-- Date + base_theme (most common pattern: date range + theme filter)
CREATE INDEX IF NOT EXISTS idx_cb_date_base_theme ON cb(date, base_theme);

-- Date + sub_theme
CREATE INDEX IF NOT EXISTS idx_cb_date_sub_theme ON cb(date, sub_theme);

-- Date + source (for dimension-based queries with date range)
CREATE INDEX IF NOT EXISTS idx_cb_date_source ON cb(date, source);

-- Date + language
CREATE INDEX IF NOT EXISTS idx_cb_date_language ON cb(date, language);

-- base_theme + sentiment (for theme sentiment analysis)
CREATE INDEX IF NOT EXISTS idx_cb_base_theme_sentiment ON cb(base_theme, sentiment);

-- sub_theme + sentiment
CREATE INDEX IF NOT EXISTS idx_cb_sub_theme_sentiment ON cb(sub_theme, sentiment);

-- ============================================
-- Partial Indexes (for filtered queries)
-- ============================================

-- Index excluding 'others' and 'stock_market' (most queries exclude these)
CREATE INDEX IF NOT EXISTS idx_cb_date_filtered 
ON cb(date) 
WHERE base_theme NOT IN ('others', 'stock_market') 
  AND sub_theme != 'others';

-- Index for date range queries with filtered themes
CREATE INDEX IF NOT EXISTS idx_cb_date_base_theme_filtered 
ON cb(date, base_theme) 
WHERE base_theme NOT IN ('others', 'stock_market') 
  AND sub_theme != 'others';

-- ============================================
-- Analyze tables to update statistics
-- ============================================

-- Update table statistics for query planner
ANALYZE cb;

-- ============================================
-- Check index usage (run after creating indexes)
-- ============================================

-- View all indexes on cb table
-- SELECT indexname, indexdef 
-- FROM pg_indexes 
-- WHERE tablename = 'cb';

-- Check index sizes
-- SELECT 
--   schemaname,
--   tablename,
--   indexname,
--   pg_size_pretty(pg_relation_size(indexrelid)) AS index_size
-- FROM pg_stat_user_indexes
-- WHERE tablename = 'cb'
-- ORDER BY pg_relation_size(indexrelid) DESC;

