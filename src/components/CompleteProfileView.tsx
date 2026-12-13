import { useState, type FormEvent } from 'react';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { AlertCircle, Loader2, ShoppingBasket, Sprout } from 'lucide-react';
import type { Profile, UserRole } from '../types/database';

interface CompleteProfileViewProps {
  supabase: SupabaseClient;
  user: User;
  onProfileSaved: (profile: Profile) => void;
  onSignOut: () => void;
}

export function CompleteProfileView({
  supabase,
  user,
  onProfileSaved,
  onSignOut,
}: CompleteProfileViewProps) {
  const meta = user.user_metadata || {};
  const [role, setRole] = useState<UserRole>(meta.role === 'farmer' ? 'farmer' : 'buyer');
  const [fullName, setFullName] = useState<string>(String(meta.full_name || ''));
  const [phone, setPhone] = useState<string>(String(meta.phone || ''));
  const [village, setVillage] = useState<string>(String(meta.village || ''));
  const [district, setDistrict] = useState<string>(String(meta.district || ''));
  const [stateName, setStateName] = useState<string>(String(meta.state || ''));
  const [pincode, setPincode] = useState<string>(String(meta.pincode || ''));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(pincode.trim())) {
      setError('Please enter a valid 6-digit PIN code.');
      return;
    }

    setLoading(true);
    try {
      const profile: Profile = {
        id: user.id,
        full_name: fullName.trim(),
        role,
        phone: phone.trim(),
        village: village.trim(),
        district: district.trim(),
        state: stateName.trim(),
        pincode: pincode.trim(),
      };

      const { error: upsertError } = await supabase
        .from('profiles')
        .upsert(profile, { onConflict: 'id' });

      if (upsertError) throw upsertError;
      onProfileSaved(profile);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save profile.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F7F3] px-4 py-10 flex items-center justify-center">
      <div className="w-full max-w-xl rounded-xl border border-[#E3E1D8] bg-[#FFFFFF] p-6 sm:p-8">
        <div className="flex items-start justify-between gap-4 border-b border-[#ECEAE2] pb-5">
          <div>
            <h1 className="font-display text-2xl font-semibold text-[#1C241D]">
              Complete Your Market Profile
            </h1>
            <p className="mt-1 text-sm text-[#525E53]">
              Signed in as {user.email}. Save your role and location details to continue.
            </p>
          </div>
          <button
            type="button"
            onClick={onSignOut}
            className="text-xs font-semibold text-[#525E53] hover:text-[#1C241D] whitespace-nowrap"
          >
            Sign Out
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
          >
            <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setRole('farmer')}
              className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                role === 'farmer'
                  ? 'border-[#1A4D2E] bg-[#1A4D2E]/6 text-[#1A4D2E]'
                  : 'border-[#D4D1C5] text-[#525E53]'
              }`}
            >
              <Sprout className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="text-sm font-semibold">Farmer</span>
            </button>

            <button
              type="button"
              onClick={() => setRole('buyer')}
              className={`flex items-center gap-3 rounded-lg border p-3 text-left transition-colors ${
                role === 'buyer'
                  ? 'border-[#1A4D2E] bg-[#1A4D2E]/6 text-[#1A4D2E]'
                  : 'border-[#D4D1C5] text-[#525E53]'
              }`}
            >
              <ShoppingBasket className="h-5 w-5 shrink-0" aria-hidden="true" />
              <span className="text-sm font-semibold">Buyer (User)</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-[#3A4A3D] mb-1">Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                className="w-full rounded-lg border border-[#D4D1C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A4A3D] mb-1">Phone Number</label>
              <input
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full rounded-lg border border-[#D4D1C5] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A4A3D] mb-1">Village Name</label>
              <input
                type="text"
                required
                value={village}
                onChange={(e) => setVillage(e.target.value)}
                className="w-full rounded-lg border border-[#D4D1C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A4A3D] mb-1">District</label>
              <input
                type="text"
                required
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                className="w-full rounded-lg border border-[#D4D1C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A4A3D] mb-1">State</label>
              <input
                type="text"
                required
                value={stateName}
                onChange={(e) => setStateName(e.target.value)}
                className="w-full rounded-lg border border-[#D4D1C5] px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-[#3A4A3D] mb-1">PIN Code</label>
              <input
                type="text"
                required
                maxLength={6}
                value={pincode}
                onChange={(e) => setPincode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                className="w-full rounded-lg border border-[#D4D1C5] px-3 py-2 text-sm font-mono tabular-nums"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#1A4D2E] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#133A22] disabled:opacity-60"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            <span>Save Profile & Continue</span>
          </button>
        </form>
      </div>
    </div>
  );
}
