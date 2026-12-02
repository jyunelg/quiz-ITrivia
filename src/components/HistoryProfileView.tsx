import React, { useEffect, useState } from 'react';
import { Check, Edit3, History, Star, Trash2 } from 'lucide-react';
import {
  demoDeleteSession,
  demoUpdateOwnFeedback,
  demoUpdateOwnProfile,
} from '../services/demoService';
import {
  deleteQuizSession,
  updateOwnFeedback,
  updateOwnUserProfile,
} from '../services/firestoreService';
import {
  BLUEPRINT_LIMITS,
  Category,
  FeedbackRecord,
  QuizSession,
  UserProfile,
} from '../types/itrivia';

interface HistoryProfileViewProps {
  profile: UserProfile | null;
  sessions: QuizSession[];
  feedbackList: FeedbackRecord[];
  categories: Category[];
  isSignedIn: boolean;
  isDemoMode: boolean;
  onDemoChange: () => void;
  onPromptSignIn: () => void;
  onProfileUpdated: () => Promise<void>;
}

function formatDate(ts: unknown): string {
  if (!ts) return 'Just now';
  if (typeof ts === 'string') {
    const parsed = new Date(ts);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toLocaleString(undefined, {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  }
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    return (ts as { toDate: () => Date }).toDate().toLocaleString(undefined, {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }
  return 'Recent';
}

export function HistoryProfileView({
  profile,
  sessions,
  feedbackList,
  categories,
  isSignedIn,
  isDemoMode,
  onDemoChange,
  onPromptSignIn,
  onProfileUpdated,
}: HistoryProfileViewProps) {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [preferredCategory, setPreferredCategory] = useState(
    profile?.preferredCategory || 'All Categories'
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileSavedMsg, setProfileSavedMsg] = useState<string | null>(null);

  // Feedback edit state
  const [editingFbId, setEditingFbId] = useState<string | null>(null);
  const [editRating, setEditRating] = useState(5);
  const [editComment, setEditComment] = useState('');
  const [savingFb, setSavingFb] = useState(false);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.displayName);
      setPreferredCategory(profile.preferredCategory || 'All Categories');
    }
  }, [profile]);

  if (!isSignedIn || !profile) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
        <History className="w-10 h-10 text-blue-600 mx-auto" />
        <h2 className="font-display text-2xl font-bold text-slate-900">
          Player History &amp; Profile
        </h2>
        <p className="text-sm text-slate-600">
          Sign in to view your saved quiz attempts, update your profile settings, or edit your
          submitted feedback.
        </p>
        <button
          type="button"
          onClick={onPromptSignIn}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSavedMsg(null);
    if (displayName.trim().length < BLUEPRINT_LIMITS.DISPLAY_NAME_MIN) {
      setProfileSavedMsg(
        `Display name must be at least ${BLUEPRINT_LIMITS.DISPLAY_NAME_MIN} characters.`
      );
      return;
    }
    setSavingProfile(true);
    try {
      if (isDemoMode) {
        demoUpdateOwnProfile(profile.uid, { displayName, preferredCategory });
        onDemoChange();
        setProfileSavedMsg('Demo profile updated.');
      } else {
        await updateOwnUserProfile(profile.uid, {
          displayName,
          preferredCategory,
        });
        await onProfileUpdated();
        setProfileSavedMsg('Profile updated in Firestore.');
      }
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveFeedbackEdit = async (id: string) => {
    setSavingFb(true);
    try {
      if (isDemoMode) {
        demoUpdateOwnFeedback(id, editRating, editComment);
        onDemoChange();
      } else {
        await updateOwnFeedback({
          id,
          rating: editRating,
          comment: editComment,
        });
      }
      setEditingFbId(null);
    } finally {
      setSavingFb(false);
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
    <div className="space-y-8">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
          Player History &amp; Profile
        </h1>
        <p className="text-sm text-slate-600 mt-1">
          Manage your player settings and review your saved Quiz ITrivia records.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Profile Update Form */}
        <section className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900">Account Settings</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {profile.email} · {profile.role === 'admin' ? 'Admin' : 'Player'}
            </p>
          </div>

          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-medium text-slate-700 mb-1">
                Player Handle
              </label>
              <input
                id="profile-name"
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
            </div>

            <div>
              <label htmlFor="pref-cat" className="block text-xs font-medium text-slate-700 mb-1">
                Preferred IT Track
              </label>
              <select
                id="pref-cat"
                value={preferredCategory}
                onChange={(e) => setPreferredCategory(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                <option value="All Categories">All Categories</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            {profileSavedMsg && (
              <p className="text-xs font-medium text-emerald-700">{profileSavedMsg}</p>
            )}

            <button
              type="submit"
              disabled={savingProfile}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{savingProfile ? 'Saving...' : 'Update Profile'}</span>
            </button>
          </form>
        </section>

        {/* Saved Sessions & Feedback */}
        <div className="lg:col-span-8 space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Your Quiz Attempts
              </h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {sessions.length} saved
              </span>
            </div>

            {sessions.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No quiz attempts saved yet. Complete a game to see your history here.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4">Mode &amp; Tier</th>
                      <th className="py-2.5 px-4">Category</th>
                      <th className="py-2.5 px-4 text-right">Score</th>
                      <th className="py-2.5 px-4 text-right">Accuracy</th>
                      <th className="py-2.5 px-4 text-right">Date</th>
                      <th className="py-2.5 px-4 w-12"></th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {sessions.map((s) => (
                      <tr key={s.id} className="hover:bg-slate-50/70">
                        <td className="py-3 px-4 capitalize text-slate-900 font-medium">
                          {s.difficulty} · {s.mode.replace('_', ' ')}
                        </td>
                        <td className="py-3 px-4 text-slate-600">{s.categoryName}</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {s.score}/{s.totalQuestions}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-blue-600 font-semibold tabular-nums">
                          {s.accuracy}%
                        </td>
                        <td className="py-3 px-4 text-right text-xs text-slate-500 whitespace-nowrap">
                          {formatDate(s.createdAt)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => void handleDeleteSession(s.id)}
                            aria-label="Delete quiz record"
                            className="p-1.5 text-slate-400 hover:text-rose-600 rounded-md cursor-pointer"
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

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-slate-900">
                Your Satisfaction Feedback
              </h2>
              <span className="text-xs font-mono text-slate-500 tabular-nums">
                {feedbackList.length} submitted
              </span>
            </div>

            {feedbackList.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                You have not submitted any app satisfaction ratings yet.
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {feedbackList.map((fb) => (
                  <div key={fb.id} className="p-5 space-y-3">
                    {editingFbId === fb.id ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => (
                            <button
                              key={star}
                              type="button"
                              onClick={() => setEditRating(star)}
                              className="p-1 cursor-pointer"
                            >
                              <Star
                                className={`w-5 h-5 ${
                                  star <= editRating
                                    ? 'text-amber-500 fill-amber-400'
                                    : 'text-slate-300'
                                }`}
                              />
                            </button>
                          ))}
                        </div>
                        <textarea
                          rows={2}
                          value={editComment}
                          onChange={(e) => setEditComment(e.target.value)}
                          maxLength={BLUEPRINT_LIMITS.COMMENT_MAX}
                          className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-300 rounded-lg"
                        />
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={savingFb}
                            onClick={() => void handleSaveFeedbackEdit(fb.id)}
                            className="px-3 py-1.5 bg-blue-600 text-white text-xs font-semibold rounded-lg cursor-pointer"
                          >
                            {savingFb ? 'Saving...' : 'Save Changes'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingFbId(null)}
                            className="px-3 py-1.5 text-xs font-medium text-slate-600 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-amber-600 tabular-nums">
                              {fb.rating}/5 Stars
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className="capitalize">Status: {fb.status}</span>
                            <span aria-hidden="true">·</span>
                            <span>{formatDate(fb.createdAt)}</span>
                          </div>
                          {fb.status === 'new' && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingFbId(fb.id);
                                setEditRating(fb.rating);
                                setEditComment(fb.comment);
                              }}
                              className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:underline cursor-pointer"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Edit
                            </button>
                          )}
                        </div>
                        {fb.comment && <p className="text-sm text-slate-700">{fb.comment}</p>}
                        {fb.adminNote && (
                          <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg p-2.5">
                            Admin response: {fb.adminNote}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
