import { SEED_CATEGORIES, SEED_QUESTIONS } from '../data/seedQuestions';
import {
  AccountStatus,
  Category,
  DifficultyLevel,
  FeedbackRecord,
  FeedbackStatus,
  GameMode,
  Question,
  QuizSession,
  UserProfile,
  UserRole,
} from '../types/itrivia';

const STORAGE_KEYS = {
  USERS: 'itrivia_demo_users_v1',
  CATEGORIES: 'itrivia_demo_categories_v1',
  QUESTIONS: 'itrivia_demo_questions_v1',
  SESSIONS: 'itrivia_demo_sessions_v1',
  FEEDBACK: 'itrivia_demo_feedback_v1',
  ACTIVE_DEMO_ROLE: 'itrivia_demo_active_role_v1',
} as const;

export type DemoAccountType = 'player' | 'admin';

export const DEMO_CREDENTIALS: Record<
  DemoAccountType,
  { uid: string; email: string; displayName: string; passwordHint: string; role: UserRole }
> = {
  player: {
    uid: 'demo-player-01',
    email: 'demo.player@quizitrivia.app',
    displayName: 'Demo Player',
    passwordHint: 'DemoPlayer2026!',
    role: 'player',
  },
  admin: {
    uid: 'demo-admin-01',
    email: 'demo.admin@quizitrivia.app',
    displayName: 'Demo Admin',
    passwordHint: 'DemoAdmin2026!',
    role: 'admin',
  },
};

function readStore<T>(key: string, fallback: () => T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) {
      const initial = fallback();
      localStorage.setItem(key, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(raw) as T;
  } catch {
    return fallback();
  }
}

function writeStore<T>(key: string, value: T): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors
  }
}

