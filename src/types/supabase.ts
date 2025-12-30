// Database type definitions for Supabase tables

export interface User {
  id: string;
  email: string | null;
  username: string | null;
  avatar_url: string | null;
  height: number | null;
  weight: number | null;
  gender: string | null;
  created_at: string;
}

export interface Exercise {
  id: string;
  name: string;
  slug: string;
  detection_config: any | null;
  created_at: string;
}

export interface Friendship {
  id: string;
  requester_id: string;
  addressee_id: string;
  status: 'pending' | 'accepted' | 'declined';
  created_at: string;
}

export interface Group {
  id: string;
  name: string;
  created_by: string | null;
  created_at: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  joined_at: string;
}

export interface WorkoutSession {
  id: string;
  user_id: string;
  started_at: string;
  completed_at: string | null;
}

export interface WorkoutSet {
  id: string;
  session_id: string;
  exercise_id: string;
  rep_count: number;
  recorded_at: string;
  challenge_id: string | null;
  set_number?: number; // Set number within the session (1, 2, 3, etc.)
}

export interface DailyChallengeSettings {
  id: string;
  user_id: string;
  exercise_id: string;
  target_reps: number;
}

export interface UserStreak {
  id: string;
  user_id: string;
  current_streak: number;
  longest_streak: number;
  last_completed_date: string | null;
}

export interface Challenge {
  id: string;
  created_by: string | null;
  exercise_id: string;
  mode: 'coop' | 'vs';
  target_reps: number | null;
  deadline: string | null;
  start_date: string | null;
  is_recurring: boolean;
  status: 'pending' | 'active' | 'completed' | 'expired' | 'resigned';
  winner_id: string | null;
  resigned_by: string | null;
  resigned_at: string | null;
  end_reason: 'completed' | 'expired' | 'resigned' | 'cancelled' | null;
  group_id: string | null; // For group challenges (null for individual/friend challenges)
  created_at: string;
}

export interface ChallengeExercise {
  id: string;
  challenge_id: string;
  exercise_id: string;
  created_at: string;
}

export interface ChallengeParticipant {
  id: string;
  challenge_id: string;
  user_id: string;
  status: 'pending' | 'accepted' | 'declined';
  resigned: boolean;
  resigned_at: string | null;
  final_result: 'win' | 'loss' | 'draw' | 'resigned' | 'forfeit' | null;
  joined_at: string;
}

export interface UserExerciseStats {
  id: string;
  user_id: string;
  exercise_id: string;
  total_reps: number;
  best_single_set: number;
  best_single_day: number;
  updated_at: string;
}

export interface ChallengeProgress {
  id: string;
  challenge_id: string;
  user_id: string;
  reps_completed: number;
  status: 'in_progress' | 'completed' | 'failed';
  created_at: string;
  updated_at: string;
}

export interface ChallengeHistory {
  id: string;
  challenge_id: string;
  user_id: string;
  exercise_id: string | null;
  challenge_mode: 'coop' | 'vs';
  target_reps: number | null;
  final_reps_completed: number;
  result: 'win' | 'loss' | 'draw' | 'resigned' | 'forfeit';
  opponent_user_id: string | null;
  opponent_final_reps: number | null;
  challenge_start_date: string | null;
  challenge_end_date: string | null;
  end_reason: 'completed' | 'expired' | 'resigned' | 'cancelled' | null;
  created_at: string;
}

export interface UserChallengeStats {
  id: string;
  user_id: string;
  total_challenges: number;
  wins: number;
  losses: number;
  draws: number;
  resignations: number;
  vs_mode_wins: number;
  vs_mode_losses: number;
  coop_mode_wins: number;
  coop_mode_losses: number;
  total_reps_completed: number;
  updated_at: string;
}

export interface Notification {
  id: string;
  user_id: string;
  type: 
    | 'daily_challenge_setup' 
    | 'friend_challenge' 
    | 'group_added' 
    | 'friend_request_accepted' 
    | 'challenge_completed' 
    | 'opponent_progress' 
    | 'group_challenge_created' 
    | 'challenge_deadline' 
    | 'daily_reminder'
    // New achievement types
    | 'new_personal_record'
    | 'new_streak_record'
    | 'social_challenge_win'
    | 'workout_complete'
    | 'weekly_summary'
    | 'streak_warning';
  title: string;
  message: string;
  data: {
    challenge_id?: string;
    friend_id?: string;
    group_id?: string;
    exercise_id?: string;
    exercise_name?: string;
    previous_value?: number;
    new_value?: number;
    achievement_type?: string;
    [key: string]: any;
  } | null;
  read: boolean;
  dismissed: boolean;
  created_at: string;
}

