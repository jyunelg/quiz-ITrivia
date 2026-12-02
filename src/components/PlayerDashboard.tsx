import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Play,
  RotateCcw,
  Star,
  User,
  Users,
  Volume2,
  VolumeX,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { SEED_CATEGORIES, SEED_QUESTIONS } from '../data/seedQuestions';
import { playTone } from '../lib/sound';
import {
  DemoAccountType,
  demoSaveFeedback,
  demoSaveSession,
} from '../services/demoService';
import {
  advanceRoomQuestion,
  createMultiplayerRoom,
  joinMultiplayerRoom,
  saveFeedback,
  saveQuizSession,
  subscribeRoom,
  subscribeWaitingRooms,
  submitRoomAnswer,
} from '../services/firestoreService';
import {
  BLUEPRINT_LIMITS,
  Category,
  DIFFICULTY_QUESTION_COUNTS,
  DifficultyLevel,
  GameMode,
  MultiplayerRoom,
  Question,
  UserProfile,
} from '../types/itrivia';
import { AuthTermsGate } from './AuthTermsGate';

type FlowStep =
  | 'HOME'
  | 'AUTH_GATE'
  | 'MODE_SELECT'
  | 'ONLINE_LOBBY'
  | 'DIFFICULTY_SELECT'
  | 'PLAYING'
  | 'SCORE_SUMMARY'
  | 'FEEDBACK'
  | 'END_CHOICE';

interface AnswerReview {
  question: Question;
  selectedIndex: number;
  isCorrect: boolean;
  playerLabel: string;
}

interface PlayerDashboardProps {
  userUid: string | null;
  userEmail: string | null;
  profile: UserProfile | null;
  categories: Category[];
  questions: Question[];
  isSigningIn: boolean;
  isDemoMode: boolean;
  authError: string | null;
  openAuthRequested: boolean;
  onClearOpenAuth: () => void;
  onGoogleSignIn: (form: {
    displayName: string;
    termsAccepted: boolean;
    ageVerified: boolean;
  }) => Promise<boolean>;
  onCompleteProfile: (form: {
    displayName: string;
    termsAccepted: boolean;
    ageVerified: boolean;
  }) => Promise<boolean>;
  onDemoSignIn: (role: DemoAccountType) => void;
  onDemoChange: () => void;
  onSignOut: () => Promise<void>;
}

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

