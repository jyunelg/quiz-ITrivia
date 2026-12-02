import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Database,
  Edit3,
  FolderKanban,
  LogOut,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  DemoAccountType,
  demoAdminReviewFeedback,
  demoAdminUpdateUser,
  demoCreateCategory,
  demoCreateQuestion,
  demoDeleteCategory,
  demoDeleteQuestion,
  demoDeleteSession,
  demoUpdateCategory,
  demoUpdateQuestion,
} from '../services/demoService';
import {
  adminReviewFeedback,
  adminUpdateUserAccount,
  createCategory,
  createQuestion,
  deleteCategory,
  deleteQuestion,
  deleteQuizSession,
  seedDefaultQuestionBank,
  subscribeAllFeedback,
  subscribeAllSessions,
  subscribeAllUsers,
  updateCategory,
  updateQuestion,
} from '../services/firestoreService';
import {
  AccountStatus,
  BLUEPRINT_LIMITS,
  Category,
  DifficultyLevel,
  FeedbackRecord,
  FeedbackStatus,
  Question,
  QuizSession,
  UserProfile,
  UserRole,
} from '../types/itrivia';

type AdminTab = 'users' | 'game' | 'analytics';

interface AdminDashboardProps {
  userUid: string | null;
  userEmail: string | null;
  profile: UserProfile | null;
  isAdmin: boolean;
  isDemoMode: boolean;
  demoUsers: UserProfile[];
  demoSessions: QuizSession[];
  demoFeedback: FeedbackRecord[];
  categories: Category[];
  questions: Question[];
  onPromptSignIn: () => void;
  onDemoSignIn: (role: DemoAccountType) => void;
  onDemoChange: () => void;
  onSignOut: () => Promise<void>;
}

function formatDate(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
    }
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    return (ts as { toDate: () => Date }).toDate().toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
  }
  return 'Recent';
}