export interface NotificationPreferences {
  id: string;
  user_id: string;
  challenges_enabled: boolean;
  reminders_enabled: boolean;
  achievements_enabled: boolean;
  workout_complete_enabled: boolean;
  weekly_summary_enabled: boolean;
  friend_activity_enabled: boolean;
  morning_reminder_enabled: boolean;
  morning_reminder_time: string; // TIME format 'HH:MM:SS'
  evening_reminder_enabled: boolean;
  evening_reminder_time: string; // TIME format 'HH:MM:SS'
  push_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface UserAchievement {
  id: string;
  user_id: string;
  exercise_id: string | null;
  achievement_type: 'single_set_max' | 'daily_max' | 'longest_streak' | 'challenge_win';
  previous_value: number | null;
  new_value: number;
  context: {
    exercise_name?: string;
    challenge_id?: string;
    opponent_id?: string;
    opponent_name?: string;
    [key: string]: any;
  } | null;
  achieved_at: string;
}

export interface DeviceToken {
  id: string;
  user_id: string;
  token: string;
  platform: 'ios' | 'android';
  device_id: string | null;
  status: 'active' | 'expired' | 'revoked';
  last_used_at: string | null;
  created_at: string;
  updated_at: string;
}

// Database schema type
export interface Database {
  public: {
    Tables: {
      users: {
        Row: User;
        Insert: Omit<User, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<User, 'id' | 'created_at'>>;
      };
      exercises: {
        Row: Exercise;
        Insert: Omit<Exercise, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<Exercise, 'id' | 'created_at'>>;
      };
      friendships: {
        Row: Friendship;
        Insert: Omit<Friendship, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<Friendship, 'id' | 'created_at'>>;
      };
      groups: {
        Row: Group;
        Insert: Omit<Group, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<Group, 'id' | 'created_at'>>;
      };
      group_members: {
        Row: GroupMember;
        Insert: Omit<GroupMember, 'id' | 'joined_at'> & { id?: string };
        Update: Partial<Omit<GroupMember, 'id' | 'joined_at'>>;
      };
      workout_sessions: {
        Row: WorkoutSession;
        Insert: Omit<WorkoutSession, 'id' | 'started_at'> & { id?: string };
        Update: Partial<Omit<WorkoutSession, 'id' | 'started_at'>>;
      };
      workout_sets: {
        Row: WorkoutSet;
        Insert: Omit<WorkoutSet, 'id' | 'recorded_at'> & { id?: string };
        Update: Partial<Omit<WorkoutSet, 'id' | 'recorded_at'>>;
      };
      daily_challenge_settings: {
        Row: DailyChallengeSettings;
        Insert: Omit<DailyChallengeSettings, 'id'> & { id?: string };
        Update: Partial<Omit<DailyChallengeSettings, 'id'>>;
      };
      user_streaks: {
        Row: UserStreak;
        Insert: Omit<UserStreak, 'id'> & { id?: string };
        Update: Partial<Omit<UserStreak, 'id'>>;
      };
      challenges: {
        Row: Challenge;
        Insert: Omit<Challenge, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<Challenge, 'id' | 'created_at'>>;
      };
      challenge_exercises: {
        Row: ChallengeExercise;
        Insert: Omit<ChallengeExercise, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ChallengeExercise, 'id' | 'created_at'>>;
      };
      challenge_participants: {
        Row: ChallengeParticipant;
        Insert: Omit<ChallengeParticipant, 'id' | 'joined_at'> & { id?: string };
        Update: Partial<Omit<ChallengeParticipant, 'id' | 'joined_at'>>;
      };
      challenge_history: {
        Row: ChallengeHistory;
        Insert: Omit<ChallengeHistory, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<ChallengeHistory, 'id' | 'created_at'>>;
      };
      user_challenge_stats: {
        Row: UserChallengeStats;
        Insert: Omit<UserChallengeStats, 'id' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<UserChallengeStats, 'id' | 'updated_at'>>;
      };
      user_exercise_stats: {
        Row: UserExerciseStats;
        Insert: Omit<UserExerciseStats, 'id' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<UserExerciseStats, 'id' | 'updated_at'>>;
      };
      notifications: {
        Row: Notification;
        Insert: Omit<Notification, 'id' | 'created_at'> & { id?: string };
        Update: Partial<Omit<Notification, 'id' | 'created_at'>>;
      };
      notification_preferences: {
        Row: NotificationPreferences;
        Insert: Omit<NotificationPreferences, 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<NotificationPreferences, 'id' | 'created_at' | 'updated_at'>>;
      };
      user_achievements: {
        Row: UserAchievement;
        Insert: Omit<UserAchievement, 'id' | 'achieved_at'> & { id?: string };
        Update: Partial<Omit<UserAchievement, 'id' | 'achieved_at'>>;
      };
      device_tokens: {
        Row: DeviceToken;
        Insert: Omit<DeviceToken, 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<DeviceToken, 'id' | 'created_at' | 'updated_at'>>;
      };
    };
  };
}