-- Migration: Add Challenge Resignation and History System
-- This migration adds resignation functionality and permanent challenge history tracking

-- Step 1: Add resignation fields to challenges table
ALTER TABLE challenges
ADD COLUMN IF NOT EXISTS resigned_by UUID REFERENCES users(id),
ADD COLUMN IF NOT EXISTS resigned_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS end_reason TEXT CHECK (end_reason IN ('completed', 'expired', 'resigned', 'cancelled'));

-- Update status enum to include 'resigned'
-- Note: PostgreSQL doesn't support ALTER TYPE easily, so we'll use TEXT with CHECK constraint
-- If status was already an enum, we may need to recreate it
DO $$ 
BEGIN
  -- Check if status column exists and update constraint
  IF EXISTS (
    SELECT 1 FROM information_schema.columns 
    WHERE table_name = 'challenges' AND column_name = 'status'
  ) THEN
    -- Drop existing constraint if it exists
    ALTER TABLE challenges DROP CONSTRAINT IF EXISTS challenges_status_check;
    -- Add new constraint with 'resigned' option
    ALTER TABLE challenges ADD CONSTRAINT challenges_status_check 
      CHECK (status IN ('pending', 'active', 'completed', 'expired', 'resigned'));
  END IF;
END $$;

-- Step 2: Add resignation fields to challenge_participants table
ALTER TABLE challenge_participants
ADD COLUMN IF NOT EXISTS resigned BOOLEAN DEFAULT FALSE,
ADD COLUMN IF NOT EXISTS resigned_at TIMESTAMPTZ,
ADD COLUMN IF NOT EXISTS final_result TEXT CHECK (final_result IN ('win', 'loss', 'draw', 'resigned', 'forfeit'));

