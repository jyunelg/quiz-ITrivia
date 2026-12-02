import React, { useState } from 'react';
import { Check, ShieldCheck, UserCheck, Users, X } from 'lucide-react';
import { DEMO_CREDENTIALS, DemoAccountType } from '../services/demoService';
import { BLUEPRINT_LIMITS } from '../types/itrivia';

interface AuthTermsGateProps {
  initialName?: string;
  initialAgeVerified?: boolean;
  initialTermsAccepted?: boolean;
  isSigningIn: boolean;
  isSignedInWithoutProfile: boolean;
  email?: string | null;
  errorMessage: string | null;
  onGoogleSignIn: (form: {
    displayName: string;
    termsAccepted: boolean;
    ageVerified: boolean;
  }) => Promise<void>;
  onCompleteProfile: (form: {
    displayName: string;
    termsAccepted: boolean;
    ageVerified: boolean;
  }) => Promise<void>;
  onDemoSignIn: (role: DemoAccountType) => void;
  onCancel?: () => void;
}

export function AuthTermsGate({
  initialName = '',
  initialAgeVerified = false,
  initialTermsAccepted = false,
  isSigningIn,
  isSignedInWithoutProfile,
  email,
  errorMessage,
  onGoogleSignIn,
  onCompleteProfile,
  onDemoSignIn,
  onCancel,
}: AuthTermsGateProps) {
  const [displayName, setDisplayName] = useState(initialName);
  const [termsAccepted, setTermsAccepted] = useState(initialTermsAccepted);
  const [ageVerified, setAgeVerified] = useState(initialAgeVerified);
  const [showTermsModal, setShowTermsModal] = useState(false);
  const [localError, setLocalError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);

    const trimmedName = displayName.trim();
    if (!isSignedInWithoutProfile && trimmedName && trimmedName.length < BLUEPRINT_LIMITS.DISPLAY_NAME_MIN) {
      setLocalError(`Player name must be at least ${BLUEPRINT_LIMITS.DISPLAY_NAME_MIN} characters.`);
      return;
    }
    if (isSignedInWithoutProfile && trimmedName.length < BLUEPRINT_LIMITS.DISPLAY_NAME_MIN) {
      setLocalError(`Player name must be at least ${BLUEPRINT_LIMITS.DISPLAY_NAME_MIN} characters.`);
      return;
    }
    if (!termsAccepted) {
      setLocalError('Please accept the Terms & Conditions to continue.');
      return;
    }
    if (!ageVerified) {
      setLocalError('Please confirm the age verification requirement to continue.');
      return;
    }

    if (isSignedInWithoutProfile) {
      await onCompleteProfile({
        displayName: trimmedName,
        termsAccepted,
        ageVerified,
      });
    } else {
      await onGoogleSignIn({
        displayName: trimmedName,
        termsAccepted,
        ageVerified,
      });
    }
  };

  return (
    <div className="max-w-lg mx-auto bg-white border border-slate-200 rounded-xl p-6 sm:p-8 space-y-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900">
            {isSignedInWithoutProfile ? 'Complete Player Profile' : 'Sign in to Quiz ITrivia'}
          </h2>
          <p className="text-sm text-slate-600 mt-1">
            {isSignedInWithoutProfile
              ? `Authenticated as ${email}. Confirm your player handle and terms to enter the arena.`
              : 'Sign in with Google for Cloud Firestore sync, or launch an instant Demo Account.'}
          </p>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close sign in form"
            className="p-2 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label htmlFor="player-handle" className="block text-sm font-medium text-slate-700 mb-1.5">
            Player Handle / Display Name
          </label>
          <input
            id="player-handle"
            type="text"
            value={displayName}
            onChange={(e) => setDisplayName(e.target.value)}
            maxLength={BLUEPRINT_LIMITS.DISPLAY_NAME_MAX}
            placeholder="e.g., Alex Rivera"
            className="w-full px-3.5 py-2.5 text-sm bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600"
          />
        </div>

        <div className="space-y-3 pt-1">
          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={termsAccepted}
              onChange={(e) => setTermsAccepted(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-sm text-slate-700">
              I agree to the{' '}
              <button
                type="button"
                onClick={() => setShowTermsModal(true)}
                className="text-blue-600 font-medium underline hover:text-blue-700 cursor-pointer"
              >
                Terms &amp; Conditions
              </button>{' '}
              and fair-play rules.
            </span>
          </label>

          <label className="flex items-start gap-3 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={ageVerified}
              onChange={(e) => setAgeVerified(e.target.checked)}
              className="mt-0.5 w-4 h-4 rounded border-slate-300 text-blue-600 focus:ring-blue-600"
            />
            <span className="text-sm text-slate-700">
              Age verification: I confirm I am at least 13 years old and authorized to participate.
            </span>
          </label>
        </div>

        {(localError || errorMessage) && (
          <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-sm text-rose-700">
            {localError || errorMessage}
          </div>
        )}

        <button
          type="submit"
          disabled={isSigningIn}
          className="w-full inline-flex items-center justify-center gap-2.5 px-5 py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-semibold rounded-lg transition-colors cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4" />
          <span>
            {isSigningIn
              ? 'Connecting...'
              : isSignedInWithoutProfile
                ? 'Save Profile & Continue'
                : 'Continue with Google'}
          </span>
        </button>
      </form>

      {!isSignedInWithoutProfile && (
        <div className="pt-5 border-t border-slate-200 space-y-3">
          <div>
            <h3 className="font-display text-sm font-bold text-slate-900">
              Instant Demo Accounts
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              One-click demo sign-in for testing Player and Admin workflows immediately.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onDemoSignIn('player')}
              className="text-left p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <Users className="w-4 h-4 text-blue-600" />
                <span>Demo Player</span>
              </div>
              <p className="text-xs font-mono text-slate-500 mt-1 truncate">
                {DEMO_CREDENTIALS.player.email}
              </p>
            </button>

            <button
              type="button"
              onClick={() => onDemoSignIn('admin')}
              className="text-left p-3.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-xl transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <UserCheck className="w-4 h-4 text-emerald-600" />
                <span>Demo Admin</span>
              </div>
              <p className="text-xs font-mono text-slate-500 mt-1 truncate">
                {DEMO_CREDENTIALS.admin.email}
              </p>
            </button>
          </div>
        </div>
      )}

      {showTermsModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-xl max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display text-lg font-bold text-slate-900">
                Quiz ITrivia Terms &amp; Conditions
              </h3>
              <button
                type="button"
                onClick={() => setShowTermsModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm text-slate-600 space-y-2.5 leading-relaxed mb-6">
              <p>1. Quiz ITrivia stores your player handle, quiz scores, and optional satisfaction feedback.</p>
              <p>2. Public leaderboard entries display only your player handle, difficulty, and score—never your email address.</p>
              <p>3. Administrators manage IT question banks, categories, account roles, and feedback reports.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTermsAccepted(true);
                setShowTermsModal(false);
              }}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg cursor-pointer"
            >
              <Check className="w-4 h-4" />
              Accept Terms
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
