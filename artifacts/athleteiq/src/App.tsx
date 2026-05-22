import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import BottomNav from "@/components/BottomNav";
import Dashboard from "@/pages/Dashboard";
import LogSession from "@/pages/LogSession";
import Rankings from "@/pages/Rankings";
import Report from "@/pages/Report";
import Profile from "@/pages/Profile";
import NotFound from "@/pages/not-found";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
    },
  },
});

function AppRoutes() {
  return (
    <div className="flex flex-col min-h-screen bg-background">
      {/* App Header */}
      <header className="sticky top-0 z-40 bg-card border-b border-border px-4 py-3">
        <div className="max-w-lg mx-auto flex items-center justify-between">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-widest text-muted-foreground font-mono">
              Verified athlete development
            </p>
            <h1 className="text-xl font-bold tracking-tight text-foreground leading-none mt-0.5">
              Athlete<span className="text-primary">IQ</span>
            </h1>
          </div>
          <span className="text-[10px] font-mono font-bold uppercase px-2 py-1 rounded bg-primary/10 text-primary border border-primary/30 tracking-wider">
            Beta
          </span>
        </div>
      </header>

      {/* Screen content */}
      <main className="flex-1 overflow-y-auto pb-24">
        <div className="max-w-lg mx-auto">
          <Switch>
            <Route path="/" component={Dashboard} />
            <Route path="/log" component={LogSession} />
            <Route path="/rankings" component={Rankings} />
            <Route path="/report" component={Report} />
            <Route path="/profile" component={Profile} />
            <Route component={NotFound} />
          </Switch>
        </div>
      </main>

      <BottomNav />
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
          <AppRoutes />
        </WouterRouter>
        <Toaster />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