function shuffleArray<T>(items: T[]): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function PlayerDashboard({
  userUid,
  userEmail,
  profile,
  categories,
  questions,
  isSigningIn,
  isDemoMode,
  authError,
  openAuthRequested,
  onClearOpenAuth,
  onGoogleSignIn,
  onCompleteProfile,
  onDemoSignIn,
  onDemoChange,
  onSignOut,
}: PlayerDashboardProps) {
  const [step, setStep] = useState<FlowStep>('HOME');
  const [mode, setMode] = useState<GameMode>('single');
  const [playerTwoName, setPlayerTwoName] = useState('Player 2');
  const [difficulty, setDifficulty] = useState<DifficultyLevel>('easy');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Active gameplay state
  const [quizQuestions, setQuizQuestions] = useState<Question[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [scoreP1, setScoreP1] = useState(0);
  const [scoreP2, setScoreP2] = useState(0);
  const [reviews, setReviews] = useState<AnswerReview[]>([]);
  const [startedAtMs, setStartedAtMs] = useState<number>(0);
  const [durationSeconds, setDurationSeconds] = useState(0);
  const [showReviewList, setShowReviewList] = useState(false);

  // Persistence & feedback state
  const [savedSessionId, setSavedSessionId] = useState<string>('');
  const [isSavingSession, setIsSavingSession] = useState(false);
  const [sessionSaveError, setSessionSaveError] = useState<string | null>(null);
  const [rating, setRating] = useState<number>(5);
  const [feedbackComment, setFeedbackComment] = useState('');
  const [isSubmittingFeedback, setIsSubmittingFeedback] = useState(false);
  const [feedbackSaved, setFeedbackSaved] = useState(false);

  // Online multiplayer room state
  const [waitingRooms, setWaitingRooms] = useState<MultiplayerRoom[]>([]);
  const [activeRoomId, setActiveRoomId] = useState<string | null>(null);
  const [activeRoom, setActiveRoom] = useState<MultiplayerRoom | null>(null);
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [roomError, setRoomError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [trophyImgFailed, setTrophyImgFailed] = useState(false);

  // Effective categories and questions (Firestore primary, starter IT bank fallback if empty)
  const effectiveCategories: Category[] = useMemo(() => {
    const active = categories.filter((c) => c.isActive);
    if (active.length > 0) return active;
    return SEED_CATEGORIES.map((c) => ({
      ...c,
      isActive: true,
      createdBy: 'system',
      createdAt: null,
      updatedAt: null,
    }));
  }, [categories]);

  const effectiveQuestions: Question[] = useMemo(() => {
    const active = questions.filter((q) => q.isActive);
    if (active.length > 0) return active;
    return SEED_QUESTIONS.map((q) => ({
      ...q,
      isActive: true,
      createdBy: 'system',
      createdAt: null,
      updatedAt: null,
    }));
  }, [questions]);

  useEffect(() => {
    if (openAuthRequested) {
      setStep('AUTH_GATE');
      onClearOpenAuth();
    }
  }, [openAuthRequested, onClearOpenAuth]);

  useEffect(() => {
    if (!userUid || isDemoMode || step !== 'ONLINE_LOBBY') return;
    const unsub = subscribeWaitingRooms(setWaitingRooms);
    return () => unsub();
  }, [userUid, isDemoMode, step]);

  useEffect(() => {
    if (!activeRoomId) {
      setActiveRoom(null);
      return;
    }
    const unsub = subscribeRoom(activeRoomId, (room) => {
      setActiveRoom(room);
      if (room && room.status === 'active' && quizQuestions.length === 0) {
        const mapped = room.questionIds
          .map((id) => effectiveQuestions.find((q) => q.id === id))
          .filter((q): q is Question => Boolean(q));
        if (mapped.length > 0) {
          setQuizQuestions(mapped);
          setStartedAtMs(Date.now());
        }
      }
      if (room && room.status === 'finished' && step === 'PLAYING') {
        void finalizeOnlineMatch(room);
      }
    });
    return () => unsub();
  }, [activeRoomId, effectiveQuestions, quizQuestions.length, step]);

  const isAuthenticatedAndReady = Boolean(userUid && profile && profile.termsAccepted && profile.ageVerified);

  const handlePlayClick = () => {
    if (!isAuthenticatedAndReady) {
      setStep('AUTH_GATE');
      return;
    }
    if (profile?.accountStatus === 'suspended') {
      setSessionSaveError('Your account is currently suspended. Contact an administrator.');
      return;
    }
    setStep('MODE_SELECT');
  };

  const buildQuestionSet = (diff: DifficultyLevel, catId: string): Question[] => {
    const desiredCount = DIFFICULTY_QUESTION_COUNTS[diff];
    let pool = effectiveQuestions.filter(
      (q) => q.difficulty === diff && (catId === 'all' || q.categoryId === catId)
    );

    // If category filter has fewer than desiredCount for that difficulty, top up from same category or same difficulty
    if (pool.length < desiredCount && catId !== 'all') {
      const sameCategoryOtherDiff = effectiveQuestions.filter(
        (q) => q.categoryId === catId && q.difficulty !== diff
      );
      pool = [...pool, ...shuffleArray(sameCategoryOtherDiff)];
    }
    if (pool.length < desiredCount) {
      const sameDiffOtherCat = effectiveQuestions.filter(
        (q) => q.difficulty === diff && !pool.some((p) => p.id === q.id)
      );
      pool = [...pool, ...shuffleArray(sameDiffOtherCat)];
    }
    if (pool.length < desiredCount) {
      const remaining = effectiveQuestions.filter((q) => !pool.some((p) => p.id === q.id));
      pool = [...pool, ...shuffleArray(remaining)];
    }

    return shuffleArray(pool).slice(0, Math.min(desiredCount, pool.length));
  };

  const startLocalOrSingleGame = (chosenDiff: DifficultyLevel) => {
    setDifficulty(chosenDiff);
    const chosen = buildQuestionSet(chosenDiff, selectedCategoryId);
    setQuizQuestions(chosen);
    setCurrentIndex(0);
    setSelectedOption(null);
    setScoreP1(0);
    setScoreP2(0);
    setReviews([]);
    setSavedSessionId('');
    setSessionSaveError(null);
    setFeedbackSaved(false);
    setFeedbackComment('');
    setRating(5);
    setShowReviewList(false);
    setStartedAtMs(Date.now());
    setStep('PLAYING');
  };

  const handleCreateOnlineRoom = async (chosenDiff: DifficultyLevel) => {
    if (!userUid || !profile) return;
    setRoomError(null);
    setDifficulty(chosenDiff);
    const chosen = buildQuestionSet(chosenDiff, selectedCategoryId);
    const catName =
      selectedCategoryId === 'all'
        ? 'All Categories'
        : effectiveCategories.find((c) => c.id === selectedCategoryId)?.name || 'IT Trivia';

    const roomId = await createMultiplayerRoom({
      hostId: userUid,
      hostName: profile.displayName,
      difficulty: chosenDiff,
      categoryId: selectedCategoryId,
      categoryName: catName,
      questionIds: chosen.map((q) => q.id),
    });
    setQuizQuestions(chosen);
    setScoreP1(0);
    setScoreP2(0);
    setReviews([]);
    setSavedSessionId('');
    setActiveRoomId(roomId);
    setStep('ONLINE_LOBBY');
  };

  const handleJoinRoom = async (roomIdInput: string) => {
    if (!userUid || !profile) return;
    setRoomError(null);
    const normalized = roomIdInput.trim().toUpperCase().startsWith('ROOM_')
      ? roomIdInput.trim().toUpperCase()
      : `ROOM_${roomIdInput.trim().toUpperCase()}`;
    try {
      await joinMultiplayerRoom({
        roomId: normalized,
        guestId: userUid,
        guestName: profile.displayName,
      });
      setMode('online_duel');
      setActiveRoomId(normalized);
      setStep('PLAYING');
    } catch {
      setRoomError('Unable to join room. Verify the room code and make sure it is still waiting.');
    }
  };

  const currentQuestion = quizQuestions[currentIndex] || null;
  const isP2Turn = mode === 'local_duel' && currentIndex % 2 === 1;
  const activePlayerLabel =
    mode === 'local_duel'
      ? isP2Turn
        ? playerTwoName.trim() || 'Player 2'
        : profile?.displayName || 'Player 1'
      : profile?.displayName || 'Player';

  const handleAnswerSelect = async (optionIdx: number) => {
    if (!currentQuestion) return;

    if (mode === 'online_duel' && activeRoom && userUid) {
      const isHost = activeRoom.hostId === userUid;
      const alreadyAnswered = isHost ? activeRoom.hostAnswer !== -1 : activeRoom.guestAnswer !== -1;
      if (alreadyAnswered) return;

      const q = quizQuestions[activeRoom.currentQuestionIndex];
      if (!q) return;
      const isCorrect = optionIdx === q.correctIndex;
      playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);
      const currentScore = isHost ? activeRoom.hostScore : activeRoom.guestScore;
      await submitRoomAnswer({
        roomId: activeRoom.id,
        isHost,
        answerIndex: optionIdx,
        newScore: isCorrect ? currentScore + 1 : currentScore,
      });
      return;
    }

    if (selectedOption !== null) return;
    setSelectedOption(optionIdx);

    const isCorrect = optionIdx === currentQuestion.correctIndex;
    playTone(isCorrect ? 'correct' : 'wrong', soundEnabled);

    if (isCorrect) {
      if (isP2Turn) {
        setScoreP2((s) => s + 1);
      } else {
        setScoreP1((s) => s + 1);
      }
    }

    setReviews((prev) => [
      ...prev,
      {
        question: currentQuestion,
        selectedIndex: optionIdx,
        isCorrect,
        playerLabel: activePlayerLabel,
      },
    ]);
  };

  const finalizeOnlineMatch = async (room: MultiplayerRoom) => {
    if (!userUid || !profile || savedSessionId) {
      setStep('SCORE_SUMMARY');
      return;
    }
    const isHost = room.hostId === userUid;
    const myScore = isHost ? room.hostScore : room.guestScore;
    const oppScore = isHost ? room.guestScore : room.hostScore;
    const oppName = isHost ? room.guestName : room.hostName;
    const total = room.questionIds.length;
    const elapsed = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));

    setScoreP1(myScore);
    setScoreP2(oppScore);
    setPlayerTwoName(oppName || 'Opponent');
    setDurationSeconds(elapsed);
    setDifficulty(room.difficulty);
    playTone('finish', soundEnabled);

    setIsSavingSession(true);
    try {
      const id = await saveQuizSession({
        userId: userUid,
        playerName: profile.displayName,
        mode: 'online_duel',
        difficulty: room.difficulty,
        categoryId: room.categoryId,
        categoryName: room.categoryName,
        score: myScore,
        totalQuestions: total,
        durationSeconds: elapsed,
        playerTwoName: oppName,
        playerTwoScore: oppScore,
        currentUserProfile: profile,
      });
      setSavedSessionId(id);
    } catch (err) {
      setSessionSaveError(err instanceof Error ? err.message : 'Could not save match score.');
    } finally {
      setIsSavingSession(false);
      setStep('SCORE_SUMMARY');
    }
  };

  const handleNextQuestion = async () => {
    if (mode === 'online_duel' && activeRoom) {
      await advanceRoomQuestion({
        roomId: activeRoom.id,
        nextIndex: activeRoom.currentQuestionIndex + 1,
        totalQuestions: activeRoom.questionIds.length,
      });
      return;
    }

    if (currentIndex + 1 < quizQuestions.length) {
      setCurrentIndex((i) => i + 1);
      setSelectedOption(null);
      return;
    }

    // Finish Solo or Local Duel
    const elapsed = Math.max(1, Math.round((Date.now() - startedAtMs) / 1000));
    setDurationSeconds(elapsed);
    playTone('finish', soundEnabled);
    setStep('SCORE_SUMMARY');

    if (userUid && profile) {
      const catName =
        selectedCategoryId === 'all'
          ? 'All Categories'
          : effectiveCategories.find((c) => c.id === selectedCategoryId)?.name || 'IT Trivia';
      const totalForP1 =
        mode === 'local_duel' ? Math.ceil(quizQuestions.length / 2) : quizQuestions.length;

      setIsSavingSession(true);
      try {
        if (isDemoMode) {
          const id = demoSaveSession({
            userId: userUid,
            playerName: profile.displayName,
            mode,
            difficulty,
            categoryId: selectedCategoryId,
            categoryName: catName,
            score: scoreP1,
            totalQuestions: totalForP1,
            durationSeconds: elapsed,
            playerTwoName: mode === 'local_duel' ? playerTwoName.trim() || 'Player 2' : '',
            playerTwoScore: mode === 'local_duel' ? scoreP2 : 0,
          });
          setSavedSessionId(id);
          onDemoChange();
        } else {
          const id = await saveQuizSession({
            userId: userUid,
            playerName: profile.displayName,
            mode,
            difficulty,
            categoryId: selectedCategoryId,
            categoryName: catName,
            score: scoreP1,
            totalQuestions: totalForP1,
            durationSeconds: elapsed,
            playerTwoName: mode === 'local_duel' ? playerTwoName.trim() || 'Player 2' : '',
            playerTwoScore: mode === 'local_duel' ? scoreP2 : 0,
            currentUserProfile: profile,
          });
          setSavedSessionId(id);
        }
      } catch (err) {
        setSessionSaveError(err instanceof Error ? err.message : 'Failed to save quiz score.');
      } finally {
        setIsSavingSession(false);
      }
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userUid || !profile) return;
    setIsSubmittingFeedback(true);
    try {
      if (isDemoMode) {
        demoSaveFeedback({
          userId: userUid,
          playerName: profile.displayName,
          rating,
          comment: feedbackComment,
          sessionId: savedSessionId,
        });
        onDemoChange();
      } else {
        await saveFeedback({
          userId: userUid,
          playerName: profile.displayName,
          rating,
          comment: feedbackComment,
          sessionId: savedSessionId,
        });
      }
      setFeedbackSaved(true);
      setStep('END_CHOICE');
    } finally {
      setIsSubmittingFeedback(false);
    }
  };

  const totalScoreDenominator =
    mode === 'local_duel'
      ? Math.max(1, Math.ceil(quizQuestions.length / 2))
      : Math.max(1, quizQuestions.length);

  const accuracyPct = Math.round((scoreP1 / totalScoreDenominator) * 100);
  const encouragementMessage =
    accuracyPct >= 90
      ? 'Outstanding mastery!'
      : accuracyPct >= 70
        ? "You're doing great!"
        : accuracyPct >= 50
          ? 'Solid effort! Keep sharpening your IT skills.'
          : 'Good warm-up! Play again to boost your score.';

  // --- STEP RENDERING ---

  if (step === 'AUTH_GATE') {
    return (
      <div className="py-8">
        <AuthTermsGate
          initialName={profile?.displayName || ''}
          initialAgeVerified={profile?.ageVerified || false}
          initialTermsAccepted={profile?.termsAccepted || false}
          isSigningIn={isSigningIn}
          isSignedInWithoutProfile={Boolean(userUid && (!profile || !profile.termsAccepted || !profile.ageVerified))}
          email={userEmail}
          errorMessage={authError}
          onGoogleSignIn={async (form) => {
            const ok = await onGoogleSignIn(form);
            if (ok) setStep('MODE_SELECT');
          }}
          onCompleteProfile={async (form) => {
            const ok = await onCompleteProfile(form);
            if (ok) setStep('MODE_SELECT');
          }}
          onDemoSignIn={(role) => {
            onDemoSignIn(role);
            setStep('MODE_SELECT');
          }}
          onCancel={() => setStep('HOME')}
        />
      </div>
    );
  }

  if (step === 'HOME') {
    return (
      <div className="space-y-8">
        {/* Hero Split */}
        <section className="bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
            <div className="lg:col-span-6 p-8 sm:p-10 lg:p-12 flex flex-col justify-between gap-8">
              <div>
                <p className="text-xs font-semibold tracking-wide text-blue-600 mb-3">
                  IT Related Trivia Arena · Single &amp; Multiplayer
                </p>
                <h1
                  className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-slate-900 tracking-tight leading-tight"
                  style={{ textWrap: 'balance' }}
                >
                  Test your IT mastery with Quiz ITrivia
                </h1>
                <p className="mt-4 text-base text-slate-600 leading-relaxed max-w-xl">
                  Challenge yourself across Networking, Programming, Cybersecurity, Databases,
                  Hardware, and Cloud engineering. Choose Easy (20 questions), Medium (10
                  questions), or Hard (5 questions), track your scores, and climb the leaderboard.
                </p>
              </div>

              <div className="space-y-4">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={handlePlayClick}
                    className="inline-flex items-center gap-2.5 px-6 py-3.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    <span>PLAY</span>
                  </button>

                  {!userUid ? (
                    <button
                      type="button"
                      onClick={() => setStep('AUTH_GATE')}
                      className="inline-flex items-center gap-2 px-5 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Sign in</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={onSignOut}
                      className="inline-flex items-center gap-2 px-5 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <span>Sign out</span>
                    </button>
                  )}
                </div>

                {userEmail && (
                  <p className="text-xs text-slate-500">
                    Signed in as <span className="font-medium text-slate-700">{profile?.displayName || userEmail}</span>
                    {' · '}
                    <span>{profile?.role === 'admin' ? 'Administrator' : 'Player'}</span>
                  </p>
                )}
              </div>
            </div>

            <div className="lg:col-span-6 relative min-h-[260px] bg-slate-900">
              {!heroImgFailed ? (
                <img
                  src="/src/assets/images/hero_itrivia_arena_1796133663218.jpg"
                  alt="Quiz ITrivia isometric IT circuit and server arena"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroImgFailed(true)}
                  className="w-full h-full lg:h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-10 bg-slate-900 text-slate-200">
                  <div className="text-center">
                    <Award className="w-12 h-12 text-blue-400 mx-auto mb-3" />
                    <p className="font-display text-lg font-bold">Quiz ITrivia Arena</p>
                    <p className="text-sm text-slate-400 mt-1">Networking · Code · Security · Cloud</p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </section>

        {/* Full-Width 4-Column KPI / Tier Strip */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Difficulty Tiers</p>
            <p className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums">
              20 / 10 / 5
            </p>
            <p className="mt-1 text-xs text-slate-500">Easy · Medium · Hard questions</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">IT Question Bank</p>
            <p className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums">
              {effectiveQuestions.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Across {effectiveCategories.length} IT categories
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Your Best Accuracy</p>
            <p className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums">
              {profile ? `${profile.bestScore}%` : '—'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {profile ? 'Personal high score' : 'Sign in to track scores'}
            </p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-5">
            <p className="text-xs font-medium text-slate-500">Games Completed</p>
            <p className="mt-1.5 font-display text-xl font-bold text-slate-900 tabular-nums">
              {profile ? profile.gamesPlayed : 0}
            </p>
            <p className="mt-1 text-xs text-slate-500">Saved to Firestore history</p>
          </div>
        </section>
      </div>
    );
  }

  if (step === 'MODE_SELECT') {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Step 1 of 2 · Player Setup</p>
            <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
              Select Game Mode
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setStep('HOME')}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Back to Home
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <button
            type="button"
            onClick={() => {
              setMode('single');
              setStep('DIFFICULTY_SELECT');
            }}
            className="text-left bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-6 transition-colors cursor-pointer group"
          >
            <div className="w-11 h-11 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
              <User className="w-5 h-5" />
            </div>
            <h3 className="font-display text-lg font-bold text-slate-900 group-hover:text-blue-600">
              1 Player
            </h3>
            <p className="text-sm text-slate-600 mt-1.5 leading-relaxed">
              Solo IT trivia challenge. Pick Easy, Medium, or Hard and record your score to the
              leaderboard.
            </p>
          </button>

          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-800 flex items-center justify-center">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-display text-lg font-bold text-slate-900">Multiplayer</h3>
              <p className="text-sm text-slate-600 mt-1 leading-relaxed">
                Compete head-to-head in a local two-player duel or create a live Firestore match
                room.
              </p>
            </div>

            <div className="pt-2 space-y-3 border-t border-slate-100">
              <div>
                <label htmlFor="p2-name" className="block text-xs font-medium text-slate-600 mb-1">
                  Player 2 Name (Local Duel)
                </label>
                <input
                  id="p2-name"
                  type="text"
                  value={playerTwoName}
                  onChange={(e) => setPlayerTwoName(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                  placeholder="Player 2"
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('local_duel');
                    setStep('DIFFICULTY_SELECT');
                  }}
                  className="flex-1 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                >
                  Local 2-Player Duel
                </button>
                <button
                  type="button"
                  disabled={isDemoMode}
                  title={isDemoMode ? 'Online room matchmaking requires Google Sign-In' : 'Create or join a live Firestore room'}
                  onClick={() => {
                    setMode('online_duel');
                    setStep('ONLINE_LOBBY');
                  }}
                  className="flex-1 px-4 py-2.5 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 disabled:text-slate-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
                >
                  {isDemoMode ? 'Online (Google Only)' : 'Online Room'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (step === 'ONLINE_LOBBY') {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-slate-500">Multiplayer · Online Room</p>
            <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
              {activeRoom ? `Waiting Room: ${activeRoom.id.replace('ROOM_', '')}` : 'Create or Join Match Room'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveRoomId(null);
              setStep('MODE_SELECT');
            }}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Back
          </button>
        </div>

        {activeRoom ? (
          <div className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs text-slate-500">Share this room code with Player 2</p>
                <p className="font-mono text-3xl font-bold text-slate-900 tracking-wider mt-1">
                  {activeRoom.id.replace('ROOM_', '')}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(activeRoom.id.replace('ROOM_', ''));
                  setCopiedCode(true);
                  setTimeout(() => setCopiedCode(false), 1800);
                }}
                className="inline-flex items-center gap-2 px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-semibold rounded-lg cursor-pointer"
              >
                <Copy className="w-4 h-4" />
                <span>{copiedCode ? 'Copied Code' : 'Copy Code'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                <p className="text-xs text-slate-500">Host</p>
                <p className="font-semibold text-slate-900 mt-0.5">{activeRoom.hostName}</p>
              </div>
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200">
                <p className="text-xs text-slate-500">Challenger</p>
                <p className="font-semibold text-slate-900 mt-0.5">
                  {activeRoom.guestName || 'Waiting for player to join...'}
                </p>
              </div>
            </div>

            {activeRoom.status === 'active' && (
              <button
                type="button"
                onClick={() => setStep('PLAYING')}
                className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Enter Live Match
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="font-display text-lg font-bold text-slate-900">Host a Match</h3>
              <p className="text-sm text-slate-600">
                Choose difficulty and category to open a synchronized Firestore duel room.
              </p>
              <button
                type="button"
                onClick={() => setStep('DIFFICULTY_SELECT')}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                Configure &amp; Create Room
              </button>
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h3 className="font-display text-lg font-bold text-slate-900">Join by Code</h3>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={roomCodeInput}
                  onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter 6-char code"
                  maxLength={12}
                  className="flex-1 px-3 py-2 text-sm font-mono uppercase bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                />
                <button
                  type="button"
                  onClick={() => void handleJoinRoom(roomCodeInput)}
                  disabled={!roomCodeInput.trim()}
                  className="px-4 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-semibold rounded-lg cursor-pointer"
                >
                  Join
                </button>
              </div>
              {roomError && <p className="text-xs text-rose-600">{roomError}</p>}

              {waitingRooms.length > 0 && (
                <div className="pt-3 border-t border-slate-100 space-y-2">
                  <p className="text-xs font-medium text-slate-500">Open Rooms</p>
                  {waitingRooms.slice(0, 4).map((rm) => (
                    <div
                      key={rm.id}
                      className="flex items-center justify-between py-2 px-3 bg-slate-50 rounded-lg text-xs"
                    >
                      <span className="text-slate-800 font-medium">
                        {rm.hostName} · {rm.difficulty}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleJoinRoom(rm.id)}
                        className="text-blue-600 font-semibold hover:underline cursor-pointer"
                      >
                        Join
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    );
  }

  if (step === 'DIFFICULTY_SELECT') {
    const tiers: {
      level: DifficultyLevel;
      title: string;
      count: number;
      detail: string;
    }[] = [
      {
        level: 'easy',
        title: 'EASY',
        count: DIFFICULTY_QUESTION_COUNTS.easy,
        detail: '20 questions · Core IT fundamentals, protocols, and terminology.',
      },
      {
        level: 'medium',
        title: 'MEDIUM',
        count: DIFFICULTY_QUESTION_COUNTS.medium,
        detail: '10 questions · Applied networking, coding logic, SQL, and defense.',
      },
      {
        level: 'hard',
        title: 'HARD',
        count: DIFFICULTY_QUESTION_COUNTS.hard,
        detail: '5 questions · Deep distributed systems, OS deadlocks, and security headers.',
      },
    ];

    return (
      <div className="max-w-4xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-slate-500">
              Step 2 of 2 · {mode === 'single' ? '1 Player' : mode === 'local_duel' ? 'Local 2-Player Duel' : 'Online Room'}
            </p>
            <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
              Choose Difficulty &amp; IT Category
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setStep('MODE_SELECT')}
            className="text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
          >
            Back to Mode
          </button>
        </div>

        {/* Category Filter */}
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <label htmlFor="category-filter" className="block text-sm font-semibold text-slate-900 mb-2">
            IT Subject Category
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                selectedCategoryId === 'all'
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              All IT Categories
            </button>
            {effectiveCategories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={`px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                  selectedCategoryId === cat.id
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>

        {/* Difficulty Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          {tiers.map((tier) => (
            <button
              key={tier.level}
              type="button"
              onClick={() => {
                if (mode === 'online_duel') {
                  void handleCreateOnlineRoom(tier.level);
                } else {
                  startLocalOrSingleGame(tier.level);
                }
              }}
              className="text-left bg-white border border-slate-200 hover:border-blue-600 rounded-xl p-6 flex flex-col justify-between gap-6 transition-colors cursor-pointer group"
            >
              <div>
                <p className="text-xs font-semibold text-blue-600 tabular-nums">
                  {tier.count} Questions
                </p>
                <h3 className="font-display text-2xl font-extrabold text-slate-900 mt-1 group-hover:text-blue-600">
                  {tier.title}
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">{tier.detail}</p>
              </div>
              <div className="inline-flex items-center gap-2 text-sm font-semibold text-slate-900 group-hover:text-blue-600">
                <span>Start {tier.title}</span>
                <ArrowRight className="w-4 h-4" />
              </div>
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (step === 'PLAYING') {
    const activeQ =
      mode === 'online_duel' && activeRoom
        ? quizQuestions[activeRoom.currentQuestionIndex]
        : currentQuestion;
    const qIndex =
      mode === 'online_duel' && activeRoom ? activeRoom.currentQuestionIndex : currentIndex;
    const totalQ =
      mode === 'online_duel' && activeRoom ? activeRoom.questionIds.length : quizQuestions.length;

    const isHost = Boolean(activeRoom && userUid && activeRoom.hostId === userUid);
    const myOnlineAnswer = activeRoom
      ? isHost
        ? activeRoom.hostAnswer
        : activeRoom.guestAnswer
      : -1;
    const oppOnlineAnswer = activeRoom
      ? isHost
        ? activeRoom.guestAnswer
        : activeRoom.hostAnswer
      : -1;
    const revealed = mode === 'online_duel' ? myOnlineAnswer !== -1 : selectedOption !== null;
    const chosenIdx = mode === 'online_duel' ? myOnlineAnswer : selectedOption;

    if (!activeQ) {
      return (
        <div className="max-w-xl mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center">
          <p className="text-sm text-slate-600">Loading match questions...</p>
        </div>
      );
    }

    return (
      <div className="max-w-3xl mx-auto space-y-5">
        {/* Compact Game HUD */}
        <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="text-xs text-slate-600 flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-slate-900 tabular-nums">
              Question {qIndex + 1} of {totalQ}
            </span>
            <span aria-hidden="true">·</span>
            <span>{activeQ.categoryName}</span>
            <span aria-hidden="true">·</span>
            <span className="capitalize">{activeQ.difficulty}</span>
          </div>

          <div className="flex items-center gap-4">
            {mode === 'single' && (
              <span className="text-sm font-bold text-slate-900 tabular-nums">
                Score: {scoreP1}
              </span>
            )}
            {mode === 'local_duel' && (
              <div className="text-xs sm:text-sm font-semibold text-slate-900 tabular-nums flex items-center gap-3">
                <span className={!isP2Turn ? 'text-blue-600 underline' : ''}>
                  {profile?.displayName || 'P1'}: {scoreP1}
                </span>
                <span aria-hidden="true">·</span>
                <span className={isP2Turn ? 'text-blue-600 underline' : ''}>
                  {playerTwoName || 'P2'}: {scoreP2}
                </span>
              </div>
            )}
            {mode === 'online_duel' && activeRoom && (
              <div className="text-xs sm:text-sm font-semibold text-slate-900 tabular-nums flex items-center gap-3">
                <span>
                  {activeRoom.hostName}: {activeRoom.hostScore}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {activeRoom.guestName}: {activeRoom.guestScore}
                </span>
              </div>
            )}

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? 'Mute sound effects' : 'Enable sound effects'}
              className="p-2 text-slate-500 hover:text-slate-900 rounded-lg hover:bg-slate-100 cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            </button>

            <button
              type="button"
              onClick={() => {
                setActiveRoomId(null);
                setStep('HOME');
              }}
              className="text-xs font-medium text-slate-500 hover:text-rose-600 cursor-pointer"
            >
              Quit
            </button>
          </div>
        </div>

        {/* Progress Bar */}
        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-transform duration-200 origin-left"
            style={{ transform: `scaleX(${(qIndex + 1) / Math.max(1, totalQ)})` }}
          />
        </div>

        {/* Question Card */}
        <motion.div
          key={activeQ.id}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.16 }}
          className="bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6"
        >
          {mode === 'local_duel' && (
            <p className="text-xs font-semibold text-blue-600">
              Current Turn: {activePlayerLabel}
            </p>
          )}

          <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 leading-snug">
            {activeQ.prompt}
          </h2>

          <div className="space-y-3">
            {activeQ.options.map((optionText, idx) => {
              const isSelected = chosenIdx === idx;
              const isRight = idx === activeQ.correctIndex;

              let btnStyle =
                'bg-slate-50 border-slate-200 text-slate-900 hover:border-blue-500 hover:bg-blue-50/40';
              if (revealed) {
                if (isRight) {
                  btnStyle = 'bg-emerald-50 border-emerald-600 text-emerald-950';
                } else if (isSelected) {
                  btnStyle = 'bg-rose-50 border-rose-600 text-rose-950';
                } else {
                  btnStyle = 'bg-slate-50 border-slate-200 text-slate-400';
                }
              }

              return (
                <button
                  key={idx}
                  type="button"
                  disabled={revealed}
                  onClick={() => void handleAnswerSelect(idx)}
                  className={`w-full min-h-[52px] px-4 py-3.5 border rounded-xl text-left flex items-center justify-between gap-4 transition-colors cursor-pointer disabled:cursor-default ${btnStyle}`}
                >
                  <div className="flex items-center gap-3.5">
                    <span className="w-7 h-7 rounded-md bg-white border border-slate-300 text-xs font-mono font-bold text-slate-700 flex items-center justify-center shrink-0">
                      {OPTION_LETTERS[idx]}
                    </span>
                    <span className="text-sm sm:text-base font-medium">{optionText}</span>
                  </div>
                  {revealed && isRight && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 shrink-0">
                      <CheckCircle2 className="w-4 h-4" />
                      Correct
                    </span>
                  )}
                  {revealed && isSelected && !isRight && (
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700 shrink-0">
                      <XCircle className="w-4 h-4" />
                      Incorrect
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {revealed && (
            <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <p className="text-sm text-slate-600 leading-relaxed">{activeQ.explanation}</p>
              {mode === 'online_duel' && oppOnlineAnswer === -1 ? (
                <span className="text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
                  Waiting for opponent...
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleNextQuestion()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{qIndex + 1 >= totalQ ? 'View Score' : 'Next Question'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          )}
        </motion.div>
      </div>
    );
  }

  if (step === 'SCORE_SUMMARY') {
    return (
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-10">
          <div className="flex flex-col sm:flex-row items-center gap-8">
            <div className="w-28 h-28 rounded-xl overflow-hidden bg-slate-900 shrink-0">
              {!trophyImgFailed ? (
                <img
                  src="/src/assets/images/itrivia_trophy_emblem_1796133664175.jpg"
                  alt="Quiz ITrivia score trophy emblem"
                  referrerPolicy="no-referrer"
                  onError={() => setTrophyImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center">
                  <Award className="w-10 h-10 text-blue-400" />
                </div>
              )}
            </div>

            <div className="flex-1 text-center sm:text-left">
              <p className="text-xs font-medium text-slate-500 capitalize">
                {difficulty} Difficulty · {mode === 'single' ? '1 Player' : 'Multiplayer'}
              </p>
              <div className="mt-1 flex items-baseline justify-center sm:justify-start gap-3">
                <span className="font-display text-4xl sm:text-5xl font-extrabold text-slate-900 tabular-nums">
                  {scoreP1}/{totalScoreDenominator}
                </span>
                <span className="font-mono text-lg font-semibold text-blue-600 tabular-nums">
                  {accuracyPct}%
                </span>
              </div>
              <p className="mt-2 font-display text-lg font-semibold text-slate-800">
                {encouragementMessage}
              </p>

              {mode !== 'single' && (
                <p className="mt-1 text-sm text-slate-600 tabular-nums">
                  {playerTwoName || 'Opponent'} scored {scoreP2} ·{' '}
                  <span className="font-semibold text-slate-900">
                    {scoreP1 > scoreP2
                      ? `${profile?.displayName || 'Player 1'} wins!`
                      : scoreP2 > scoreP1
                        ? `${playerTwoName || 'Player 2'} wins!`
                        : 'Match tied!'}
                  </span>
                </p>
              )}

              <p className="mt-2 text-xs text-slate-500 tabular-nums">
                Completed in {durationSeconds}s ·{' '}
                {isSavingSession
                  ? 'Saving score record...'
                  : sessionSaveError
                    ? sessionSaveError
                    : 'Score record saved'}
              </p>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4">
            {reviews.length > 0 ? (
              <button
                type="button"
                onClick={() => setShowReviewList((v) => !v)}
                className="inline-flex items-center gap-2 text-sm font-medium text-slate-700 hover:text-slate-900 cursor-pointer"
              >
                {showReviewList ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                <span>{showReviewList ? 'Hide Answer Review' : 'Review Answers'}</span>
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={() => setStep('FEEDBACK')}
              className="inline-flex items-center gap-2 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
            >
              <span>Continue to Satisfaction Rating</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {showReviewList && reviews.length > 0 && (
          <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
            {reviews.map((rev, i) => (
              <div key={i} className="p-5 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-500">
                    Q{i + 1} · {rev.playerLabel}
                  </span>
                  <span
                    className={`font-semibold ${
                      rev.isCorrect ? 'text-emerald-700' : 'text-rose-700'
                    }`}
                  >
                    {rev.isCorrect ? 'Correct' : 'Incorrect'}
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-900">{rev.question.prompt}</p>
                <p className="text-xs text-slate-600">
                  Correct answer:{' '}
                  <span className="font-medium text-slate-900">
                    {rev.question.options[rev.question.correctIndex]}
                  </span>
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (step === 'FEEDBACK') {
    return (
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-2xl p-6 sm:p-8">
        <p className="text-xs font-medium text-slate-500">App Experience Feedback</p>
        <h2 className="font-display text-2xl font-bold text-slate-900 mt-1">
          Are you satisfied using this app?
        </h2>
        <p className="text-sm text-slate-600 mt-1">
          Your rating helps our team improve Quiz ITrivia questions and gameplay.
        </p>

        <form onSubmit={handleFeedbackSubmit} className="mt-6 space-y-5">
          <div>
            <p className="text-sm font-medium text-slate-700 mb-2">Select Star Rating</p>
            <div className="flex items-center gap-2">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`Rate ${star} out of 5 stars`}
                  className="p-2 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  <Star
                    className={`w-8 h-8 ${
                      star <= rating
                        ? 'text-amber-500 fill-amber-400'
                        : 'text-slate-300'
                    }`}
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-semibold text-slate-700 tabular-nums">
                {rating} / 5
              </span>
            </div>
          </div>

          <div>
            <label htmlFor="fb-comment" className="block text-sm font-medium text-slate-700 mb-1.5">
              Comments (optional)
            </label>
            <textarea
              id="fb-comment"
              rows={3}
              value={feedbackComment}
              onChange={(e) => setFeedbackComment(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.COMMENT_MAX}
              placeholder="Share what you liked or what IT topics we should add..."
              className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>

          <div className="flex items-center justify-between gap-3 pt-2">
            <button
              type="button"
              onClick={() => setStep('END_CHOICE')}
              className="px-4 py-2.5 text-sm font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              Skip
            </button>
            <button
              type="submit"
              disabled={isSubmittingFeedback}
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              {isSubmittingFeedback ? 'Submitting...' : 'Submit Feedback'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  // END_CHOICE
  return (
    <div className="max-w-md mx-auto bg-white border border-slate-200 rounded-2xl p-8 text-center space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900">
          {feedbackSaved ? 'Thank you for your feedback!' : 'Ready for another round?'}
        </h2>
        <p className="text-sm text-slate-600 mt-1.5">
          Your score of <span className="font-semibold text-slate-900 tabular-nums">{scoreP1}/{totalScoreDenominator}</span> has been recorded.
        </p>
      </div>

      <div className="space-y-3">
        <button
          type="button"
          onClick={() => {
            setActiveRoomId(null);
            setStep('DIFFICULTY_SELECT');
          }}
          className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>Play again</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setActiveRoomId(null);
            setStep('HOME');
          }}
          className="w-full px-6 py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
        >
          QUIT
        </button>
      </div>
    </div>
  );
}