-- Step 3: Create challenge_history table
CREATE TABLE IF NOT EXISTS challenge_history (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  challenge_id UUID NOT NULL REFERENCES challenges(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  exercise_id UUID REFERENCES exercises(id) ON DELETE SET NULL,
  challenge_mode TEXT NOT NULL CHECK (challenge_mode IN ('coop', 'vs')),
  target_reps INTEGER,
  final_reps_completed INTEGER DEFAULT 0,
  result TEXT NOT NULL CHECK (result IN ('win', 'loss', 'draw', 'resigned', 'forfeit')),
  opponent_user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  opponent_final_reps INTEGER,
  challenge_start_date TIMESTAMPTZ,
  challenge_end_date TIMESTAMPTZ,
  end_reason TEXT CHECK (end_reason IN ('completed', 'expired', 'resigned', 'cancelled')),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create indexes for challenge_history
CREATE INDEX IF NOT EXISTS idx_challenge_history_user_id ON challenge_history(user_id);
CREATE INDEX IF NOT EXISTS idx_challenge_history_challenge_id ON challenge_history(challenge_id);
CREATE INDEX IF NOT EXISTS idx_challenge_history_exercise_id ON challenge_history(exercise_id);
CREATE INDEX IF NOT EXISTS idx_challenge_history_created_at ON challenge_history(created_at DESC);

-- Step 4: Create user_challenge_stats table
CREATE TABLE IF NOT EXISTS user_challenge_stats (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  total_challenges INTEGER DEFAULT 0,
  wins INTEGER DEFAULT 0,
  losses INTEGER DEFAULT 0,
  draws INTEGER DEFAULT 0,
  resignations INTEGER DEFAULT 0,
  vs_mode_wins INTEGER DEFAULT 0,
  vs_mode_losses INTEGER DEFAULT 0,
  coop_mode_wins INTEGER DEFAULT 0,
  coop_mode_losses INTEGER DEFAULT 0,
  total_reps_completed INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for user_challenge_stats
CREATE INDEX IF NOT EXISTS idx_user_challenge_stats_user_id ON user_challenge_stats(user_id);

-- Step 5: Create function to update user challenge stats
CREATE OR REPLACE FUNCTION update_user_challenge_stats()
RETURNS TRIGGER AS $$
BEGIN
  -- Insert or update stats for the user
  INSERT INTO user_challenge_stats (user_id, total_challenges, wins, losses, draws, resignations, 
                                    vs_mode_wins, vs_mode_losses, coop_mode_wins, coop_mode_losses, 
                                    total_reps_completed, updated_at)
  VALUES (
    NEW.user_id,
    1,
    CASE WHEN NEW.result = 'win' THEN 1 ELSE 0 END,
    CASE WHEN NEW.result = 'loss' THEN 1 ELSE 0 END,
    CASE WHEN NEW.result = 'draw' THEN 1 ELSE 0 END,
    CASE WHEN NEW.result = 'resigned' THEN 1 ELSE 0 END,
    CASE WHEN NEW.challenge_mode = 'vs' AND NEW.result = 'win' THEN 1 ELSE 0 END,
    CASE WHEN NEW.challenge_mode = 'vs' AND NEW.result = 'loss' THEN 1 ELSE 0 END,
    CASE WHEN NEW.challenge_mode = 'coop' AND NEW.result = 'win' THEN 1 ELSE 0 END,
    CASE WHEN NEW.challenge_mode = 'coop' AND NEW.result = 'loss' THEN 1 ELSE 0 END,
    COALESCE(NEW.final_reps_completed, 0),
    NOW()
  )
  ON CONFLICT (user_id) DO UPDATE SET
    total_challenges = user_challenge_stats.total_challenges + 1,
    wins = user_challenge_stats.wins + CASE WHEN NEW.result = 'win' THEN 1 ELSE 0 END,
    losses = user_challenge_stats.losses + CASE WHEN NEW.result = 'loss' THEN 1 ELSE 0 END,
    draws = user_challenge_stats.draws + CASE WHEN NEW.result = 'draw' THEN 1 ELSE 0 END,
    resignations = user_challenge_stats.resignations + CASE WHEN NEW.result = 'resigned' THEN 1 ELSE 0 END,
    vs_mode_wins = user_challenge_stats.vs_mode_wins + CASE WHEN NEW.challenge_mode = 'vs' AND NEW.result = 'win' THEN 1 ELSE 0 END,
    vs_mode_losses = user_challenge_stats.vs_mode_losses + CASE WHEN NEW.challenge_mode = 'vs' AND NEW.result = 'loss' THEN 1 ELSE 0 END,
    coop_mode_wins = user_challenge_stats.coop_mode_wins + CASE WHEN NEW.challenge_mode = 'coop' AND NEW.result = 'win' THEN 1 ELSE 0 END,
    coop_mode_losses = user_challenge_stats.coop_mode_losses + CASE WHEN NEW.challenge_mode = 'coop' AND NEW.result = 'loss' THEN 1 ELSE 0 END,
    total_reps_completed = user_challenge_stats.total_reps_completed + COALESCE(NEW.final_reps_completed, 0),
    updated_at = NOW();
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger to auto-update stats when history record is created
DROP TRIGGER IF EXISTS trigger_update_user_challenge_stats ON challenge_history;
CREATE TRIGGER trigger_update_user_challenge_stats
  AFTER INSERT ON challenge_history
  FOR EACH ROW
  EXECUTE FUNCTION update_user_challenge_stats();

-- Step 6: Add RLS policies for new tables
ALTER TABLE challenge_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_challenge_stats ENABLE ROW LEVEL SECURITY;

-- RLS policy for challenge_history: Users can view their own history
CREATE POLICY "Users can view their own challenge history"
  ON challenge_history FOR SELECT
  USING (auth.uid() = user_id);

-- RLS policy for user_challenge_stats: Users can view their own stats
CREATE POLICY "Users can view their own challenge stats"
  ON user_challenge_stats FOR SELECT
  USING (auth.uid() = user_id);

-- RLS policy for user_challenge_stats: Service role can insert/update (for triggers)
CREATE POLICY "Service role can manage challenge stats"
  ON user_challenge_stats FOR ALL
  USING (true)
  WITH CHECK (true);

