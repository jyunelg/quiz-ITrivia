import { useMemo, useState } from 'react';
import { Trophy } from 'lucide-react';
import { DifficultyLevel, QuizSession } from '../types/itrivia';

interface LeaderboardViewProps {
  sessions: QuizSession[];
  isSignedIn: boolean;
  onPromptSignIn: () => void;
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

export function LeaderboardView({
  sessions,
  isSignedIn,
  onPromptSignIn,
}: LeaderboardViewProps) {
  const [filterDiff, setFilterDiff] = useState<'all' | DifficultyLevel>('all');

  const filtered = useMemo(() => {
    const base =
      filterDiff === 'all' ? sessions : sessions.filter((s) => s.difficulty === filterDiff);
    return base.slice(0, 30);
  }, [sessions, filterDiff]);

  if (!isSignedIn) {
    return (
      <div className="max-w-2xl mx-auto bg-white border border-slate-200 rounded-xl p-8 text-center space-y-4">
        <Trophy className="w-10 h-10 text-blue-600 mx-auto" />
        <h2 className="font-display text-2xl font-bold text-slate-900">
          Quiz ITrivia Leaderboard
        </h2>
        <p className="text-sm text-slate-600">
          Sign in to view verified player rankings across Easy, Medium, and Hard challenges.
        </p>
        <button
          type="button"
          onClick={onPromptSignIn}
          className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
        >
          Sign In to View Rankings
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-slate-900">
            Leaderboard
          </h1>
          <p className="text-sm text-slate-600 mt-1">
            Top IT Trivia scores ranked by accuracy, raw score, and completion speed.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(['all', 'easy', 'medium', 'hard'] as const).map((tier) => (
            <button
              key={tier}
              type="button"
              onClick={() => setFilterDiff(tier)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md capitalize transition-colors cursor-pointer whitespace-nowrap ${
                filterDiff === tier
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tier === 'all' ? 'All Tiers' : tier}
            </button>
          ))}
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-10 text-center text-sm text-slate-500">
            No completed games recorded for this difficulty yet. Play a round to set the first
            record!
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4 w-16">Rank</th>
                  <th className="py-3 px-4">Player</th>
                  <th className="py-3 px-4">Category</th>
                  <th className="py-3 px-4">Difficulty</th>
                  <th className="py-3 px-4 text-right">Score</th>
                  <th className="py-3 px-4 text-right">Accuracy</th>
                  <th className="py-3 px-4 text-right">Time</th>
                  <th className="py-3 px-4 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filtered.map((entry, idx) => (
                  <tr key={entry.id} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-3 px-4 font-mono font-semibold text-slate-700 tabular-nums">
                      #{idx + 1}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900">
                      {entry.playerName}
                    </td>
                    <td className="py-3 px-4 text-slate-600">{entry.categoryName}</td>
                    <td className="py-3 px-4 text-slate-600 capitalize">{entry.difficulty}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {entry.score}/{entry.totalQuestions}
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-blue-600 font-semibold tabular-nums">
                      {entry.accuracy}%
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-slate-500 tabular-nums">
                      {entry.durationSeconds}s
                    </td>
                    <td className="py-3 px-4 text-right text-xs text-slate-500 whitespace-nowrap">
                      {formatDate(entry.createdAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
