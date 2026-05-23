import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

type VerifyState = "loading" | "success" | "error";

export default function EmailVerified() {
  const [, navigate] = useLocation();
  const [state, setState] = useState<VerifyState>("loading");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    // Supabase JS SDK automatically detects and exchanges the
    // #access_token/refresh_token hash fragment on page load
    // (detectSessionInUrl defaults to true).
    // onAuthStateChange fires with SIGNED_IN once the exchange completes.
    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
        setState("success");
      }
    });

    // Also handle the case where the session was already established
    // before this component mounted (e.g., user refreshes the /verified page).
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) {
        setErrorMsg(error.message);
        setState("error");
        return;
      }
      if (data.session) {
        setState("success");
        return;
      }
      // No session yet — check if the hash contains an error
      const hash = window.location.hash;
      if (hash.includes("error=")) {
        const params = new URLSearchParams(hash.slice(1));
        setErrorMsg(
          params.get("error_description") ??
            "The verification link is invalid or has expired.",
        );
        setState("error");
      }
      // Otherwise stay in loading — onAuthStateChange will fire when the
      // SDK finishes processing the hash.
    });

    return () => listener.subscription.unsubscribe();
  }, []);

  // Auto-navigate to dashboard 4 seconds after success
  useEffect(() => {
    if (state !== "success") return;
    const t = setTimeout(() => navigate("/"), 4000);
    return () => clearTimeout(t);
  }, [state, navigate]);

  return (
    <div className="min-h-dvh bg-background flex flex-col items-center justify-center px-5 py-10 relative overflow-hidden">
      {/* Background glows */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[400px] bg-primary/5 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 right-0 w-[300px] h-[300px] bg-green-500/5 rounded-full blur-3xl pointer-events-none" />

      {/* Branding */}
      <div className="mb-10 text-center animate-fade-up">
        <div className="inline-flex items-center gap-2 mb-4">
          <div className="w-10 h-10 rounded-xl bg-primary flex items-center justify-center">
            <span className="font-display font-bold text-lg text-primary-foreground leading-none">
              IQ
            </span>
          </div>
        </div>
        <h1 className="font-display font-bold text-5xl tracking-wide text-foreground leading-none">
          Athlete<span className="text-primary">IQ</span>
        </h1>
        <p className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground mt-3">
          Verified Athlete Development
        </p>
      </div>

      {/* Card */}
      <div className="w-full max-w-sm animate-fade-up delay-100">
        <div className="bg-card border border-border rounded-2xl p-8 card-glow text-center">
          {state === "loading" && (
            <>
              <div className="flex justify-center mb-5">
                <Loader2
                  size={48}
                  className="text-primary animate-spin"
                  strokeWidth={1.5}
                />
              </div>
              <h2 className="font-display font-bold text-2xl text-foreground tracking-wide">
                Verifying…
              </h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Confirming your email address. This only takes a moment.
              </p>
            </>
          )}

          {state === "success" && (
            <>
              {/* Animated success ring */}
              <div className="flex justify-center mb-5">
                <div className="relative">
                  <div className="absolute inset-0 rounded-full bg-green-500/20 animate-ping" />
                  <div className="relative w-16 h-16 rounded-full bg-green-500/10 border border-green-500/30 flex items-center justify-center">
                    <CheckCircle2
                      size={32}
                      className="text-green-400"
                      strokeWidth={1.5}
                    />
                  </div>
                </div>
              </div>

              <h2 className="font-display font-bold text-2xl text-foreground tracking-wide">
                Email Verified
              </h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                Your AthleteIQ profile is now active.
              </p>

              <button
                onClick={() => navigate("/")}
                className="mt-6 w-full bg-primary text-primary-foreground font-bold py-3.5 rounded-xl text-sm hover:bg-primary/90 active:scale-[0.98] transition-all duration-150 shadow-lg shadow-primary/20"
              >
                Continue to Dashboard
              </button>

              <p className="text-[10px] font-mono text-muted-foreground/40 mt-4">
                Redirecting automatically…
              </p>
            </>
          )}

          {state === "error" && (
            <>
              <div className="flex justify-center mb-5">
                <div className="w-16 h-16 rounded-full bg-red-500/10 border border-red-500/30 flex items-center justify-center">
                  <XCircle
                    size={32}
                    className="text-red-400"
                    strokeWidth={1.5}
                  />
                </div>
              </div>

              <h2 className="font-display font-bold text-2xl text-foreground tracking-wide">
                Verification Failed
              </h2>
              <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
                {errorMsg ?? "The link may have expired. Please try signing up again."}
              </p>

              <button
                onClick={() => navigate("/")}
                className="mt-6 w-full border border-border text-foreground font-semibold py-3.5 rounded-xl text-sm hover:bg-surface active:scale-[0.98] transition-all duration-150"
              >
                Back to Login
              </button>
            </>
          )}
        </div>
      </div>

      <p className="text-[10px] font-mono text-muted-foreground/40 mt-8 text-center animate-fade-in delay-500">
        High school football · Combine metrics · Recruiting reports
      </p>
    </div>
  );
}