function makeInitialUsers(): UserProfile[] {
  const now = new Date().toISOString();
  return [
    {
      uid: DEMO_CREDENTIALS.player.uid,
      displayName: DEMO_CREDENTIALS.player.displayName,
      email: DEMO_CREDENTIALS.player.email,
      role: 'player',
      accountStatus: 'active',
      termsAccepted: true,
      ageVerified: true,
      preferredCategory: 'Networking & Protocols',
      gamesPlayed: 2,
      bestScore: 85,
      createdAt: now,
      updatedAt: now,
    },
    {
      uid: DEMO_CREDENTIALS.admin.uid,
      displayName: DEMO_CREDENTIALS.admin.displayName,
      email: DEMO_CREDENTIALS.admin.email,
      role: 'admin',
      accountStatus: 'active',
      termsAccepted: true,
      ageVerified: true,
      preferredCategory: 'All Categories',
      gamesPlayed: 1,
      bestScore: 100,
      createdAt: now,
      updatedAt: now,
    },
    {
      uid: 'demo-player-02',
      displayName: 'Maya Chen',
      email: 'maya.chen@example.edu',
      role: 'player',
      accountStatus: 'active',
      termsAccepted: true,
      ageVerified: true,
      preferredCategory: 'Cybersecurity',
      gamesPlayed: 3,
      bestScore: 90,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

function makeInitialCategories(): Category[] {
  const now = new Date().toISOString();
  return SEED_CATEGORIES.map((c) => ({
    ...c,
    isActive: true,
    createdBy: DEMO_CREDENTIALS.admin.uid,
    createdAt: now,
    updatedAt: now,
  }));
}

function makeInitialQuestions(): Question[] {
  const now = new Date().toISOString();
  return SEED_QUESTIONS.map((q) => ({
    ...q,
    isActive: true,
    createdBy: DEMO_CREDENTIALS.admin.uid,
    createdAt: now,
    updatedAt: now,
  }));
}

function makeInitialSessions(): QuizSession[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo_sess_1',
      userId: 'demo-player-02',
      playerName: 'Maya Chen',
      mode: 'single',
      difficulty: 'medium',
      categoryId: 'cat-cybersecurity',
      categoryName: 'Cybersecurity',
      score: 9,
      totalQuestions: 10,
      accuracy: 90,
      durationSeconds: 74,
      playerTwoName: '',
      playerTwoScore: 0,
      isPublic: true,
      createdAt: now,
    },
    {
      id: 'demo_sess_2',
      userId: DEMO_CREDENTIALS.player.uid,
      playerName: DEMO_CREDENTIALS.player.displayName,
      mode: 'single',
      difficulty: 'easy',
      categoryId: 'all',
      categoryName: 'All Categories',
      score: 17,
      totalQuestions: 20,
      accuracy: 85,
      durationSeconds: 112,
      playerTwoName: '',
      playerTwoScore: 0,
      isPublic: true,
      createdAt: now,
    },
    {
      id: 'demo_sess_3',
      userId: DEMO_CREDENTIALS.admin.uid,
      playerName: DEMO_CREDENTIALS.admin.displayName,
      mode: 'single',
      difficulty: 'hard',
      categoryId: 'cat-networking',
      categoryName: 'Networking & Protocols',
      score: 5,
      totalQuestions: 5,
      accuracy: 100,
      durationSeconds: 42,
      playerTwoName: '',
      playerTwoScore: 0,
      isPublic: true,
      createdAt: now,
    },
  ];
}

function makeInitialFeedback(): FeedbackRecord[] {
  const now = new Date().toISOString();
  return [
    {
      id: 'demo_fb_1',
      userId: DEMO_CREDENTIALS.player.uid,
      playerName: DEMO_CREDENTIALS.player.displayName,
      rating: 5,
      comment: 'Great mix of networking and cybersecurity questions!',
      sessionId: 'demo_sess_2',
      status: 'reviewed',
      adminNote: 'Thank you for playing Quiz ITrivia.',
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 'demo_fb_2',
      userId: 'demo-player-02',
      playerName: 'Maya Chen',
      rating: 4,
      comment: 'Hard mode 5-question sprint is fun to replay.',
      sessionId: 'demo_sess_1',
      status: 'new',
      adminNote: '',
      createdAt: now,
      updatedAt: now,
    },
  ];
}

export function getStoredDemoRole(): DemoAccountType | null {
  try {
    const val = localStorage.getItem(STORAGE_KEYS.ACTIVE_DEMO_ROLE);
    if (val === 'player' || val === 'admin') return val;
    return null;
  } catch {
    return null;
  }
}

export function setStoredDemoRole(role: DemoAccountType | null): void {
  try {
    if (!role) {
      localStorage.removeItem(STORAGE_KEYS.ACTIVE_DEMO_ROLE);
    } else {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_DEMO_ROLE, role);
    }
  } catch {
    // Ignore
  }
}

export function getDemoState(activeRole: DemoAccountType) {
  const users = readStore<UserProfile[]>(STORAGE_KEYS.USERS, makeInitialUsers);
  const categories = readStore<Category[]>(STORAGE_KEYS.CATEGORIES, makeInitialCategories);
  const questions = readStore<Question[]>(STORAGE_KEYS.QUESTIONS, makeInitialQuestions);
  const sessions = readStore<QuizSession[]>(STORAGE_KEYS.SESSIONS, makeInitialSessions);
  const feedback = readStore<FeedbackRecord[]>(STORAGE_KEYS.FEEDBACK, makeInitialFeedback);

  const targetUid = DEMO_CREDENTIALS[activeRole].uid;
  const profile = users.find((u) => u.uid === targetUid) || users[0];

  return {
    profile,
    users,
    categories,
    questions,
    sessions,
    feedback,
  };
}

export function demoUpdateOwnProfile(
  uid: string,
  updates: { displayName?: string; preferredCategory?: string; gamesPlayed?: number; bestScore?: number }
): void {
  const users = readStore<UserProfile[]>(STORAGE_KEYS.USERS, makeInitialUsers);
  const now = new Date().toISOString();
  const next = users.map((u) =>
    u.uid === uid
      ? {
          ...u,
          ...(updates.displayName !== undefined ? { displayName: updates.displayName.trim() } : {}),
          ...(updates.preferredCategory !== undefined
            ? { preferredCategory: updates.preferredCategory }
            : {}),
          ...(updates.gamesPlayed !== undefined ? { gamesPlayed: updates.gamesPlayed } : {}),
          ...(updates.bestScore !== undefined ? { bestScore: updates.bestScore } : {}),
          updatedAt: now,
        }
      : u
  );
  writeStore(STORAGE_KEYS.USERS, next);
}

