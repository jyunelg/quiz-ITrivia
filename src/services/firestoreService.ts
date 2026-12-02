import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  db,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import { SEED_CATEGORIES, SEED_QUESTIONS } from '../data/seedQuestions';
import {
  AccountStatus,
  BLUEPRINT_LIMITS,
  Category,
  DifficultyLevel,
  FeedbackRecord,
  FeedbackStatus,
  GameMode,
  MultiplayerRoom,
  Question,
  QuizSession,
  UserProfile,
  UserRole,
} from '../types/itrivia';

function clampString(val: string, max: number): string {
  return val.trim().slice(0, max);
}

function makeId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 9);
  return `${prefix}_${Date.now()}_${rand}`;
}

function toTimestampMs(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'object' && val !== null && 'toMillis' in val) {
    return (val as { toMillis: () => number }).toMillis();
  }
  if (typeof val === 'object' && val !== null && 'seconds' in val) {
    return (val as { seconds: number }).seconds * 1000;
  }
  return 0;
}

// --- Users & Roles ---

export async function checkIsAdminUser(uid: string, email: string | null): Promise<boolean> {
  if (email && email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
    return true;
  }
  const path = `admins/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return snap.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function upsertUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  termsAccepted: boolean;
  ageVerified: boolean;
  preferredCategory?: string;
}): Promise<UserProfile> {
  const path = `users/${params.uid}`;
  const isBootAdmin = params.email.toLowerCase() === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase();

  try {
    const ref = doc(db, 'users', params.uid);
    const existing = await getDoc(ref);
    const safeName = clampString(
      params.displayName || params.email.split('@')[0] || 'IT Player',
      BLUEPRINT_LIMITS.DISPLAY_NAME_MAX
    );
    const validName =
      safeName.length >= BLUEPRINT_LIMITS.DISPLAY_NAME_MIN ? safeName : `${safeName} Player`;

    if (!existing.exists()) {
      const role: UserRole = isBootAdmin ? 'admin' : 'player';
      const newProfile = {
        uid: params.uid,
        displayName: validName,
        email: clampString(params.email, BLUEPRINT_LIMITS.EMAIL_MAX),
        role,
        accountStatus: 'active' as AccountStatus,
        termsAccepted: params.termsAccepted,
        ageVerified: params.ageVerified,
        preferredCategory: clampString(params.preferredCategory || 'All Categories', 80),
        gamesPlayed: 0,
        bestScore: 0,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, newProfile);
      const created = await getDoc(ref);
      return created.data() as UserProfile;
    }

    const current = existing.data() as UserProfile;
    await updateDoc(ref, {
      displayName: validName,
      termsAccepted: params.termsAccepted || current.termsAccepted,
      ageVerified: params.ageVerified || current.ageVerified,
      preferredCategory: clampString(
        params.preferredCategory || current.preferredCategory || 'All Categories',
        80
      ),
      updatedAt: serverTimestamp(),
    });
    const updated = await getDoc(ref);
    return updated.data() as UserProfile;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateOwnUserProfile(
  uid: string,
  updates: {
    displayName?: string;
    ageVerified?: boolean;
    preferredCategory?: string;
    gamesPlayed?: number;
    bestScore?: number;
  }
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload: Record<string, unknown> = {
      updatedAt: serverTimestamp(),
    };
    if (updates.displayName !== undefined) {
      const trimmed = clampString(updates.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
      if (trimmed.length >= BLUEPRINT_LIMITS.DISPLAY_NAME_MIN) {
        payload.displayName = trimmed;
      }
    }
    if (updates.ageVerified !== undefined) payload.ageVerified = updates.ageVerified;
    if (updates.preferredCategory !== undefined) {
      payload.preferredCategory = clampString(updates.preferredCategory, 80);
    }
    if (updates.gamesPlayed !== undefined) {
      payload.gamesPlayed = Math.max(0, Math.min(1000000, Math.floor(updates.gamesPlayed)));
    }
    if (updates.bestScore !== undefined) {
      payload.bestScore = Math.max(0, Math.min(100, Math.floor(updates.bestScore)));
    }
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeAllUsers(
  onData: (users: UserProfile[]) => void,
  onError?: (err: unknown) => void
): () => void {
  const path = 'users';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const list = snapshot.docs.map((d) => d.data() as UserProfile);
      list.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
      onData(list);
    },
    (error) => {
      if (onError) onError(error);
      handleFirestoreError(error, OperationType.LIST, path);
    }
  );
}

export async function adminUpdateUserAccount(params: {
  targetUser: UserProfile;
  role: UserRole;
  accountStatus: AccountStatus;
  displayName: string;
  adminUid: string;
}): Promise<void> {
  const path = `users/${params.targetUser.uid}`;
  try {
    const batch = writeBatch(db);
    const userRef = doc(db, 'users', params.targetUser.uid);
    const adminRef = doc(db, 'admins', params.targetUser.uid);

    const safeName = clampString(params.displayName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX);
    batch.update(userRef, {
      role: params.role,
      accountStatus: params.accountStatus,
      displayName: safeName.length >= 2 ? safeName : params.targetUser.displayName,
      updatedAt: serverTimestamp(),
    });

    if (params.role === 'admin') {
      batch.set(adminRef, {
        uid: params.targetUser.uid,
        email: params.targetUser.email,
        grantedBy: params.adminUid,
        createdAt: serverTimestamp(),
      });
    } else if (
      params.targetUser.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()
    ) {
      batch.delete(adminRef);
    }

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// --- Categories ---

export function subscribeCategories(
  includeInactive: boolean,
  onData: (categories: Category[]) => void
): () => void {
  const path = 'categories';
  const q = includeInactive
    ? collection(db, path)
    : query(collection(db, path), where('isActive', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Category));
      items.sort((a, b) => a.name.localeCompare(b.name));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createCategory(params: {
  name: string;
  description: string;
  createdBy: string;
}): Promise<string> {
  const id = makeId('cat');
  const path = `categories/${id}`;
  const cleanName = clampString(params.name, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX);
  const slugBase = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const slug = clampString(slugBase || `cat-${Date.now()}`, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX);

  try {
    await setDoc(doc(db, 'categories', id), {
      name: cleanName,
      slug,
      description: clampString(params.description, BLUEPRINT_LIMITS.CATEGORY_DESC_MAX),
      isActive: true,
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateCategory(params: {
  id: string;
  name: string;
  description: string;
  isActive: boolean;
}): Promise<void> {
  const path = `categories/${params.id}`;
  const cleanName = clampString(params.name, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX);
  const slugBase = cleanName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const slug = clampString(slugBase || params.id.toLowerCase(), BLUEPRINT_LIMITS.CATEGORY_NAME_MAX);

  try {
    await updateDoc(doc(db, 'categories', params.id), {
      name: cleanName,
      slug,
      description: clampString(params.description, BLUEPRINT_LIMITS.CATEGORY_DESC_MAX),
      isActive: params.isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteCategory(id: string): Promise<void> {
  const path = `categories/${id}`;
  try {
    await deleteDoc(doc(db, 'categories', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Questions ---

export function subscribeQuestions(
  includeInactive: boolean,
  onData: (questions: Question[]) => void
): () => void {
  const path = 'questions';
  const q = includeInactive
    ? collection(db, path)
    : query(collection(db, path), where('isActive', '==', true));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as Question));
      items.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createQuestion(params: {
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  difficulty: DifficultyLevel;
  categoryId: string;
  categoryName: string;
  explanation: string;
  createdBy: string;
}): Promise<string> {
  const id = makeId('q');
  const path = `questions/${id}`;
  try {
    await setDoc(doc(db, 'questions', id), {
      prompt: clampString(params.prompt, BLUEPRINT_LIMITS.PROMPT_MAX),
      options: params.options.map((o) => clampString(o, BLUEPRINT_LIMITS.OPTION_MAX)) as [
        string,
        string,
        string,
        string,
      ],
      correctIndex: Math.max(0, Math.min(3, Math.floor(params.correctIndex))),
      difficulty: params.difficulty,
      categoryId: params.categoryId,
      categoryName: clampString(params.categoryName, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX),
      explanation: clampString(params.explanation, BLUEPRINT_LIMITS.EXPLANATION_MAX),
      isActive: true,
      createdBy: params.createdBy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateQuestion(params: {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: number;
  difficulty: DifficultyLevel;
  categoryId: string;
  categoryName: string;
  explanation: string;
  isActive: boolean;
}): Promise<void> {
  const path = `questions/${params.id}`;
  try {
    await updateDoc(doc(db, 'questions', params.id), {
      prompt: clampString(params.prompt, BLUEPRINT_LIMITS.PROMPT_MAX),
      options: params.options.map((o) => clampString(o, BLUEPRINT_LIMITS.OPTION_MAX)) as [
        string,
        string,
        string,
        string,
      ],
      correctIndex: Math.max(0, Math.min(3, Math.floor(params.correctIndex))),
      difficulty: params.difficulty,
      categoryId: params.categoryId,
      categoryName: clampString(params.categoryName, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX),
      explanation: clampString(params.explanation, BLUEPRINT_LIMITS.EXPLANATION_MAX),
      isActive: params.isActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteQuestion(id: string): Promise<void> {
  const path = `questions/${id}`;
  try {
    await deleteDoc(doc(db, 'questions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function seedDefaultQuestionBank(adminUid: string): Promise<{
  categoriesAdded: number;
  questionsAdded: number;
}> {
  try {
    const existingCatsSnap = await getDocs(collection(db, 'categories'));
    const existingCatIds = new Set(existingCatsSnap.docs.map((d) => d.id));

    const batch1 = writeBatch(db);
    let categoriesAdded = 0;
    for (const cat of SEED_CATEGORIES) {
      if (!existingCatIds.has(cat.id)) {
        batch1.set(doc(db, 'categories', cat.id), {
          name: cat.name,
          slug: cat.slug,
          description: cat.description,
          isActive: true,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        categoriesAdded++;
      }
    }
    if (categoriesAdded > 0) {
      await batch1.commit();
    }

    const existingQSnap = await getDocs(collection(db, 'questions'));
    const existingQIds = new Set(existingQSnap.docs.map((d) => d.id));

    const batch2 = writeBatch(db);
    let questionsAdded = 0;
    for (const q of SEED_QUESTIONS) {
      if (!existingQIds.has(q.id)) {
        batch2.set(doc(db, 'questions', q.id), {
          prompt: q.prompt,
          options: q.options,
          correctIndex: q.correctIndex,
          difficulty: q.difficulty,
          categoryId: q.categoryId,
          categoryName: q.categoryName,
          explanation: q.explanation,
          isActive: true,
          createdBy: adminUid,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
        questionsAdded++;
      }
    }
    if (questionsAdded > 0) {
      await batch2.commit();
    }

    return { categoriesAdded, questionsAdded };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'questions');
  }
}

// --- Quiz Sessions & Leaderboard ---

export async function saveQuizSession(params: {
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
  currentUserProfile: UserProfile | null;
}): Promise<string> {
  const id = makeId('sess');
  const path = `quizSessions/${id}`;
  const accuracy =
    params.totalQuestions > 0
      ? Math.round((params.score / params.totalQuestions) * 100)
      : 0;

  try {
    await setDoc(doc(db, 'quizSessions', id), {
      userId: params.userId,
      playerName: clampString(params.playerName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      mode: params.mode,
      difficulty: params.difficulty,
      categoryId: clampString(params.categoryId, 128),
      categoryName: clampString(params.categoryName, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX),
      score: Math.max(0, Math.min(50, Math.floor(params.score))),
      totalQuestions: Math.max(1, Math.min(50, Math.floor(params.totalQuestions))),
      accuracy: Math.max(0, Math.min(100, accuracy)),
      durationSeconds: Math.max(0, Math.min(7200, Math.floor(params.durationSeconds))),
      playerTwoName: clampString(params.playerTwoName || '', BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      playerTwoScore: Math.max(0, Math.min(50, Math.floor(params.playerTwoScore || 0))),
      isPublic: true,
      createdAt: serverTimestamp(),
    });

    if (params.currentUserProfile) {
      const nextGames = (params.currentUserProfile.gamesPlayed || 0) + 1;
      const nextBest = Math.max(params.currentUserProfile.bestScore || 0, accuracy);
      await updateOwnUserProfile(params.userId, {
        gamesPlayed: nextGames,
        bestScore: nextBest,
      });
    }

    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export function subscribeUserSessions(
  userId: string,
  onData: (sessions: QuizSession[]) => void
): () => void {
  const path = 'quizSessions';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as QuizSession));
      items.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribePublicLeaderboard(onData: (sessions: QuizSession[]) => void): () => void {
  const path = 'quizSessions';
  const q = query(collection(db, path), where('isPublic', '==', true));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as QuizSession));
      items.sort((a, b) => {
        if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
        if (b.score !== a.score) return b.score - a.score;
        return a.durationSeconds - b.durationSeconds;
      });
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAllSessions(onData: (sessions: QuizSession[]) => void): () => void {
  const path = 'quizSessions';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as QuizSession));
      items.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function deleteQuizSession(id: string): Promise<void> {
  const path = `quizSessions/${id}`;
  try {
    await deleteDoc(doc(db, 'quizSessions', id));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// --- Feedback ---

export async function saveFeedback(params: {
  userId: string;
  playerName: string;
  rating: number;
  comment: string;
  sessionId: string;
}): Promise<string> {
  const id = makeId('fb');
  const path = `feedback/${id}`;
  try {
    await setDoc(doc(db, 'feedback', id), {
      userId: params.userId,
      playerName: clampString(params.playerName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      rating: Math.max(1, Math.min(5, Math.floor(params.rating))),
      comment: clampString(params.comment, BLUEPRINT_LIMITS.COMMENT_MAX),
      sessionId: clampString(params.sessionId, 128),
      status: 'new' as FeedbackStatus,
      adminNote: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateOwnFeedback(params: {
  id: string;
  rating: number;
  comment: string;
}): Promise<void> {
  const path = `feedback/${params.id}`;
  try {
    await updateDoc(doc(db, 'feedback', params.id), {
      rating: Math.max(1, Math.min(5, Math.floor(params.rating))),
      comment: clampString(params.comment, BLUEPRINT_LIMITS.COMMENT_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function adminReviewFeedback(params: {
  id: string;
  status: FeedbackStatus;
  adminNote: string;
}): Promise<void> {
  const path = `feedback/${params.id}`;
  try {
    await updateDoc(doc(db, 'feedback', params.id), {
      status: params.status,
      adminNote: clampString(params.adminNote, BLUEPRINT_LIMITS.ADMIN_NOTE_MAX),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeUserFeedback(
  userId: string,
  onData: (items: FeedbackRecord[]) => void
): () => void {
  const path = 'feedback';
  const q = query(collection(db, path), where('userId', '==', userId));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as FeedbackRecord));
      items.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeAllFeedback(onData: (items: FeedbackRecord[]) => void): () => void {
  const path = 'feedback';
  return onSnapshot(
    collection(db, path),
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as FeedbackRecord));
      items.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

// --- Online Multiplayer Rooms ---

export async function createMultiplayerRoom(params: {
  hostId: string;
  hostName: string;
  difficulty: DifficultyLevel;
  categoryId: string;
  categoryName: string;
  questionIds: string[];
}): Promise<string> {
  const code = Math.random().toString(36).substring(2, 8).toUpperCase();
  const roomId = `ROOM_${code}`;
  const path = `rooms/${roomId}`;
  try {
    await setDoc(doc(db, 'rooms', roomId), {
      hostId: params.hostId,
      hostName: clampString(params.hostName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      guestId: '',
      guestName: '',
      difficulty: params.difficulty,
      categoryId: clampString(params.categoryId, 128),
      categoryName: clampString(params.categoryName, BLUEPRINT_LIMITS.CATEGORY_NAME_MAX),
      status: 'waiting',
      questionIds: params.questionIds.slice(0, 20),
      currentQuestionIndex: 0,
      hostScore: 0,
      guestScore: 0,
      hostAnswer: -1,
      guestAnswer: -1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return roomId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function joinMultiplayerRoom(params: {
  roomId: string;
  guestId: string;
  guestName: string;
}): Promise<void> {
  const path = `rooms/${params.roomId}`;
  try {
    await updateDoc(doc(db, 'rooms', params.roomId), {
      guestId: params.guestId,
      guestName: clampString(params.guestName, BLUEPRINT_LIMITS.DISPLAY_NAME_MAX),
      status: 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export function subscribeWaitingRooms(onData: (rooms: MultiplayerRoom[]) => void): () => void {
  const path = 'rooms';
  const q = query(collection(db, path), where('status', '==', 'waiting'));
  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs.map((d) => ({ id: d.id, ...d.data() } as MultiplayerRoom));
      items.sort((a, b) => toTimestampMs(b.createdAt) - toTimestampMs(a.createdAt));
      onData(items);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeRoom(
  roomId: string,
  onData: (room: MultiplayerRoom | null) => void
): () => void {
  const path = `rooms/${roomId}`;
  return onSnapshot(
    doc(db, 'rooms', roomId),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      onData({ id: snap.id, ...snap.data() } as MultiplayerRoom);
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export async function submitRoomAnswer(params: {
  roomId: string;
  isHost: boolean;
  answerIndex: number;
  newScore: number;
}): Promise<void> {
  const path = `rooms/${params.roomId}`;
  try {
    if (params.isHost) {
      await updateDoc(doc(db, 'rooms', params.roomId), {
        hostAnswer: params.answerIndex,
        hostScore: params.newScore,
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'rooms', params.roomId), {
        guestAnswer: params.answerIndex,
        guestScore: params.newScore,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function advanceRoomQuestion(params: {
  roomId: string;
  nextIndex: number;
  totalQuestions: number;
}): Promise<void> {
  const path = `rooms/${params.roomId}`;
  try {
    const isFinished = params.nextIndex >= params.totalQuestions;
    await updateDoc(doc(db, 'rooms', params.roomId), {
      currentQuestionIndex: isFinished ? params.totalQuestions - 1 : params.nextIndex,
      hostAnswer: -1,
      guestAnswer: -1,
      status: isFinished ? 'finished' : 'active',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}
