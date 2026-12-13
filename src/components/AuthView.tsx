import { useState, type FormEvent } from 'react';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Loader2,
  ShoppingBasket,
  Sprout,
  Tractor,
} from 'lucide-react';
import type { Profile, UserRole } from '../types/database';
import { clearLocalSupabaseCredentials, getSupabaseCredentials } from '../lib/supabase';

interface AuthViewProps {
  supabase: SupabaseClient;
  onAuthenticated: (profile: Profile) => void;
  onResetLocalConfig: () => void;
}

type AuthMode = 'login' | 'register';

export function AuthView({
  supabase,
  onAuthenticated,
  onResetLocalConfig,
}: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [role, setRole] = useState<UserRole>('buyer');

  // Shared credentials
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Registration profile fields
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [village, setVillage] = useState('');
  const [district, setDistrict] = useState('');
  const [stateName, setStateName] = useState('');
  const [pincode, setPincode] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const credentials = getSupabaseCredentials();

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);

    try {
      const { data, error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        throw signInError;
      }

      if (!data.user) {
        throw new Error('Unable to sign in. Please check your credentials.');
      }

      // Fetch profile row
      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('id, full_name, role, phone, village, district, state, pincode')
        .eq('id', data.user.id)
        .maybeSingle();

      if (profileError) {
        throw profileError;
      }

      if (profileData) {
        onAuthenticated(profileData as Profile);
        return;
      }

      // If profile was stored in auth metadata during signUp (e.g. email verification flow), upsert it now
      const meta = data.user.user_metadata || {};
      if (meta.full_name && meta.role) {
        const newProfile: Profile = {
          id: data.user.id,
          full_name: String(meta.full_name),
          role: meta.role === 'farmer' ? 'farmer' : 'buyer',
          phone: String(meta.phone || ''),
          village: String(meta.village || ''),
          district: String(meta.district || ''),
          state: String(meta.state || ''),
          pincode: String(meta.pincode || ''),
        };

        const { error: upsertErr } = await supabase
          .from('profiles')
          .upsert(newProfile, { onConflict: 'id' });

        if (!upsertErr) {
          onAuthenticated(newProfile);
          return;
        }
      }

      // App.tsx auth state listener will display CompleteProfileView when profile is absent
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');

    if (!/^\d{6}$/.test(pincode.trim())) {
      setError('Please enter a valid 6-digit PIN code.');
      return;
    }

    if (phone.replace(/\D/g, '').length < 10) {
      setError('Please enter a valid 10-digit phone number.');
      return;
    }

    setLoading(true);

    try {
      const profilePayload = {
        full_name: fullName.trim(),
        role,
        phone: phone.trim(),
        village: village.trim(),
        district: district.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
      };

      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: profilePayload,
        },
      });

      if (signUpError) {
        throw signUpError;
      }

      if (!data.user) {
        throw new Error('Registration did not return a user account.');
      }

      const fullProfile: Profile = {
        id: data.user.id,
        ...profilePayload,
      };

      if (data.session) {
        const { error: insertError } = await supabase
          .from('profiles')
          .upsert(fullProfile, { onConflict: 'id' });

        if (insertError) {
          throw insertError;
        }

        onAuthenticated(fullProfile);
      } else {
        // Attempt insert in case RLS allows insert on sign-up, otherwise inform user about email confirmation
        await supabase.from('profiles').upsert(fullProfile, { onConflict: 'id' });
        setNotice(
          'Account created. Please check your email to verify your address, then sign in.'
        );
        setMode('login');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleDisconnectLocal = () => {
    clearLocalSupabaseCredentials();
    onResetLocalConfig();
  };

  return (
    <div className="min-h-screen bg-[#F8F7F3] flex flex-col">
      {/* Clean Top Bar */}
      <header className="border-b border-[#E3E1D8] bg-[#FFFFFF]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-4 py-3.5 sm:px-6">
          <span className="font-display text-lg font-semibold tracking-tight text-[#1A4D2E] whitespace-nowrap shrink-0">
            Local Farmer Market
          </span>

          <div className="hidden sm:flex items-center gap-6 text-xs text-[#525E53]">
            <span>Direct Farm Sourcing</span>
            <span aria-hidden="true">·</span>
            <span>Transparent Village Pricing</span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {credentials.source === 'local' && (
              <button
                type="button"
                onClick={handleDisconnectLocal}
                className="text-xs font-medium text-[#525E53] underline-offset-4 hover:underline whitespace-nowrap shrink-0"
              >
                Change Supabase Keys
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setMode(mode === 'login' ? 'register' : 'login');
                setError('');
                setNotice('');
              }}
              className="rounded-lg bg-[#1A4D2E] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#133A22] whitespace-nowrap shrink-0"
            >
              {mode === 'login' ? 'Register Account' : 'Sign In'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 lg:py-12">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-stretch">
          {/* Left Editorial Visual Column */}
          <div className="lg:col-span-6 flex flex-col justify-between overflow-hidden rounded-xl border border-[#E3E1D8] bg-[#FFFFFF]">
            <div className="relative h-64 sm:h-80 lg:h-[340px] w-full overflow-hidden bg-[#E5E3D8]">
              <img
                src="/src/assets/images/hero_harvest_market_1797054579865.jpg"
                alt="Farmers arranging fresh tomatoes, greens, okra, and onions at a local morning market"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <p className="text-xs font-medium text-white/85">
                  Farm-Gate Harvest Exchange
                </p>
                <h1 className="mt-1 font-display text-2xl sm:text-3xl font-semibold leading-tight text-balance">
                  Fresh crops from nearby villages, priced directly by farmers.
                </h1>
              </div>
            </div>

            <div className="p-6 sm:p-8 flex-1 flex flex-col justify-between gap-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1A4D2E]">
                    <Tractor className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>For Farmers</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#525E53]">
                    List harvest quantities with live camera photos, set seasonal discounts, and track incoming pickup or delivery orders.
                  </p>
                </div>

                <div>
                  <div className="flex items-center gap-2 text-sm font-semibold text-[#1A4D2E]">
                    <ShoppingBasket className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>For Buyers</span>
                  </div>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#525E53]">
                    Discover farmers near your PIN code, call or WhatsApp growers directly, and choose free pickup or ₹10/km delivery.
                  </p>
                </div>
              </div>

              <div className="border-t border-[#ECEAE2] pt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#6D7A6E]">
                <span>0% middleman commission</span>
                <span aria-hidden="true">·</span>
                <span>PIN-based local discovery</span>
                <span aria-hidden="true">·</span>
                <span>Direct phone & WhatsApp contact</span>
              </div>
            </div>
          </div>

          {/* Right Auth Form Column */}
          <div className="lg:col-span-6 rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-6 sm:p-8 flex flex-col justify-center">
            {/* Mode Switcher */}
            <div className="flex items-center justify-between gap-4 border-b border-[#ECEAE2] pb-5">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#1C241D]">
                  {mode === 'login' ? 'Sign in to your account' : 'Create a market account'}
                </h2>
                <p className="mt-1 text-sm text-[#525E53]">
                  {mode === 'login'
                    ? 'Access your farmer dashboard or local buyer marketplace.'
                    : 'Choose your role and enter your village or delivery address.'}
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-1 rounded-lg bg-[#F3F1EA] p-1">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setError('');
                }}
                className={`rounded-md py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-[#FFFFFF] text-[#1A4D2E] shadow-xs'
                    : 'text-[#525E53] hover:text-[#1C241D]'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setError('');
                }}
                className={`rounded-md py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-[#FFFFFF] text-[#1A4D2E] shadow-xs'
                    : 'text-[#525E53] hover:text-[#1C241D]'
                }`}
              >
                Register
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-800"
              >
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{error}</span>
              </div>
            )}

            {notice && (
              <div
                role="status"
                className="mt-4 flex items-start gap-2.5 rounded-lg border border-[#1A4D2E]/25 bg-[#1A4D2E]/8 px-3.5 py-3 text-sm text-[#1A4D2E]"
              >
                <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
                <span>{notice}</span>
              </div>
            )}

            {mode === 'login' ? (
              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="name@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C241D] placeholder:text-[#8B9388] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-[#3A4A3D] mb-1.5"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3.5 py-2.5 text-sm text-[#1C241D] placeholder:text-[#8B9388] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1A4D2E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#133A22] disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Signing In...</span>
                    </>
                  ) : (
                    <>
                      <span>Sign In</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="mt-5 space-y-4">
                {/* Role Selection */}
                <div>
                  <span className="block text-xs font-semibold text-[#3A4A3D] mb-2">
                    Select Account Role
                  </span>
                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      onClick={() => setRole('farmer')}
                      className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                        role === 'farmer'
                          ? 'border-[#1A4D2E] bg-[#1A4D2E]/6 text-[#1A4D2E]'
                          : 'border-[#D4D1C5] bg-[#FFFFFF] text-[#525E53] hover:border-[#1A4D2E]/50'
                      }`}
                    >
                      <Sprout className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-semibold">Farmer</div>
                        <div className="text-xs opacity-80">List & sell crops</div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRole('buyer')}
                      className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                        role === 'buyer'
                          ? 'border-[#1A4D2E] bg-[#1A4D2E]/6 text-[#1A4D2E]'
                          : 'border-[#D4D1C5] bg-[#FFFFFF] text-[#525E53] hover:border-[#1A4D2E]/50'
                      }`}
                    >
                      <ShoppingBasket className="h-5 w-5 shrink-0" aria-hidden="true" />
                      <div>
                        <div className="text-sm font-semibold">Buyer (User)</div>
                        <div className="text-xs opacity-80">Browse & order</div>
                      </div>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-name"
                      className="block text-xs font-semibold text-[#3A4A3D] mb-1"
                    >
                      Full Name
                    </label>
                    <input
                      id="reg-name"
                      type="text"
                      required
                      placeholder="Ramesh Patil"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-phone"
                      className="block text-xs font-semibold text-[#3A4A3D] mb-1"
                    >
                      Phone Number
                    </label>
                    <input
                      id="reg-phone"
                      type="tel"
                      required
                      placeholder="9876543210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm font-mono tabular-nums text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-email"
                      className="block text-xs font-semibold text-[#3A4A3D] mb-1"
                    >
                      Email Address
                    </label>
                    <input
                      id="reg-email"
                      type="email"
                      required
                      autoComplete="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-password"
                      className="block text-xs font-semibold text-[#3A4A3D] mb-1"
                    >
                      Password
                    </label>
                    <input
                      id="reg-password"
                      type="password"
                      required
                      minLength={6}
                      autoComplete="new-password"
                      placeholder="Minimum 6 characters"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-village"
                      className="block text-xs font-semibold text-[#3A4A3D] mb-1"
                    >
                      Village Name
                    </label>
                    <input
                      id="reg-village"
                      type="text"
                      required
                      placeholder="Shirur"
                      value={village}
                      onChange={(e) => setVillage(e.target.value)}
                      className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-district"
                      className="block text-xs font-semibold text-[#3A4A3D] mb-1"
                    >
                      District
                    </label>
                    <input
                      id="reg-district"
                      type="text"
                      required
                      placeholder="Pune"
                      value={district}
                      onChange={(e) => setDistrict(e.target.value)}
                      className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label
                      htmlFor="reg-state"
                      className="block text-xs font-semibold text-[#3A4A3D] mb-1"
                    >
                      State
                    </label>
                    <input
                      id="reg-state"
                      type="text"
                      required
                      placeholder="Maharashtra"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="reg-pincode"
                      className="block text-xs font-semibold text-[#3A4A3D] mb-1"
                    >
                      PIN Code
                    </label>
                    <input
                      id="reg-pincode"
                      type="text"
                      required
                      maxLength={6}
                      inputMode="numeric"
                      placeholder="412210"
                      value={pincode}
                      onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      className="w-full rounded-lg border border-[#D4D1C5] bg-[#FFFFFF] px-3 py-2 text-sm font-mono tabular-nums text-[#1C241D] focus:border-[#1A4D2E] focus:outline-none focus:ring-2 focus:ring-[#1A4D2E]/20"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-2 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1A4D2E] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#133A22] disabled:opacity-60"
                >
                  {loading ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Creating Account...</span>
                    </>
                  ) : (
                    <>
                      <span>Create {role === 'farmer' ? 'Farmer' : 'Buyer'} Account</span>
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </>
                  )}
                </button>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