export function demoAdminUpdateUser(params: {
  uid: string;
  displayName: string;
  role: UserRole;
  accountStatus: AccountStatus;
}): void {
  const users = readStore<UserProfile[]>(STORAGE_KEYS.USERS, makeInitialUsers);
  const now = new Date().toISOString();
  const next = users.map((u) =>
    u.uid === params.uid
      ? {
          ...u,
          displayName: params.displayName.trim() || u.displayName,
          role: params.role,
          accountStatus: params.accountStatus,
          updatedAt: now,
        }
      : u
  );
  writeStore(STORAGE_KEYS.USERS, next);
}

export function demoSaveSession(params: {
  userId: string;
  playerName: string;
  mode: GameMode;
  difficulty: DifficultyLevel;
  categoryId: string;
  categoryName: string;
  score: number;
  totalQuestions: number;
  durationSeconds: number;
  playerTwoName?: string;
  playerTwoScore?: number;
}): string {
  const sessions = readStore<QuizSession[]>(STORAGE_KEYS.SESSIONS, makeInitialSessions);
  const id = `demo_sess_${Date.now()}`;
  const accuracy =
    params.totalQuestions > 0 ? Math.round((params.score / params.totalQuestions) * 100) : 0;
  const entry: QuizSession = {
    id,
    userId: params.userId,
    playerName: params.playerName,
    mode: params.mode,
    difficulty: params.difficulty,
    categoryId: params.categoryId,
    categoryName: params.categoryName,
    score: params.score,
    totalQuestions: params.totalQuestions,
    accuracy,
    durationSeconds: params.durationSeconds,
    playerTwoName: params.playerTwoName || '',
    playerTwoScore: params.playerTwoScore || 0,
    isPublic: true,
    createdAt: new Date().toISOString(),
  };
  writeStore(STORAGE_KEYS.SESSIONS, [entry, ...sessions]);

  const users = readStore<UserProfile[]>(STORAGE_KEYS.USERS, makeInitialUsers);
  const current = users.find((u) => u.uid === params.userId);
  if (current) {
    demoUpdateOwnProfile(params.userId, {
      gamesPlayed: (current.gamesPlayed || 0) + 1,
      bestScore: Math.max(current.bestScore || 0, accuracy),
    });
  }
  return id;
}

export function demoDeleteSession(id: string): void {
  const sessions = readStore<QuizSession[]>(STORAGE_KEYS.SESSIONS, makeInitialSessions);
  writeStore(
    STORAGE_KEYS.SESSIONS,
    sessions.filter((s) => s.id !== id)
  );
}

export function demoSaveFeedback(params: {
  userId: string;
  playerName: string;
  rating: number;
  comment: string;
  sessionId: string;
}): string {
  const items = readStore<FeedbackRecord[]>(STORAGE_KEYS.FEEDBACK, makeInitialFeedback);
  const id = `demo_fb_${Date.now()}`;
  const now = new Date().toISOString();
  const entry: FeedbackRecord = {
    id,
    userId: params.userId,
    playerName: params.playerName,
    rating: params.rating,
    comment: params.comment.trim(),
    sessionId: params.sessionId,
    status: 'new',
    adminNote: '',
    createdAt: now,
    updatedAt: now,
  };
  writeStore(STORAGE_KEYS.FEEDBACK, [entry, ...items]);
  return id;
}

export function demoUpdateOwnFeedback(id: string, rating: number, comment: string): void {
  const items = readStore<FeedbackRecord[]>(STORAGE_KEYS.FEEDBACK, makeInitialFeedback);
  const now = new Date().toISOString();
  writeStore(
    STORAGE_KEYS.FEEDBACK,
    items.map((f) =>
      f.id === id ? { ...f, rating, comment: comment.trim(), updatedAt: now } : f
    )
  );
}

