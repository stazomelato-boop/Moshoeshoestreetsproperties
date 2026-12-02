import { Eye, EyeOff, Lock, X } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { agentLogin } from '../lib/api';
import type { AgentSession, PublicAgentContact } from '../lib/types';

interface AgentLoginModalProps {
  open: boolean;
  agents: PublicAgentContact[];
  onClose: () => void;
  onSuccess: (session: AgentSession) => void;
}

export function AgentLoginModal({
  open,
  agents,
  onClose,
  onSuccess,
}: AgentLoginModalProps) {
  const activeAgents = agents.filter((a) => a.active);
  const [agentId, setAgentId] = useState(activeAgents[0]?.id ?? '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const selectedId = agentId || activeAgents[0]?.id || '';

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedId) {
      setError('Please select your name from the agent list.');
      return;
    }
    if (!password.trim()) {
      setError('Please enter your assigned password.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const res = await agentLogin({
        agentId: selectedId,
        password: password.trim(),
      });
      setPassword('');
      onSuccess(res.session);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Sign in failed. Please check your assigned password.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60"
      role="dialog"
      aria-modal="true"
      aria-label="Agent Portal Login"
    >
      <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Lock className="w-4 h-4 text-teal-800 shrink-0" />
            <h2 className="font-display text-base font-semibold text-slate-900">
              Agent Portal Login
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close agent login modal"
            className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed">
            Sign in with your assigned Moshoeshoe Street Properties password to manage your
            listings, upload house photos, and view your client inquiries.
          </p>

          {error && (
            <div
              role="alert"
              className="p-3 text-xs font-medium text-red-700 bg-red-50 border border-red-200 rounded-lg"
            >
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="agent-login-select"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Agent Name
            </label>
            <select
              id="agent-login-select"
              value={selectedId}
              onChange={(e) => {
                setAgentId(e.target.value);
                setError('');
              }}
              className="w-full h-10 px-3 text-sm bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
            >
              {activeAgents.map((agent) => (
                <option key={agent.id} value={agent.id}>
                  {agent.name} ({agent.role})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="agent-login-password"
              className="block text-xs font-medium text-slate-700 mb-1"
            >
              Assigned Password
            </label>
            <div className="relative">
              <input
                id="agent-login-password"
                type={showPassword ? 'text' : 'password'}
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  setError('');
                }}
                placeholder="Enter your assigned password"
                className="w-full h-10 pl-3 pr-10 text-sm font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-slate-900/15"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-700"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <p className="text-xs text-slate-500">
            Need your password? Contact the Principal Broker or Office Admin to receive or
            reset your assigned login password.
          </p>

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="h-10 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 whitespace-nowrap"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="h-10 px-5 text-sm font-medium text-white bg-slate-900 rounded-lg hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap"
            >
              {submitting ? 'Signing In...' : 'Sign In'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
