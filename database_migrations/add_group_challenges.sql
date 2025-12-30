-- =====================================================
-- ADD GROUP CHALLENGES SUPPORT
-- =====================================================
-- Adds group_id column to challenges table to support
-- group-based challenges (VS and CO-OP modes)
-- =====================================================

-- Add group_id column to challenges table (nullable for individual challenges)
ALTER TABLE challenges ADD COLUMN IF NOT EXISTS group_id UUID REFERENCES groups(id) ON DELETE SET NULL;

-- Create index for efficient group challenge lookups
CREATE INDEX IF NOT EXISTS idx_challenges_group_id ON challenges(group_id);

-- Verify the column was added
SELECT column_name, data_type, is_nullable 
FROM information_schema.columns 
WHERE table_name = 'challenges' AND column_name = 'group_id';

