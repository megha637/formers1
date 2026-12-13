import { useCallback, useEffect, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import { Loader2 } from 'lucide-react';
import type { Profile } from './types/database';
import { getSupabaseClient, isSupabaseConfigured } from './lib/supabase';
import { SupabaseSetupScreen } from './components/SupabaseSetupScreen';
import { AuthView } from './components/AuthView';
import { CompleteProfileView } from './components/CompleteProfileView';
import { Navbar, type ActiveTab } from './components/Navbar';
import { FarmerDashboard } from './components/FarmerDashboard';
import { BuyerMarketplace } from './components/BuyerMarketplace';

export default function App() {
  const [configured, setConfigured] = useState<boolean>(() => isSupabaseConfigured());
  const [session, setSession] = useState<Session | null>(null);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [initializing, setInitializing] = useState<boolean>(true);
  const [activeTab, setActiveTab] = useState<ActiveTab>('marketplace');

  const supabase = configured ? getSupabaseClient() : null;

  const loadUserProfile = useCallback(
    async (user: User) => {
      if (!supabase) return;
      const { data } = await supabase
        .from('profiles')
        .select('id, full_name, role, phone, village, district, state, pincode')
        .eq('id', user.id)
        .maybeSingle();

      if (data) {
        const loaded = data as Profile;
        setProfile(loaded);
        setActiveTab(loaded.role === 'farmer' ? 'farmer_crops' : 'marketplace');
      } else {
        setProfile(null);
      }
    },
    [supabase]
  );

  useEffect(() => {
    if (!supabase) {
      setInitializing(false);
      return;
    }

    let mounted = true;
    setInitializing(true);

    supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        setSession(data.session);
        setAuthUser(data.session?.user ?? null);
        if (data.session?.user) {
          await loadUserProfile(data.session.user);
        } else {
          setProfile(null);
        }
      })
      .finally(() => {
        if (mounted) setInitializing(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (_event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);
      setAuthUser(nextSession?.user ?? null);
      if (nextSession?.user) {
        await loadUserProfile(nextSession.user);
      } else {
        setProfile(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase, loadUserProfile]);

  const handleSignOut = async () => {
    if (supabase) {
      await supabase.auth.signOut();
    }
    setSession(null);
    setAuthUser(null);
    setProfile(null);
  };

  if (!configured || !supabase) {
    return (
      <SupabaseSetupScreen
        onConfigured={() => {
          setConfigured(isSupabaseConfigured());
        }}
      />
    );
  }

  if (initializing) {
    return (
      <div className="min-h-screen bg-[#F8F7F3] flex flex-col items-center justify-center gap-3 text-[#525E53]">
        <Loader2 className="h-6 w-6 animate-spin text-[#1A4D2E]" aria-hidden="true" />
        <p className="text-sm font-medium">Loading Local Farmer Market...</p>
      </div>
    );
  }

  if (!session || !authUser) {
    return (
      <AuthView
        supabase={supabase}
        onAuthenticated={(savedProfile) => {
          setProfile(savedProfile);
          setActiveTab(savedProfile.role === 'farmer' ? 'farmer_crops' : 'marketplace');
        }}
        onResetLocalConfig={() => setConfigured(false)}
      />
    );
  }

  if (!profile) {
    return (
      <CompleteProfileView
        supabase={supabase}
        user={authUser}
        onProfileSaved={(savedProfile) => {
          setProfile(savedProfile);
          setActiveTab(savedProfile.role === 'farmer' ? 'farmer_crops' : 'marketplace');
        }}
        onSignOut={handleSignOut}
      />
    );
  }

  return (
    <div className="min-h-screen bg-[#F8F7F3] flex flex-col">
      <Navbar
        profile={profile}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onSignOut={handleSignOut}
      />

      <div className="flex-1">
        {profile.role === 'farmer' ? (
          <FarmerDashboard
            supabase={supabase}
            profile={profile}
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />
        ) : (
          <BuyerMarketplace
            supabase={supabase}
            profile={profile}
            activeTab={activeTab}
            onTabChange={setActiveTab}
          />
        )}
      </div>

      <footer className="border-t border-[#E3E1D8] bg-[#FFFFFF] py-5 px-4 sm:px-6">
        <div className="mx-auto flex max-w-[1200px] flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#6D7A6E]">
          <span>Local Farmer Market Information System</span>
          <span>Direct farm-to-buyer harvest exchange</span>
        </div>
      </footer>
    </div>
  );
}
