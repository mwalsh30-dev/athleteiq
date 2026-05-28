import { Switch, Route, Router as WouterRouter, useLocation } from "wouter";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import { useRef, useEffect } from "react";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import BottomNav from "@/components/BottomNav";
import Dashboard from "@/pages/Dashboard";
import LogSession from "@/pages/LogSession";
import Rankings from "@/pages/Rankings";
import Report from "@/pages/Report";
import Profile from "@/pages/Profile";
import PublicProfile from "@/pages/PublicProfile";
import AuthPage from "@/pages/AuthPage";
import ProfileSetup from "@/pages/ProfileSetup";
import AdminDashboard from "@/pages/AdminDashboard";
import EmailVerified from "@/pages/EmailVerified";
import Friends from "@/pages/Friends";
import NotFound from "@/pages/not-found";
import { AuthProvider, useAuth } from "@/lib/auth";
import { useGetAthlete } from "@workspace/api-client-react";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
    },
  },
});

function QueryCacheSync() {
  const { session } = useAuth();
  const queryClient = useQueryClient();
  const prevUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    const userId = session?.user?.id ?? null;
    if (userId !== prevUserIdRef.current) {
      prevUserIdRef.current = userId;
      queryClient.clear();
    }
  }, [session, queryClient]);

  return null;
}

function Spinner() {
  return (
    <div className="min-h-dvh bg-background flex items-center justify-center">
      <div className="w-6 h-6 rounded-full border-2 border-primary border-t-transparent animate-spin" />
    </div>
  );
}

function isNewProfile(athlete: { name: string; school: string | null; position: string | null }) {
  return athlete.name === "Athlete" && !athlete.school && !athlete.position;
}

function AppLayout({ signOut }: { signOut: () => Promise<void> }) {
  return (
    <div className="flex flex-col min-h-dvh bg-background">
      <header
        className="sticky top-0 z-40 bg-background/80 backdrop-blur-xl border-b border-border/60"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="max-w-lg mx-auto px-4 h-14 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-7 h-7 rounded-md bg-primary flex items-center justify-center flex-shrink-0">
              <span className="font-display font-bold text-sm text-primary-foreground leading-none">IQ</span>
            </div>
            <div>
              <h1 className="font-display font-bold text-lg tracking-wide text-foreground leading-none">
                Athlete<span className="text-primary">IQ</span>
              </h1>
              <p className="text-[9px] font-mono font-semibold uppercase tracking-widest text-muted-foreground leading-none mt-0.5">
                Verified Performance
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[9px] font-mono font-bold uppercase px-2 py-1 rounded-md bg-primary/10 text-primary border border-primary/20 tracking-widest">
              Beta
            </span>
            <button
              onClick={signOut}
              className="text-[10px] font-mono font-semibold uppercase px-2.5 py-1.5 rounded-md bg-surface text-muted-foreground hover:text-foreground hover:bg-muted transition-colors tracking-wider border border-border"
            >
              Log out
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto pb-24">
        <div className="max-w-lg mx-auto">
          <Switch>
            <Route path="/" component={Dashboard} />
            <Route path="/log" component={LogSession} />
            <Route path="/rankings" component={Rankings} />
            <Route path="/report" component={Report} />
            <Route path="/profile" component={Profile} />
            <Route path="/friends" component={Friends} />
            <Route path="/athlete/:username" component={PublicProfile} />
            <Route component={NotFound} />
          </Switch>
        </div>
      </main>

      <BottomNav />
    </div>
  );
}

function ProfileSetupGate({ signOut }: { signOut: () => Promise<void> }) {
  const { data: athlete, isLoading, isError, refetch } = useGetAthlete();
  if (isLoading) return <Spinner />;
  if (isError || !athlete) {
    return (
      <div className="min-h-dvh bg-background flex flex-col items-center justify-center gap-4 px-6">
        <p className="text-muted-foreground text-sm text-center">
          Could not load your profile. Check your connection and try again.
        </p>
        <button
          onClick={() => void refetch()}
          className="text-sm font-semibold text-primary underline underline-offset-4"
        >
          Retry
        </button>
        <button
          onClick={() => void signOut()}
          className="text-xs text-muted-foreground underline underline-offset-4"
        >
          Sign out
        </button>
      </div>
    );
  }
  if (isNewProfile(athlete)) return <ProfileSetup />;
  return <AppLayout signOut={signOut} />;
}

function ProtectedApp() {
  const { session, loading, signOut } = useAuth();
  const [location] = useLocation();

  // The /verified route must be reachable before a session exists —
  // Supabase processes the #access_token hash and fires onAuthStateChange
  // inside the EmailVerified component itself.
  if (location === "/verified") return <EmailVerified />;

  if (loading) return <Spinner />;
  if (!session) return <AuthPage />;
  return (
    <>
      <QueryCacheSync />
      {location.startsWith("/admin") ? (
        <AdminDashboard signOut={signOut} />
      ) : (
        <ProfileSetupGate signOut={signOut} />
      )}
    </>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <AuthProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <ProtectedApp />
          </WouterRouter>
          <Toaster />
        </AuthProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
