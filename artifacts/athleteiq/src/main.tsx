import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { setAuthTokenGetter } from "@workspace/api-client-react";
import { supabase } from "./lib/supabase";

// Keep a module-level cache of the latest access token so it is always
// available synchronously — avoids a getSession() round-trip on every
// request and prevents the race where Supabase hasn't yet hydrated its
// localStorage cache when the first API calls fire.
let _cachedToken: string | null = null;

supabase.auth.onAuthStateChange((_event, session) => {
  _cachedToken = session?.access_token ?? null;
});

// Seed the cache from whatever session is already persisted.
supabase.auth.getSession().then(({ data }) => {
  if (!_cachedToken) _cachedToken = data.session?.access_token ?? null;
});

setAuthTokenGetter(() => _cachedToken);

createRoot(document.getElementById("root")!).render(<App />);
