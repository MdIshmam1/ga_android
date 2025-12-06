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
  status: 'pending' | 'active' | 'completed' | 'expired';
  winner_id: string | null;
  created_at: string;
}

export interface ChallengeParticipant {
  id: string;
  challenge_id: string;
  user_id: string;
  status: 'pending' | 'accepted' | 'declined';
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
      challenge_participants: {
        Row: ChallengeParticipant;
        Insert: Omit<ChallengeParticipant, 'id' | 'joined_at'> & { id?: string };
        Update: Partial<Omit<ChallengeParticipant, 'id' | 'joined_at'>>;
      };
      user_exercise_stats: {
        Row: UserExerciseStats;
        Insert: Omit<UserExerciseStats, 'id' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<UserExerciseStats, 'id' | 'updated_at'>>;
      };
    };
  };
}