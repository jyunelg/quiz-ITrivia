export type UserRole = 'player' | 'admin';
export type AccountStatus = 'active' | 'suspended';
export type DifficultyLevel = 'easy' | 'medium' | 'hard';
export type GameMode = 'single' | 'local_duel' | 'online_duel';
export type FeedbackStatus = 'new' | 'reviewed';
export type RoomStatus = 'waiting' | 'active' | 'finished';

export const DIFFICULTY_QUESTION_COUNTS: Record<DifficultyLevel, number> = {
  easy: 20,
  medium: 10,
  hard: 5,
};

// Synchronized verbatim with firebase-blueprint.json constraints
export const BLUEPRINT_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  SLUG_REGEX: /^[a-z0-9-]+$/,
  DISPLAY_NAME_MIN: 2,
  DISPLAY_NAME_MAX: 80,
  EMAIL_MAX: 254,
  CATEGORY_NAME_MIN: 2,
  CATEGORY_NAME_MAX: 60,
  CATEGORY_DESC_MAX: 240,
  PROMPT_MIN: 8,
  PROMPT_MAX: 400,
  OPTION_MAX: 160,
  EXPLANATION_MAX: 400,
  COMMENT_MAX: 500,
  ADMIN_NOTE_MAX: 300,
} as const;

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  role: UserRole;
  accountStatus: AccountStatus;
  termsAccepted: boolean;
  ageVerified: boolean;
  preferredCategory: string;
  gamesPlayed: number;
  bestScore: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  isActive: boolean;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface Question {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  difficulty: DifficultyLevel;
  categoryId: string;
  categoryName: string;
  explanation: string;
  isActive: boolean;
  createdBy: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface QuizSession {
  id: string;
  userId: string;
  playerName: string;
  mode: GameMode;
  difficulty: DifficultyLevel;
  categoryId: string;
  categoryName: string;
  score: number;
  totalQuestions: number;
  accuracy: number;
  durationSeconds: number;
  playerTwoName: string;
  playerTwoScore: number;
  isPublic: boolean;
  createdAt: unknown;
}

export interface FeedbackRecord {
  id: string;
  userId: string;
  playerName: string;
  rating: number;
  comment: string;
  sessionId: string;
  status: FeedbackStatus;
  adminNote: string;
  createdAt: unknown;
  updatedAt: unknown;
}

export interface MultiplayerRoom {
  id: string;
  hostId: string;
  hostName: string;
  guestId: string;
  guestName: string;
  difficulty: DifficultyLevel;
  categoryId: string;
  categoryName: string;
  status: RoomStatus;
  questionIds: string[];
  currentQuestionIndex: number;
  hostScore: number;
  guestScore: number;
  hostAnswer: number;
  guestAnswer: number;
  createdAt: unknown;
  updatedAt: unknown;
}

export type AppPage = 'play' | 'leaderboard' | 'history' | 'admin';