export function demoAdminReviewFeedback(
  id: string,
  status: FeedbackStatus,
  adminNote: string
): void {
  const items = readStore<FeedbackRecord[]>(STORAGE_KEYS.FEEDBACK, makeInitialFeedback);
  const now = new Date().toISOString();
  writeStore(
    STORAGE_KEYS.FEEDBACK,
    items.map((f) =>
      f.id === id ? { ...f, status, adminNote: adminNote.trim(), updatedAt: now } : f
    )
  );
}

export function demoCreateCategory(name: string, description: string, createdBy: string): void {
  const items = readStore<Category[]>(STORAGE_KEYS.CATEGORIES, makeInitialCategories);
  const now = new Date().toISOString();
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || `cat-${Date.now()}`;
  const entry: Category = {
    id: `demo_cat_${Date.now()}`,
    name: name.trim(),
    slug,
    description: description.trim(),
    isActive: true,
    createdBy,
    createdAt: now,
    updatedAt: now,
  };
  writeStore(STORAGE_KEYS.CATEGORIES, [...items, entry]);
}

export function demoUpdateCategory(id: string, name: string, description: string, isActive: boolean): void {
  const items = readStore<Category[]>(STORAGE_KEYS.CATEGORIES, makeInitialCategories);
  const now = new Date().toISOString();
  writeStore(
    STORAGE_KEYS.CATEGORIES,
    items.map((c) =>
      c.id === id
        ? { ...c, name: name.trim(), description: description.trim(), isActive, updatedAt: now }
        : c
    )
  );
}

export function demoDeleteCategory(id: string): void {
  const items = readStore<Category[]>(STORAGE_KEYS.CATEGORIES, makeInitialCategories);
  writeStore(
    STORAGE_KEYS.CATEGORIES,
    items.filter((c) => c.id !== id)
  );
}

export function demoCreateQuestion(params: {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  difficulty: DifficultyLevel;
  categoryId: string;
  categoryName: string;
  explanation: string;
  createdBy: string;
}): void {
  const items = readStore<Question[]>(STORAGE_KEYS.QUESTIONS, makeInitialQuestions);
  const now = new Date().toISOString();
  const entry: Question = {
    id: `demo_q_${Date.now()}`,
    prompt: params.prompt.trim(),
    options: params.options,
    correctIndex: params.correctIndex,
    difficulty: params.difficulty,
    categoryId: params.categoryId,
    categoryName: params.categoryName,
    explanation: params.explanation.trim(),
    isActive: true,
    createdBy: params.createdBy,
    createdAt: now,
    updatedAt: now,
  };
  writeStore(STORAGE_KEYS.QUESTIONS, [entry, ...items]);
}

export function demoUpdateQuestion(params: {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  difficulty: DifficultyLevel;
  categoryId: string;
  categoryName: string;
  explanation: string;
  isActive: boolean;
}): void {
  const items = readStore<Question[]>(STORAGE_KEYS.QUESTIONS, makeInitialQuestions);
  const now = new Date().toISOString();
  writeStore(
    STORAGE_KEYS.QUESTIONS,
    items.map((q) =>
      q.id === params.id
        ? {
            ...q,
            prompt: params.prompt.trim(),
            options: params.options,
            correctIndex: params.correctIndex,
            difficulty: params.difficulty,
            categoryId: params.categoryId,
            categoryName: params.categoryName,
            explanation: params.explanation.trim(),
            isActive: params.isActive,
            updatedAt: now,
          }
        : q
    )
  );
}

export function demoDeleteQuestion(id: string): void {
  const items = readStore<Question[]>(STORAGE_KEYS.QUESTIONS, makeInitialQuestions);
  writeStore(
    STORAGE_KEYS.QUESTIONS,
    items.filter((q) => q.id !== id)
  );
}
