import { useState, type FormEvent } from 'react';
import { createClient } from '@supabase/supabase-js';
import { AlertCircle, Check, Copy, Database, KeyRound, Loader2 } from 'lucide-react';
import { saveLocalSupabaseCredentials } from '../lib/supabase';

interface SupabaseSetupScreenProps {
  onConfigured: () => void;
}

const ENV_SNIPPET = `VITE_SUPABASE_URL="https://your-project-id.supabase.co"
VITE_SUPABASE_ANON_KEY="your-public-anon-key"`;

export function SupabaseSetupScreen({ onConfigured }: SupabaseSetupScreenProps) {
  const [url, setUrl] = useState('');
  const [anonKey, setAnonKey] = useState('');
  const [error, setError] = useState('');
  const [testing, setTesting] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanUrl = url.trim().replace(/\/+$/, '');
    const cleanKey = anonKey.trim();

    if (!/^https:\/\/[a-z0-9.-]+/i.test(cleanUrl)) {
      setError('Please enter a valid Supabase Project URL starting with https://');
      return;
    }
    if (cleanKey.length < 20) {
      setError('Please enter a valid Supabase anon/public key.');
      return;
    }

    setError('');
    setTesting(true);

    try {
      const testClient = createClient(cleanUrl, cleanKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });

      const [profilesRes, cropsRes, ordersRes] = await Promise.all([
        testClient.from('profiles').select('id', { head: true, count: 'exact' }),
        testClient.from('crops').select('id', { head: true, count: 'exact' }),
        testClient.from('orders').select('id', { head: true, count: 'exact' }),
      ]);

      const firstError = profilesRes.error || cropsRes.error || ordersRes.error;
      if (firstError) {
        const msg = firstError.message || '';
        const code = firstError.code || '';
        if (/invalid api key|jwt|apikey/i.test(msg)) {
          setError(
            'Invalid Supabase Anon Key. Copy the "anon public" key from Supabase → Project Settings → API.'
          );
          setTesting(false);
          return;
        }
        if (
          code === 'PGRST205' ||
          code === '42P01' ||
          /schema cache|does not exist/i.test(msg)
        ) {
          setError(
            'Connected to Supabase, but tables (profiles, crops, orders) were not found. Run the SQL script in Supabase SQL Editor first.'
          );
          setTesting(false);
          return;
        }
        if (/fetch|network|enotfound/i.test(msg)) {
          setError(
            'Could not reach that Supabase URL. Verify your Project URL and try again.'
          );
          setTesting(false);
          return;
        }
      }

      saveLocalSupabaseCredentials(cleanUrl, cleanKey);
      onConfigured();
    } catch {
      setError(
        'Could not connect to Supabase. Verify your Project URL and internet connection.'
      );
    } finally {
      setTesting(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(ENV_SNIPPET);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F3] px-4 py-10 sm:px-6 flex items-center justify-center">
      <div className="w-full max-w-2xl rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-6 sm:p-10">
        <div className="flex items-start gap-4 border-b border-[#ECEAE2] pb-6">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-[#1A4D2E]/10 text-[#1A4D2E]">
            <Database className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#1C241D]">
              Connect Your Supabase Project
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#525E53]">
              The Local Farmer Market Information System requires{' '}
              <code className="font-mono text-xs bg-[#F3F1EA] px-1.5 py-0.5 rounded">
                VITE_SUPABASE_URL
              </code>{' '}
              and{' '}
              <code className="font-mono text-xs bg-[#F3F1EA] px-1.5 py-0.5 rounded">
                VITE_SUPABASE_ANON_KEY
              </code>{' '}
              for authentication, PostgreSQL tables, and the{' '}
              <code className="font-mono text-xs bg-[#F3F1EA] px-1.5 py-0.5 rounded">
                crop-photos
              </code>{' '}
              storage bucket.
            </p>
          </div>
        </div>

        <div className="mt-6 rounded-lg border border-[#E3E1D8] bg-[#F8F7F3] p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-[#3A4A3D]">
              Option 1: Set Environment Variables (.env)
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1A4D2E] hover:underline"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  Copy snippet
                </>
              )}
            </button>
          </div>
          <pre className="overflow-x-auto font-mono text-xs text-[#1C241D] leading-relaxed">
            {ENV_SNIPPET}
          </pre>
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#1A4D2E]" aria-hidden="true" />
            <h2 className="font-sans text-sm font-semibold text-[#1C241D]">
              Option 2: Connect Directly in Browser
            </h2>
          </div>

          {error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
            >
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="supabase-url"
              className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
            >
              Supabase Project URL
            </label>
            <input
              id="supabase-url"
              type="url"
              required
              placeholder="https://abcdefghijk.supabase.co"
              value={url}
              onChange={(e) => setUrl(e.target.value)}
              className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C241D] placeholder:text-[#8B9388] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
            />
          </div>

          <div>
            <label
              htmlFor="supabase-anon"
              className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
            >
              Supabase Anon Public Key
            </label>
            <input
              id="supabase-anon"
              type="text"
              required
              placeholder="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9..."
              value={anonKey}
              onChange={(e) => setAnonKey(e.target.value)}
              className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 font-mono text-xs text-[#1C241D] placeholder:text-[#8B9388] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
            />
          </div>

          <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-[#6D7A6E]">
              Expected tables: <span className="font-mono">profiles</span>,{' '}
              <span className="font-mono">crops</span>,{' '}
              <span className="font-mono">orders</span> · Bucket:{' '}
              <span className="font-mono">crop-photos</span>
            </p>
            <button
              type="submit"
              disabled={testing}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1A4D2E] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#133A22] disabled:opacity-60 whitespace-nowrap shrink-0"
            >
              {testing && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              <span>{testing ? 'Verifying...' : 'Verify & Connect'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