export function AdminDashboard({
  userUid,
  userEmail,
  profile,
  isAdmin,
  isDemoMode,
  demoUsers,
  demoSessions,
  demoFeedback,
  categories,
  questions,
  onPromptSignIn,
  onDemoSignIn,
  onDemoChange,
  onSignOut,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('users');
  const [adminConfirmedAge, setAdminConfirmedAge] = useState(true);

  // Admin collections
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [allSessions, setAllSessions] = useState<QuizSession[]>([]);
  const [allFeedback, setAllFeedback] = useState<FeedbackRecord[]>([]);
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  // User management filters & editing
  const [userSearch, setUserSearch] = useState('');
  const [userRoleFilter, setUserRoleFilter] = useState<'all' | UserRole>('all');
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserRole, setEditUserRole] = useState<UserRole>('player');
  const [editUserStatus, setEditUserStatus] = useState<AccountStatus>('active');
  const [savingUser, setSavingUser] = useState(false);

  // Game management: Categories
  const [gameSubTab, setGameSubTab] = useState<'questions' | 'categories'>('questions');
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [savingCat, setSavingCat] = useState(false);

  // Game management: Questions
  const [qSearch, setQSearch] = useState('');
  const [qDiffFilter, setQDiffFilter] = useState<'all' | DifficultyLevel>('all');
  const [qCatFilter, setQCatFilter] = useState<string>('all');
  const [showQModal, setShowQModal] = useState(false);
  const [editingQ, setEditingQ] = useState<Question | null>(null);
  const [qPrompt, setQPrompt] = useState('');
  const [qOpt0, setQOpt0] = useState('');
  const [qOpt1, setQOpt1] = useState('');
  const [qOpt2, setQOpt2] = useState('');
  const [qOpt3, setQOpt3] = useState('');
  const [qCorrect, setQCorrect] = useState(0);
  const [qDifficulty, setQDifficulty] = useState<DifficultyLevel>('easy');
  const [qCategoryId, setQCategoryId] = useState('');
  const [qExplanation, setQExplanation] = useState('');
  const [qIsActive, setQIsActive] = useState(true);
  const [savingQ, setSavingQ] = useState(false);
  const [qError, setQError] = useState<string | null>(null);

  // Feedback review modal/inline state
  const [reviewingFb, setReviewingFb] = useState<FeedbackRecord | null>(null);
  const [fbStatus, setFbStatus] = useState<FeedbackStatus>('reviewed');
  const [fbNote, setFbNote] = useState('');
  const [savingFb, setSavingFb] = useState(false);

  useEffect(() => {
    if (!isAdmin || !userUid) return;
    if (isDemoMode) {
      setUsers(demoUsers);
      setAllSessions(demoSessions);
      setAllFeedback(demoFeedback);
      return;
    }
    const unsubUsers = subscribeAllUsers(setUsers);
    const unsubSessions = subscribeAllSessions(setAllSessions);
    const unsubFeedback = subscribeAllFeedback(setAllFeedback);
    return () => {
      unsubUsers();
      unsubSessions();
      unsubFeedback();
    };
  }, [isAdmin, userUid, isDemoMode, demoUsers, demoSessions, demoFeedback]);

  // Filtered lists
  const filteredUsers = useMemo(() => {
    return users.filter((u) => {
      const matchesRole = userRoleFilter === 'all' || u.role === userRoleFilter;
      const term = userSearch.trim().toLowerCase();
      const matchesSearch =
        !term ||
        u.displayName.toLowerCase().includes(term) ||
        u.email.toLowerCase().includes(term);
      return matchesRole && matchesSearch;
    });
  }, [users, userRoleFilter, userSearch]);

  const filteredQuestions = useMemo(() => {
    return questions.filter((q) => {
      const matchesDiff = qDiffFilter === 'all' || q.difficulty === qDiffFilter;
      const matchesCat = qCatFilter === 'all' || q.categoryId === qCatFilter;
      const term = qSearch.trim().toLowerCase();
      const matchesSearch =
        !term ||
        q.prompt.toLowerCase().includes(term) ||
        q.categoryName.toLowerCase().includes(term);
      return matchesDiff && matchesCat && matchesSearch;
    });
  }, [questions, qDiffFilter, qCatFilter, qSearch]);

  const analyticsStats = useMemo(() => {
    const totalPlays = allSessions.length;
    const avgAccuracy =
      totalPlays > 0
        ? Math.round(allSessions.reduce((acc, s) => acc + s.accuracy, 0) / totalPlays)
        : 0;
    const avgRating =
      allFeedback.length > 0
        ? (allFeedback.reduce((acc, f) => acc + f.rating, 0) / allFeedback.length).toFixed(1)
        : '—';
    return {
      totalPlays,
      avgAccuracy,
      totalPlayers: users.length,
      avgRating,
    };
  }, [allSessions, allFeedback, users.length]);

  // Admin Login / Verification Gate
  if (!userUid || !userEmail) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-2xl p-8 space-y-5">
        <div className="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
          <ShieldCheck className="w-6 h-6" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold text-slate-900">Admin Login</h1>
          <p className="text-sm text-slate-600 mt-1">
            Sign in with your verified administrator Google account and confirm age/role
            verification to access Quiz ITrivia management tools.
          </p>
        </div>

        <label className="flex items-start gap-3 text-sm text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={adminConfirmedAge}
            onChange={(e) => setAdminConfirmedAge(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600"
          />
          <span>Age verification (18+) and authorized administrator confirmation</span>
        </label>

        <button
          type="button"
          disabled={!adminConfirmedAge}
          onClick={onPromptSignIn}
          className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-slate-300 text-white text-sm font-semibold rounded-xl transition-colors cursor-pointer"
        >
          Continue to Admin Sign In
        </button>

        <button
          type="button"
          disabled={!adminConfirmedAge}
          onClick={() => onDemoSignIn('admin')}
          className="w-full py-3 bg-slate-100 hover:bg-slate-200 disabled:bg-slate-100 text-slate-800 text-sm font-semibold rounded-xl transition-colors cursor-pointer"
        >
          Sign in as Demo Admin
        </button>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-2xl p-8 space-y-4">
        <div className="w-12 h-12 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="font-display text-2xl font-bold text-slate-900">
          Administrator Access Required
        </h1>
        <p className="text-sm text-slate-600 leading-relaxed">
          You are currently signed in as <span className="font-semibold text-slate-900">{userEmail}</span>{' '}
          with role <span className="font-semibold">{profile?.role || 'player'}</span>. Only
          authorized administrators can manage users, IT questions, and analytics reports.
        </p>
        <p className="text-xs text-slate-500">
          An existing administrator can promote your account in User Management.
        </p>
      </div>
    );
  }

  // Handlers
  const handleSeedBank = async () => {
    if (isDemoMode) {
      setSeedMessage('Demo Question Bank is already loaded with 6 categories and 42 questions.');
      return;
    }
    setSeeding(true);
    setSeedMessage(null);
    try {
      const res = await seedDefaultQuestionBank(userUid);
      setSeedMessage(
        `Synced IT Question Bank: ${res.categoriesAdded} categories and ${res.questionsAdded} questions added.`
      );
    } finally {
      setSeeding(false);
    }
  };

  const openEditUser = (u: UserProfile) => {
    setEditingUser(u);
    setEditUserName(u.displayName);
    setEditUserRole(u.role);
    setEditUserStatus(u.accountStatus);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setSavingUser(true);
    try {
      if (isDemoMode) {
        demoAdminUpdateUser({
          uid: editingUser.uid,
          role: editUserRole,
          accountStatus: editUserStatus,
          displayName: editUserName,
        });
        onDemoChange();
      } else {
        await adminUpdateUserAccount({
          targetUser: editingUser,
          role: editUserRole,
          accountStatus: editUserStatus,
          displayName: editUserName,
          adminUid: userUid,
        });
      }
      setEditingUser(null);
    } finally {
      setSavingUser(false);
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (catName.trim().length < BLUEPRINT_LIMITS.CATEGORY_NAME_MIN) return;
    setSavingCat(true);
    try {
      if (isDemoMode) {
        if (editingCat) {
          demoUpdateCategory(editingCat.id, catName, catDesc, editingCat.isActive);
          setEditingCat(null);
        } else {
          demoCreateCategory(catName, catDesc, userUid);
        }
        onDemoChange();
      } else if (editingCat) {
        await updateCategory({
          id: editingCat.id,
          name: catName,
          description: catDesc,
          isActive: editingCat.isActive,
        });
        setEditingCat(null);
      } else {
        await createCategory({
          name: catName,
          description: catDesc,
          createdBy: userUid,
        });
      }
      setCatName('');
      setCatDesc('');
    } finally {
      setSavingCat(false);
    }
  };

  const openNewQuestionModal = () => {
    setEditingQ(null);
    setQPrompt('');
    setQOpt0('');
    setQOpt1('');
    setQOpt2('');
    setQOpt3('');
    setQCorrect(0);
    setQDifficulty('easy');
    setQCategoryId(categories[0]?.id || '');
    setQExplanation('');
    setQIsActive(true);
    setQError(null);
    setShowQModal(true);
  };

  const openEditQuestionModal = (q: Question) => {
    setEditingQ(q);
    setQPrompt(q.prompt);
    setQOpt0(q.options[0]);
    setQOpt1(q.options[1]);
    setQOpt2(q.options[2]);
    setQOpt3(q.options[3]);
    setQCorrect(q.correctIndex);
    setQDifficulty(q.difficulty);
    setQCategoryId(q.categoryId);
    setQExplanation(q.explanation);
    setQIsActive(q.isActive);
    setQError(null);
    setShowQModal(true);
  };

  const handleSaveQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    setQError(null);
    if (qPrompt.trim().length < BLUEPRINT_LIMITS.PROMPT_MIN) {
      setQError(`Question prompt must be at least ${BLUEPRINT_LIMITS.PROMPT_MIN} characters.`);
      return;
    }
    if (!qOpt0.trim() || !qOpt1.trim() || !qOpt2.trim() || !qOpt3.trim()) {
      setQError('All four options A, B, C, and D are required.');
      return;
    }
    const cat = categories.find((c) => c.id === qCategoryId);
    if (!cat) {
      setQError('Please select a saved Firestore category (or seed default categories first).');
      return;
    }

    setSavingQ(true);
    try {
      const options: [string, string, string, string] = [qOpt0, qOpt1, qOpt2, qOpt3];
      if (isDemoMode) {
        if (editingQ) {
          demoUpdateQuestion({
            id: editingQ.id,
            prompt: qPrompt,
            options,
            correctIndex: qCorrect,
            difficulty: qDifficulty,
            categoryId: cat.id,
            categoryName: cat.name,
            explanation: qExplanation,
            isActive: qIsActive,
          });
        } else {
          demoCreateQuestion({
            prompt: qPrompt,
            options,
            correctIndex: qCorrect,
            difficulty: qDifficulty,
            categoryId: cat.id,
            categoryName: cat.name,
            explanation: qExplanation,
            createdBy: userUid,
          });
        }
        onDemoChange();
      } else if (editingQ) {
        await updateQuestion({
          id: editingQ.id,
          prompt: qPrompt,
          options,
          correctIndex: qCorrect,
          difficulty: qDifficulty,
          categoryId: cat.id,
          categoryName: cat.name,
          explanation: qExplanation,
          isActive: qIsActive,
        });
      } else {
        await createQuestion({
          prompt: qPrompt,
          options,
          correctIndex: qCorrect,
          difficulty: qDifficulty,
          categoryId: cat.id,
          categoryName: cat.name,
          explanation: qExplanation,
          createdBy: userUid,
        });
      }
      setShowQModal(false);
    } finally {
      setSavingQ(false);
    }
  };

  const handleSaveFeedbackReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewingFb) return;
    setSavingFb(true);
    try {
      if (isDemoMode) {
        demoAdminReviewFeedback(reviewingFb.id, fbStatus, fbNote);
        onDemoChange();
      } else {
        await adminReviewFeedback({
          id: reviewingFb.id,
          status: fbStatus,
          adminNote: fbNote,
        });
      }
      setReviewingFb(null);
    } finally {
      setSavingFb(false);
    }
  };

  const handleDeleteCat = async (id: string) => {
    if (isDemoMode) {
      demoDeleteCategory(id);
      onDemoChange();
    } else {
      await deleteCategory(id);
    }
  };

  const handleDeleteQuestion = async (id: string) => {
    if (isDemoMode) {
      demoDeleteQuestion(id);
      onDemoChange();
    } else {
      await deleteQuestion(id);
    }
  };

  const handleDeleteSession = async (id: string) => {
    if (isDemoMode) {
      demoDeleteSession(id);
      onDemoChange();
    } else {
      await deleteQuizSession(id);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Admin Sidebar */}
      <aside className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-4 space-y-6">
        <div className="px-2 pt-1">
          <p className="text-xs font-medium text-slate-500">Admin Console</p>
          <h1 className="font-display text-lg font-bold text-slate-900 mt-0.5">
            Quiz ITrivia Control
          </h1>
          <p className="text-xs text-slate-500 truncate mt-0.5">{userEmail}</p>
        </div>

        <nav className="space-y-1">
          <button
            type="button"
            onClick={() => setActiveTab('users')}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
              activeTab === 'users'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>User Management</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('game')}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
              activeTab === 'game'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <FolderKanban className="w-4 h-4 shrink-0" />
            <span>Game Management</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('analytics')}
            className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm font-medium rounded-lg transition-colors cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-700 hover:bg-slate-50'
            }`}
          >
            <BarChart3 className="w-4 h-4 shrink-0" />
            <span>Analytics &amp; Reports</span>
          </button>
        </nav>

        <div className="pt-4 border-t border-slate-100 space-y-2">
          <button
            type="button"
            onClick={() => void handleSeedBank()}
            disabled={seeding}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-400 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <Database className="w-3.5 h-3.5" />
            <span>{seeding ? 'Seeding Bank...' : 'Seed IT Question Bank'}</span>
          </button>

          <button
            type="button"
            onClick={() => void onSignOut()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold rounded-lg transition-colors cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>LOGOUT</span>
          </button>
        </div>

        {seedMessage && (
          <p className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg p-2.5">
            {seedMessage}
          </p>
        )}
      </aside>

      {/* Main Content Area */}
      <div className="lg:col-span-9 space-y-6">
        {activeTab === 'users' && (
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="p-5 sm:p-6 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  User Management
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  View players · Manage accounts · Assign User Roles
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={userSearch}
                    onChange={(e) => setUserSearch(e.target.value)}
                    placeholder="Search name or email..."
                    className="pl-9 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                </div>
                <select
                  value={userRoleFilter}
                  onChange={(e) => setUserRoleFilter(e.target.value as 'all' | UserRole)}
                  className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option value="all">All Roles</option>
                  <option value="player">Players</option>
                  <option value="admin">Admins</option>
                </select>
              </div>
            </div>

            {filteredUsers.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No user accounts match the current filter.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-3 px-4">Player</th>
                      <th className="py-3 px-4">Email</th>
                      <th className="py-3 px-4">Role</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Games</th>
                      <th className="py-3 px-4 text-right">Best</th>
                      <th className="py-3 px-4 text-right">Manage</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredUsers.map((u) => (
                      <tr key={u.uid} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 font-medium text-slate-900">{u.displayName}</td>
                        <td className="py-3 px-4 text-slate-600 text-xs">{u.email}</td>
                        <td className="py-3 px-4 capitalize text-xs font-semibold text-slate-800">
                          {u.role}
                        </td>
                        <td className="py-3 px-4 capitalize text-xs">
                          <span
                            className={
                              u.accountStatus === 'active'
                                ? 'text-emerald-700 font-medium'
                                : 'text-rose-700 font-medium'
                            }
                          >
                            {u.accountStatus}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {u.gamesPlayed}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700">
                          {u.bestScore}%
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => openEditUser(u)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline cursor-pointer"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {activeTab === 'game' && (
          <div className="space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-slate-900">
                  Game Management
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Manage IT Questions (add, edit, delete) and Question Categories
                </p>
              </div>

              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                <button
                  type="button"
                  onClick={() => setGameSubTab('questions')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    gameSubTab === 'questions'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Questions ({questions.length})
                </button>
                <button
                  type="button"
                  onClick={() => setGameSubTab('categories')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                    gameSubTab === 'categories'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Categories ({categories.length})
                </button>
              </div>
            </div>

            {gameSubTab === 'categories' ? (
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <form
                  onSubmit={handleSaveCategory}
                  className="md:col-span-5 bg-white border border-slate-200 rounded-xl p-5 space-y-4"
                >
                  <h3 className="font-display text-base font-bold text-slate-900">
                    {editingCat ? 'Edit Category' : 'Add Question Category'}
                  </h3>
                  <div>
                    <label htmlFor="cat-name" className="block text-xs font-medium text-slate-700 mb-1">
                      Category Name
                    </label>
                    <input
                      id="cat-name"
                      type="text"
                      required
                      value={catName}
                      onChange={(e) => setCatName(e.target.value)}
                      maxLength={BLUEPRINT_LIMITS.CATEGORY_NAME_MAX}
                      placeholder="e.g., Artificial Intelligence"
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div>
                    <label htmlFor="cat-desc" className="block text-xs font-medium text-slate-700 mb-1">
                      Description
                    </label>
                    <textarea
                      id="cat-desc"
                      rows={3}
                      value={catDesc}
                      onChange={(e) => setCatDesc(e.target.value)}
                      maxLength={BLUEPRINT_LIMITS.CATEGORY_DESC_MAX}
                      placeholder="Brief scope of IT topics covered..."
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      disabled={savingCat}
                      className="flex-1 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      {savingCat
                        ? 'Saving...'
                        : editingCat
                          ? 'Update Category'
                          : 'Create Category'}
                    </button>
                    {editingCat && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingCat(null);
                          setCatName('');
                          setCatDesc('');
                        }}
                        className="px-3 py-2 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
                      >
                        Cancel
                      </button>
                    )}
                  </div>
                </form>

                <div className="md:col-span-7 bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
                  {categories.length === 0 ? (
                    <div className="p-6 text-center text-sm text-slate-500">
                      No Firestore categories yet. Click "Seed IT Question Bank" or add one on the
                      left.
                    </div>
                  ) : (
                    categories.map((cat) => (
                      <div key={cat.id} className="p-4 flex items-start justify-between gap-4">
                        <div>
                          <div className="flex items-center gap-2">
                            <p className="font-semibold text-sm text-slate-900">{cat.name}</p>
                            <span className="text-xs text-slate-500">
                              · {cat.isActive ? 'Active' : 'Hidden'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-600 mt-1">{cat.description}</p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingCat(cat);
                              setCatName(cat.name);
                              setCatDesc(cat.description);
                            }}
                            className="p-1.5 text-slate-500 hover:text-blue-600 cursor-pointer"
                            aria-label="Edit category"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteCat(cat.id)}
                            className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                            aria-label="Delete category"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ) : (
              <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
                <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={qSearch}
                      onChange={(e) => setQSearch(e.target.value)}
                      placeholder="Search questions..."
                      className="px-3 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                    />
                    <select
                      value={qDiffFilter}
                      onChange={(e) => setQDiffFilter(e.target.value as 'all' | DifficultyLevel)}
                      className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="all">All Difficulties</option>
                      <option value="easy">Easy</option>
                      <option value="medium">Medium</option>
                      <option value="hard">Hard</option>
                    </select>
                    <select
                      value={qCatFilter}
                      onChange={(e) => setQCatFilter(e.target.value)}
                      className="px-2.5 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg"
                    >
                      <option value="all">All Categories</option>
                      {categories.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={openNewQuestionModal}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Add Question</span>
                  </button>
                </div>

                {filteredQuestions.length === 0 ? (
                  <div className="p-8 text-center text-sm text-slate-500">
                    No Firestore questions found. Click "Seed IT Question Bank" in the sidebar to
                    populate 42 IT questions or click "Add Question".
                  </div>
                ) : (
                  <div className="divide-y divide-slate-100">
                    {filteredQuestions.map((q) => (
                      <div
                        key={q.id}
                        className="p-4 sm:p-5 flex items-start justify-between gap-4 hover:bg-slate-50/60"
                      >
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="font-semibold text-blue-600 capitalize">
                              {q.difficulty}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{q.categoryName}</span>
                            <span aria-hidden="true">·</span>
                            <span>{q.isActive ? 'Active' : 'Inactive'}</span>
                          </div>
                          <p className="text-sm font-semibold text-slate-900">{q.prompt}</p>
                          <p className="text-xs text-emerald-700">
                            Answer: {q.options[q.correctIndex]}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => openEditQuestionModal(q)}
                            className="p-1.5 text-slate-500 hover:text-blue-600 cursor-pointer"
                            aria-label="Edit question"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteQuestion(q.id)}
                            className="p-1.5 text-slate-500 hover:text-rose-600 cursor-pointer"
                            aria-label="Delete question"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {activeTab === 'analytics' && (
          <div className="space-y-6">
            {/* KPI Summary Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Total Games Played</p>
                <p className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {analyticsStats.totalPlays}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Average Accuracy</p>
                <p className="font-display text-2xl font-bold text-blue-600 tabular-nums mt-1">
                  {analyticsStats.avgAccuracy}%
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Registered Accounts</p>
                <p className="font-display text-2xl font-bold text-slate-900 tabular-nums mt-1">
                  {analyticsStats.totalPlayers}
                </p>
              </div>
              <div className="bg-white border border-slate-200 rounded-xl p-4">
                <p className="text-xs text-slate-500">Satisfaction Rating</p>
                <p className="font-display text-2xl font-bold text-amber-600 tabular-nums mt-1">
                  {analyticsStats.avgRating} / 5
                </p>
              </div>
            </div>

            {/* Player Scores Table */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Player Scores Report
                </h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {allSessions.length} records
                </span>
              </div>
              {allSessions.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No player score records saved yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                        <th className="py-2.5 px-4">Player</th>
                        <th className="py-2.5 px-4">Mode &amp; Tier</th>
                        <th className="py-2.5 px-4">Category</th>
                        <th className="py-2.5 px-4 text-right">Score</th>
                        <th className="py-2.5 px-4 text-right">Accuracy</th>
                        <th className="py-2.5 px-4 text-right">Date</th>
                        <th className="py-2.5 px-4 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {allSessions.map((s) => (
                        <tr key={s.id} className="hover:bg-slate-50/70">
                          <td className="py-3 px-4 font-medium text-slate-900">{s.playerName}</td>
                          <td className="py-3 px-4 text-xs capitalize text-slate-600">
                            {s.difficulty} · {s.mode.replace('_', ' ')}
                          </td>
                          <td className="py-3 px-4 text-xs text-slate-600">{s.categoryName}</td>
                          <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums">
                            {s.score}/{s.totalQuestions}
                          </td>
                          <td className="py-3 px-4 text-right font-mono text-blue-600 tabular-nums">
                            {s.accuracy}%
                          </td>
                          <td className="py-3 px-4 text-right text-xs text-slate-500 whitespace-nowrap">
                            {formatDate(s.createdAt)}
                          </td>
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeleteSession(s.id)}
                              aria-label="Delete score record"
                              className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Player Feedback Table */}
            <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
                <h2 className="font-display text-lg font-bold text-slate-900">
                  Player Satisfaction Feedback
                </h2>
                <span className="text-xs font-mono text-slate-500 tabular-nums">
                  {allFeedback.length} reviews
                </span>
              </div>
              {allFeedback.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No player feedback submitted yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-100">
                  {allFeedback.map((fb) => (
                    <div key={fb.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <span className="font-semibold text-slate-900">{fb.playerName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 font-mono font-semibold text-amber-600 tabular-nums">
                            <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-500" />
                            {fb.rating}/5
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">
                            {fb.status === 'reviewed' ? 'Reviewed' : 'New'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatDate(fb.createdAt)}</span>
                        </div>
                        <p className="text-sm text-slate-700">
                          {fb.comment || 'No written comment.'}
                        </p>
                        {fb.adminNote && (
                          <p className="text-xs text-slate-500">Note: {fb.adminNote}</p>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setReviewingFb(fb);
                          setFbStatus(fb.status === 'new' ? 'reviewed' : fb.status);
                          setFbNote(fb.adminNote || '');
                        }}
                        className="px-3.5 py-2 text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-800 rounded-lg cursor-pointer shrink-0"
                      >
                        Review / Update
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* Edit User Modal */}
      {editingUser && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Manage Player Account
              </h3>
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveUser} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  value={editUserName}
                  onChange={(e) => setEditUserName(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    User Role
                  </label>
                  <select
                    value={editUserRole}
                    onChange={(e) => setEditUserRole(e.target.value as UserRole)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="player">Player</option>
                    <option value="admin">Admin</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Account Status
                  </label>
                  <select
                    value={editUserStatus}
                    onChange={(e) => setEditUserStatus(e.target.value as AccountStatus)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="active">Active</option>
                    <option value="suspended">Suspended</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                disabled={savingUser}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                <Check className="w-4 h-4" />
                <span>{savingUser ? 'Saving...' : 'Save Account Changes'}</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Question Modal */}
      {showQModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white border border-slate-200 rounded-xl max-w-xl w-full p-6 space-y-4 my-8">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                {editingQ ? 'Edit IT Question' : 'Add New IT Question'}
              </h3>
              <button
                type="button"
                onClick={() => setShowQModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveQuestion} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Question Prompt
                </label>
                <textarea
                  rows={2}
                  required
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.PROMPT_MAX}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {[
                  { label: 'Option A', val: qOpt0, set: setQOpt0 },
                  { label: 'Option B', val: qOpt1, set: setQOpt1 },
                  { label: 'Option C', val: qOpt2, set: setQOpt2 },
                  { label: 'Option D', val: qOpt3, set: setQOpt3 },
                ].map((opt, idx) => (
                  <div key={idx}>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      {opt.label}
                    </label>
                    <input
                      type="text"
                      required
                      value={opt.val}
                      onChange={(e) => opt.set(e.target.value)}
                      maxLength={BLUEPRINT_LIMITS.OPTION_MAX}
                      className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                    />
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Correct Option
                  </label>
                  <select
                    value={qCorrect}
                    onChange={(e) => setQCorrect(Number(e.target.value))}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value={0}>Option A</option>
                    <option value={1}>Option B</option>
                    <option value={2}>Option C</option>
                    <option value={3}>Option D</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Difficulty
                  </label>
                  <select
                    value={qDifficulty}
                    onChange={(e) => setQDifficulty(e.target.value as DifficultyLevel)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="easy">Easy</option>
                    <option value="medium">Medium</option>
                    <option value="hard">Hard</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Category
                  </label>
                  <select
                    value={qCategoryId}
                    onChange={(e) => setQCategoryId(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                  >
                    <option value="">Select category...</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Explanation
                </label>
                <input
                  type="text"
                  value={qExplanation}
                  onChange={(e) => setQExplanation(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.EXPLANATION_MAX}
                  placeholder="Short explanation shown after answering..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>

              {editingQ && (
                <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={qIsActive}
                    onChange={(e) => setQIsActive(e.target.checked)}
                    className="w-4 h-4 rounded border-slate-300 text-blue-600"
                  />
                  <span>Active in Quiz ITrivia question pool</span>
                </label>
              )}

              {qError && <p className="text-xs text-rose-600">{qError}</p>}

              <button
                type="submit"
                disabled={savingQ}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                {savingQ ? 'Saving Question...' : editingQ ? 'Update Question' : 'Create Question'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Feedback Review Modal */}
      {reviewingFb && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Review Player Feedback
              </h3>
              <button
                type="button"
                onClick={() => setReviewingFb(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveFeedbackReview} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Status</label>
                <select
                  value={fbStatus}
                  onChange={(e) => setFbStatus(e.target.value as FeedbackStatus)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                >
                  <option value="new">New</option>
                  <option value="reviewed">Reviewed</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Admin Response Note
                </label>
                <textarea
                  rows={3}
                  value={fbNote}
                  onChange={(e) => setFbNote(e.target.value)}
                  maxLength={BLUEPRINT_LIMITS.ADMIN_NOTE_MAX}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                />
              </div>
              <button
                type="submit"
                disabled={savingFb}
                className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
              >
                {savingFb ? 'Saving...' : 'Update Feedback Record'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
