import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { AdminDashboard } from './components/AdminDashboard';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HistoryProfileView } from './components/HistoryProfileView';
import { LeaderboardView } from './components/LeaderboardView';
import { PlayerDashboard } from './components/PlayerDashboard';
import { TopBar } from './components/TopBar';
import { auth, googleProvider } from './lib/firebase';
import {
  DemoAccountType,
  getDemoState,
  getStoredDemoRole,
  setStoredDemoRole,
} from './services/demoService';
import {
  checkIsAdminUser,
  getUserProfile,
  seedDefaultQuestionBank,
  subscribeCategories,
  subscribePublicLeaderboard,
  subscribeQuestions,
  subscribeUserFeedback,
  subscribeUserSessions,
  upsertUserProfile,
} from './services/firestoreService';
import {
  AppPage,
  Category,
  FeedbackRecord,
  Question,
  QuizSession,
  UserProfile,
} from './types/itrivia';

function QuizITriviaApp() {
  const [currentPage, setCurrentPage] = useState<AppPage>('play');
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [openAuthRequested, setOpenAuthRequested] = useState(false);

  // Demo account state
  const [demoRole, setDemoRole] = useState<DemoAccountType | null>(() => getStoredDemoRole());
  const [demoVersion, setDemoVersion] = useState(0);

  // Firestore synchronized collections
  const [categories, setCategories] = useState<Category[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [leaderboardSessions, setLeaderboardSessions] = useState<QuizSession[]>([]);
  const [userSessions, setUserSessions] = useState<QuizSession[]>([]);
  const [userFeedback, setUserFeedback] = useState<FeedbackRecord[]>([]);

  const isDemoMode = Boolean(!firebaseUser && demoRole);
  const demoState = isDemoMode && demoRole ? getDemoState(demoRole) : null;

  const activeUid = firebaseUser?.uid || demoState?.profile.uid || null;
  const activeEmail = firebaseUser?.email || demoState?.profile.email || null;
  const activeProfile = firebaseUser ? profile : demoState?.profile || null;
  const activeIsAdmin = firebaseUser ? isAdmin : demoRole === 'admin';

  const activeCategories = isDemoMode && demoState ? demoState.categories : categories;
  const activeQuestions = isDemoMode && demoState ? demoState.questions : questions;
  const activeLeaderboard =
    isDemoMode && demoState
      ? [...demoState.sessions].sort((a, b) => {
          if (b.accuracy !== a.accuracy) return b.accuracy - a.accuracy;
          if (b.score !== a.score) return b.score - a.score;
          return a.durationSeconds - b.durationSeconds;
        })
      : leaderboardSessions;
  const activeUserSessions =
    isDemoMode && demoState && activeUid
      ? demoState.sessions.filter((s) => s.userId === activeUid)
      : userSessions;
  const activeUserFeedback =
    isDemoMode && demoState && activeUid
      ? demoState.feedback.filter((f) => f.userId === activeUid)
      : userFeedback;

  const refreshDemoData = useCallback(() => {
    setDemoVersion((v) => v + 1);
  }, []);

  // Keep demoVersion read so TypeScript never flags unused variable
  void demoVersion;

  const refreshProfile = useCallback(async (user: User) => {
    const [adminFlag, prof] = await Promise.all([
      checkIsAdminUser(user.uid, user.email),
      getUserProfile(user.uid),
    ]);
    setIsAdmin(adminFlag);
    setProfile(prof);
    return { adminFlag, prof };
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setDemoRole(null);
        setStoredDemoRole(null);
        try {
          const { adminFlag } = await refreshProfile(user);
          if (adminFlag) {
            void seedDefaultQuestionBank(user.uid);
          }
        } catch (err) {
          console.error('Failed loading user profile:', err);
        }
      } else {
        setProfile(null);
        setIsAdmin(false);
        setCategories([]);
        setQuestions([]);
        setLeaderboardSessions([]);
        setUserSessions([]);
        setUserFeedback([]);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [refreshProfile]);

  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    const unsubCats = subscribeCategories(isAdmin, setCategories);
    const unsubQs = subscribeQuestions(isAdmin, setQuestions);
    const unsubLb = subscribePublicLeaderboard(setLeaderboardSessions);
    const unsubMySessions = subscribeUserSessions(firebaseUser.uid, setUserSessions);
    const unsubMyFb = subscribeUserFeedback(firebaseUser.uid, setUserFeedback);

    return () => {
      unsubCats();
      unsubQs();
      unsubLb();
      unsubMySessions();
      unsubMyFb();
    };
  }, [authReady, firebaseUser, isAdmin]);

  const handleGoogleSignIn = async (form: {
    displayName: string;
    termsAccepted: boolean;
    ageVerified: boolean;
  }): Promise<boolean> => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      const user = cred.user;
      setDemoRole(null);
      setStoredDemoRole(null);

      const resolvedName =
        form.displayName.trim() ||
        user.displayName ||
        user.email?.split('@')[0] ||
        'IT Player';
      const saved = await upsertUserProfile({
        uid: user.uid,
        email: user.email || '',
        displayName: resolvedName,
        termsAccepted: form.termsAccepted,
        ageVerified: form.ageVerified,
      });
      setProfile(saved);
      const adminFlag = await checkIsAdminUser(user.uid, user.email);
      setIsAdmin(adminFlag);
      if (adminFlag) {
        void seedDefaultQuestionBank(user.uid);
      }
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Google Sign-In failed.';
      setAuthError(msg);
      return false;
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleCompleteProfile = async (form: {
    displayName: string;
    termsAccepted: boolean;
    ageVerified: boolean;
  }): Promise<boolean> => {
    if (!firebaseUser) return false;
    setIsSigningIn(true);
    setAuthError(null);
    try {
      const saved = await upsertUserProfile({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        displayName: form.displayName,
        termsAccepted: form.termsAccepted,
        ageVerified: form.ageVerified,
      });
      setProfile(saved);
      return true;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Unable to save profile.';
      setAuthError(msg);
      return false;
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleDemoSignIn = (role: DemoAccountType) => {
    setAuthError(null);
    setDemoRole(role);
    setStoredDemoRole(role);
    refreshDemoData();
  };

  const handleSignOut = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setDemoRole(null);
    setStoredDemoRole(null);
    setCurrentPage('play');
  };

  const handleOpenAuth = () => {
    setCurrentPage('play');
    setOpenAuthRequested(true);
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
      <TopBar
        currentPage={currentPage}
        onNavigate={setCurrentPage}
        userEmail={activeEmail}
        profile={activeProfile}
        isAdmin={activeIsAdmin}
        onOpenAuth={handleOpenAuth}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-6 py-8">
        {!authReady ? (
          <div className="max-w-3xl mx-auto bg-white border border-slate-200 rounded-xl p-10 text-center text-sm text-slate-500">
            Connecting to Quiz ITrivia...
          </div>
        ) : (
          <>
            {currentPage === 'play' && (
              <PlayerDashboard
                userUid={activeUid}
                userEmail={activeEmail}
                profile={activeProfile}
                categories={activeCategories}
                questions={activeQuestions}
                isSigningIn={isSigningIn}
                isDemoMode={isDemoMode}
                authError={authError}
                openAuthRequested={openAuthRequested}
                onClearOpenAuth={() => setOpenAuthRequested(false)}
                onGoogleSignIn={handleGoogleSignIn}
                onCompleteProfile={handleCompleteProfile}
                onDemoSignIn={handleDemoSignIn}
                onDemoChange={refreshDemoData}
                onSignOut={handleSignOut}
              />
            )}

            {currentPage === 'leaderboard' && (
              <LeaderboardView
                sessions={activeLeaderboard}
                isSignedIn={Boolean(activeUid)}
                onPromptSignIn={handleOpenAuth}
              />
            )}

            {currentPage === 'history' && (
              <HistoryProfileView
                profile={activeProfile}
                sessions={activeUserSessions}
                feedbackList={activeUserFeedback}
                categories={activeCategories}
                isSignedIn={Boolean(activeUid)}
                isDemoMode={isDemoMode}
                onDemoChange={refreshDemoData}
                onPromptSignIn={handleOpenAuth}
                onProfileUpdated={async () => {
                  if (firebaseUser) {
                    await refreshProfile(firebaseUser);
                  }
                }}
              />
            )}

            {currentPage === 'admin' && (
              <AdminDashboard
                userUid={activeUid}
                userEmail={activeEmail}
                profile={activeProfile}
                isAdmin={activeIsAdmin}
                isDemoMode={isDemoMode}
                demoUsers={demoState?.users || []}
                demoSessions={demoState?.sessions || []}
                demoFeedback={demoState?.feedback || []}
                categories={activeCategories}
                questions={activeQuestions}
                onPromptSignIn={handleOpenAuth}
                onDemoSignIn={handleDemoSignIn}
                onDemoChange={refreshDemoData}
                onSignOut={handleSignOut}
              />
            )}
          </>
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 px-4 sm:px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>Quiz ITrivia · IT Related Trivia Game</span>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setCurrentPage('play')}
              className="hover:text-slate-800 cursor-pointer"
            >
              Play
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('leaderboard')}
              className="hover:text-slate-800 cursor-pointer"
            >
              Leaderboard
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('history')}
              className="hover:text-slate-800 cursor-pointer"
            >
              History
            </button>
            <button
              type="button"
              onClick={() => setCurrentPage('admin')}
              className="hover:text-slate-800 cursor-pointer"
            >
              Admin
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <QuizITriviaApp />
    </ErrorBoundary>
  );
}
