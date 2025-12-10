-- Migration: Create User Achievements Table
-- Tracks all achievement history (personal records, streak records, challenge wins)

CREATE TABLE IF NOT EXISTS user_achievements (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id UUID REFERENCES exercises(id) ON DELETE SET NULL,
  
  -- Achievement type: 'single_set_max', 'daily_max', 'longest_streak', 'challenge_win'
  achievement_type TEXT NOT NULL CHECK (achievement_type IN (
    'single_set_max',    -- New record for most reps in a single set
    'daily_max',         -- New record for most reps in a single day
    'longest_streak',    -- New record for longest daily challenge streak
    'challenge_win'      -- Won a social challenge (VS or CO-OP)
  )),
  
  -- Values
  previous_value INTEGER,    -- Previous record (null if first record)
  new_value INTEGER NOT NULL, -- New record value
  
  -- Additional context (stored as JSONB for flexibility)
  context JSONB,  -- Can store challenge_id, exercise_name, opponent_id, etc.
  
  -- Timestamp
  achieved_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for efficient queries
CREATE INDEX IF NOT EXISTS idx_user_achievements_user_id 
  ON user_achievements(user_id);
CREATE INDEX IF NOT EXISTS idx_user_achievements_type 
  ON user_achievements(achievement_type);
CREATE INDEX IF NOT EXISTS idx_user_achievements_user_type 
  ON user_achievements(user_id, achievement_type);
CREATE INDEX IF NOT EXISTS idx_user_achievements_achieved_at 
  ON user_achievements(achieved_at DESC);

-- Enable RLS
ALTER TABLE user_achievements ENABLE ROW LEVEL SECURITY;

-- RLS Policy: Users can view their own achievements
CREATE POLICY "Users can view their own achievements"
  ON user_achievements FOR SELECT
  USING (auth.uid() = user_id);

-- RLS Policy: Service role can insert achievements (for system-generated)
CREATE POLICY "Service role can insert achievements"
  ON user_achievements FOR INSERT
  WITH CHECK (true);

-- RLS Policy: Service role can manage all achievements
CREATE POLICY "Service role can manage achievements"
  ON user_achievements FOR ALL
  USING (true)
  WITH CHECK (true);

-- View to get user's best records per exercise
CREATE OR REPLACE VIEW user_best_records AS
SELECT 
  user_id,
  exercise_id,
  achievement_type,
  MAX(new_value) as best_value,
  MAX(achieved_at) as last_achieved_at
FROM user_achievements
WHERE achievement_type IN ('single_set_max', 'daily_max')
GROUP BY user_id, exercise_id, achievement_type;

-- View to get user's overall achievement summary
CREATE OR REPLACE VIEW user_achievement_summary AS
SELECT 
  user_id,
  COUNT(*) FILTER (WHERE achievement_type = 'single_set_max') as single_set_records,
  COUNT(*) FILTER (WHERE achievement_type = 'daily_max') as daily_max_records,
  COUNT(*) FILTER (WHERE achievement_type = 'longest_streak') as streak_records,
  COUNT(*) FILTER (WHERE achievement_type = 'challenge_win') as challenge_wins,
  COUNT(*) as total_achievements,
  MAX(achieved_at) as last_achievement_at
FROM user_achievements
GROUP BY user_id;

