import { useState, useDeferredValue, useEffect, useRef } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "@/hooks/use-toast";
import {
  useGetFollowIncoming,
  useGetFollowFollowing,
  useGetFollowFollowers,
  useAcceptFollowRequest,
  useRemoveFollow,
  useSendFollowRequest,
  useSearchAthletes,
  useMarkAllNotificationsRead,
  getSearchAthletesQueryKey,
  getGetFollowIncomingQueryKey,
  getGetFollowFollowingQueryKey,
  getGetFollowFollowersQueryKey,
  getGetNotificationsUnreadCountQueryKey,
  getGetNotificationsQueryKey,
} from "@workspace/api-client-react";
import type { FollowEntry, AthleteSearchResult } from "@workspace/api-client-react";
import { Users, UserPlus, UserCheck, CheckCircle2, X, Clock, Search } from "lucide-react";
import VerifiedBadge, { type VerificationTier } from "@/components/VerifiedBadge";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

type Tab = "following" | "followers" | "requests";

// ── Avatar ─────────────────────────────────────────────────────────────

const AVATAR_COLORS = [
  "bg-primary/20 text-primary",
  "bg-sky-500/20 text-sky-400",
  "bg-amber-500/20 text-amber-400",
  "bg-violet-500/20 text-violet-400",
  "bg-emerald-500/20 text-emerald-400",
];

function Avatar({ name, photoUrl, size = "md" }: { name: string; photoUrl?: string | null; size?: "sm" | "md" }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const color = AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];
  const dim = size === "sm" ? "w-10 h-10" : "w-12 h-12";

  if (photoUrl) {
    return (
      <div className={cn(dim, "rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border")}>
        <img src={photoUrl} alt={name} className="w-full h-full object-cover" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        dim,
        "rounded-full flex-shrink-0 flex items-center justify-center font-display font-bold ring-2 ring-border",
        size === "sm" ? "text-sm" : "text-base",
        color,
      )}
    >
      {initials}
    </div>
  );
}

// ── Athlete info row ────────────────────────────────────────────────────

function AthleteInfo({
  name,
  username,
  school,
  position,
  verificationTier,
}: {
  name: string;
  username?: string | null;
  school?: string | null;
  position?: string | null;
  verificationTier?: string | null;
}) {
  return (
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-1.5 min-w-0">
        {username ? (
          <Link
            href={`/athlete/${username}`}
            className="font-semibold text-foreground text-sm hover:text-primary transition-colors truncate"
          >
            {name}
          </Link>
        ) : (
          <span className="font-semibold text-foreground text-sm truncate">{name}</span>
        )}
        <VerifiedBadge tier={verificationTier as VerificationTier} size="sm" />
      </div>
      {username && (
        <p className="text-[10px] font-mono text-muted-foreground leading-none mb-0.5">
          @{username}
        </p>
      )}
      <div className="flex flex-wrap items-center gap-1 mt-0.5">
        {school && (
          <span className="text-[10px] font-mono text-muted-foreground/70 truncate max-w-[130px]">
            {school}
          </span>
        )}
        {position && (
          <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 bg-surface border border-border rounded text-muted-foreground">
            {position}
          </span>
        )}
      </div>
    </div>
  );
}

// ── Entry card (Following / Followers / Requests lists) ──────────────

function EntryCard({
  entry,
  tab,
  onAccept,
  onRemove,
  accepting,
  removing,
}: {
  entry: FollowEntry;
  tab: Tab;
  onAccept: (id: number) => void;
  onRemove: (id: number) => void;
  accepting: boolean;
  removing: boolean;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-surface/30 transition-colors">
      {entry.username ? (
        <Link href={`/athlete/${entry.username}`} className="flex-shrink-0">
          <Avatar name={entry.name} photoUrl={entry.profilePhotoUrl} />
        </Link>
      ) : (
        <Avatar name={entry.name} photoUrl={entry.profilePhotoUrl} />
      )}

      <AthleteInfo
        name={entry.name}
        username={entry.username}
        school={entry.school}
        position={entry.position}
        verificationTier={entry.verificationTier}
      />

      <div className="flex items-center gap-1.5 flex-shrink-0">
        {tab === "requests" && (
          <>
            <button
              onClick={() => onAccept(entry.athleteId)}
              disabled={accepting}
              className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
            >
              <CheckCircle2 size={11} />
              Accept
            </button>
            <button
              onClick={() => onRemove(entry.athleteId)}
              disabled={removing}
              className="p-1.5 rounded-lg bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors disabled:opacity-50"
            >
              <X size={13} />
            </button>
          </>
        )}
        {tab === "following" && entry.status === "friends" && (
          <button
            onClick={() => onRemove(entry.athleteId)}
            disabled={removing}
            className="text-[10px] font-mono font-bold uppercase px-2.5 py-1.5 rounded-lg bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors disabled:opacity-50"
          >
            Unfollow
          </button>
        )}
        {tab === "following" && entry.status === "pending_sent" && (
          <div className="flex items-center gap-1.5">
            <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground">
              <Clock size={11} /> Pending
            </span>
            <button
              onClick={() => onRemove(entry.athleteId)}
              disabled={removing}
              className="p-1.5 rounded-lg bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors disabled:opacity-50"
            >
              <X size={13} />
            </button>
          </div>
        )}
        {tab === "followers" && (
          <span className="flex items-center gap-1 text-[10px] font-mono text-primary/80 font-bold uppercase">
            <UserCheck size={11} />
            Follows
          </span>
        )}
      </div>
    </div>
  );
}

// ── Search result card ─────────────────────────────────────────────────

function SearchCard({
  result,
  onSend,
  onAccept,
  onRemove,
  busy,
}: {
  result: AthleteSearchResult;
  onSend: (id: number) => void;
  onAccept: (id: number) => void;
  onRemove: (id: number) => void;
  busy: boolean;
}) {
  const { athleteId, name, username, school, position, verificationTier, followStatus } = result;

  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-surface/30 transition-colors">
      {username ? (
        <Link href={`/athlete/${username}`} className="flex-shrink-0">
          <Avatar name={name} photoUrl={result.profilePhotoUrl} />
        </Link>
      ) : (
        <Avatar name={name} photoUrl={result.profilePhotoUrl} />
      )}

      <AthleteInfo
        name={name}
        username={username}
        school={school}
        position={position}
        verificationTier={verificationTier}
      />

      <div className="flex-shrink-0">
        {followStatus === "none" && (
          <button
            onClick={() => onSend(athleteId)}
            disabled={busy}
            className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <UserPlus size={11} />
            Follow
          </button>
        )}
        {followStatus === "pending_sent" && (
          <div className="flex items-center gap-1.5">
            <span className="flex items-center gap-1 text-[10px] font-mono text-muted-foreground/70">
              <Clock size={11} /> Requested
            </span>
            <button
              onClick={() => onRemove(athleteId)}
              disabled={busy}
              className="p-1.5 rounded-lg bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors disabled:opacity-50"
            >
              <X size={12} />
            </button>
          </div>
        )}
        {followStatus === "pending_received" && (
          <button
            onClick={() => onAccept(athleteId)}
            disabled={busy}
            className="flex items-center gap-1 text-[10px] font-mono font-bold uppercase px-2.5 py-1.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors disabled:opacity-50"
          >
            <CheckCircle2 size={11} />
            Accept
          </button>
        )}
        {followStatus === "friends" && (
          <span className="flex items-center gap-1 text-[10px] font-mono text-primary/80 font-bold uppercase">
            <UserCheck size={11} />
            Following
          </span>
        )}
      </div>
    </div>
  );
}

// ── Skeleton list ──────────────────────────────────────────────────────

function SkeletonList({ count = 3 }: { count?: number }) {
  return (
    <div className="divide-y divide-border/60">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="flex items-center gap-3 px-4 py-3">
          <Skeleton className="w-12 h-12 rounded-full flex-shrink-0" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3 w-32" />
            <Skeleton className="h-2 w-48" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Empty state ────────────────────────────────────────────────────────

function EmptyState({ tab }: { tab: Tab }) {
  const config: Record<Tab, { Icon: typeof Users; title: string; desc: string }> = {
    following: {
      Icon: UserCheck,
      title: "Not following anyone yet",
      desc: "Search above to find teammates and competitors.",
    },
    followers: {
      Icon: Users,
      title: "No followers yet",
      desc: "As athletes connect with you, they'll appear here.",
    },
    requests: {
      Icon: UserPlus,
      title: "No pending requests",
      desc: "When someone sends you a follow request, it will appear here.",
    },
  };

  const { Icon, title, desc } = config[tab];

  return (
    <div className="flex flex-col items-center gap-3 py-16 px-8 text-center">
      <div className="w-14 h-14 rounded-full bg-surface border border-border flex items-center justify-center">
        <Icon size={24} className="text-muted-foreground" />
      </div>
      <div>
        <p className="font-semibold text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground mt-1 leading-snug">{desc}</p>
      </div>
    </div>
  );
}

// ── Main page ──────────────────────────────────────────────────────────

export default function Friends() {
  const [activeTab, setActiveTab] = useState<Tab>("following");
  const [searchInput, setSearchInput] = useState("");
  const searchQuery = useDeferredValue(searchInput.trim());
  const isSearching = searchQuery.length >= 1;
  const searchRef = useRef<HTMLInputElement>(null);
  const queryClient = useQueryClient();

  // ── Data fetching ──────────────────────────────────────────────────

  const { data: incoming = [], isLoading: loadingIncoming } = useGetFollowIncoming({
    query: {
      queryKey: getGetFollowIncomingQueryKey(),
      refetchInterval: 30_000,
      refetchOnWindowFocus: true,
    },
  });
  const { data: following = [], isLoading: loadingFollowing } = useGetFollowFollowing();
  const { data: followers = [], isLoading: loadingFollowers } = useGetFollowFollowers();

  const { data: searchResults = [], isFetching: searchFetching } = useSearchAthletes(
    { q: searchQuery },
    {
      query: {
        queryKey: getSearchAthletesQueryKey({ q: searchQuery }),
        enabled: isSearching,
        staleTime: 15_000,
      },
    },
  );

  // ── Mutations ──────────────────────────────────────────────────────

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: getGetFollowIncomingQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetFollowFollowingQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetFollowFollowersQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getSearchAthletesQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetNotificationsUnreadCountQueryKey() });
    void queryClient.invalidateQueries({ queryKey: getGetNotificationsQueryKey() });
  };

  const onMutationError = (action: string) => (err: unknown) => {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[Friends] ${action} failed:`, err);
    toast({ title: `${action} failed`, description: msg, variant: "destructive" });
  };

  const { mutate: send, isPending: sending } = useSendFollowRequest({
    mutation: { onSuccess: invalidateAll, onError: onMutationError("Follow") },
  });
  const { mutate: accept, isPending: accepting } = useAcceptFollowRequest({
    mutation: { onSuccess: invalidateAll, onError: onMutationError("Accept request") },
  });
  const { mutate: remove, isPending: removing } = useRemoveFollow({
    mutation: { onSuccess: invalidateAll, onError: onMutationError("Unfollow") },
  });
  const { mutate: markRead } = useMarkAllNotificationsRead();

  // Mark notifications read when viewing Requests tab
  useEffect(() => {
    if (activeTab === "requests" && incoming.length > 0) {
      markRead();
      void queryClient.invalidateQueries({ queryKey: getGetNotificationsUnreadCountQueryKey() });
    }
  }, [activeTab, incoming.length, markRead, queryClient]);

  // ── Tab config ─────────────────────────────────────────────────────

  const TABS: { id: Tab; label: string; data: FollowEntry[]; loading: boolean; count?: number }[] = [
    { id: "following", label: "Following", data: following, loading: loadingFollowing, count: following.length },
    { id: "followers", label: "Followers", data: followers, loading: loadingFollowers, count: followers.length },
    { id: "requests", label: "Requests", data: incoming, loading: loadingIncoming, count: incoming.length },
  ];

  const activeTabConfig = TABS.find((t) => t.id === activeTab)!;

  return (
    <div className="px-4 py-5 space-y-4 animate-fade-up">

      {/* Header */}
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-center flex-shrink-0">
          <Users size={18} className="text-primary" />
        </div>
        <div>
          <p className="text-[9px] font-mono uppercase tracking-widest text-muted-foreground leading-none">
            Social
          </p>
          <h1 className="font-display font-bold text-xl text-foreground leading-tight tracking-wide">
            Connections
          </h1>
        </div>
        {incoming.length > 0 && (
          <button
            onClick={() => setActiveTab("requests")}
            className="ml-auto flex items-center gap-1.5 text-[10px] font-mono font-bold px-2.5 py-1.5 rounded-full bg-primary text-primary-foreground animate-pulse"
          >
            <span className="w-1.5 h-1.5 rounded-full bg-primary-foreground" />
            {incoming.length} new request{incoming.length !== 1 ? "s" : ""}
          </button>
        )}
      </div>

      {/* Search bar — always visible */}
      <div className="relative">
        <Search
          size={15}
          className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
        />
        <input
          ref={searchRef}
          type="search"
          placeholder="Search athletes by name, @username, or school…"
          value={searchInput}
          onChange={(e) => setSearchInput(e.target.value)}
          autoComplete="off"
          className="w-full bg-surface border border-border rounded-xl pl-9 pr-10 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary/60 transition-colors"
        />
        {searchFetching && (
          <div className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin" />
        )}
        {searchInput && !searchFetching && (
          <button
            onClick={() => setSearchInput("")}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors"
          >
            <X size={14} />
          </button>
        )}
      </div>

      {/* Search results OR tab view */}
      {isSearching ? (
        /* ── Search results ── */
        <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
          {searchFetching && searchResults.length === 0 ? (
            <SkeletonList />
          ) : searchResults.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-12 px-6 text-center">
              <p className="font-semibold text-foreground text-sm">No athletes found</p>
              <p className="text-xs text-muted-foreground">
                Try a different name, @username, or school name.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-border/60">
              {searchResults.map((r) => (
                <SearchCard
                  key={r.athleteId}
                  result={r}
                  onSend={(id) => send({ athleteId: id })}
                  onAccept={(id) => accept({ athleteId: id })}
                  onRemove={(id) => remove({ athleteId: id })}
                  busy={sending || accepting || removing}
                />
              ))}
            </div>
          )}
        </div>
      ) : (
        /* ── Tab view ── */
        <>
          {/* Tab bar */}
          <div className="flex bg-surface rounded-xl border border-border p-1 gap-1">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={cn(
                  "relative flex-1 flex items-center justify-center gap-1.5 text-[9px] font-mono font-bold uppercase tracking-wider py-2 rounded-lg transition-all duration-200",
                  activeTab === tab.id
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                <span>{tab.label}</span>
                {tab.id === "requests" && tab.count! > 0 && (
                  <span
                    className={cn(
                      "min-w-[16px] h-4 px-1 rounded-full text-[8px] font-bold flex items-center justify-center",
                      activeTab === "requests"
                        ? "bg-primary-foreground text-primary"
                        : "bg-primary text-primary-foreground",
                    )}
                  >
                    {tab.count}
                  </span>
                )}
                {tab.id !== "requests" && tab.count! > 0 && (
                  <span
                    className={cn(
                      "min-w-[16px] h-4 px-1 rounded-full text-[8px] font-bold flex items-center justify-center",
                      activeTab === tab.id
                        ? "bg-primary-foreground/20 text-primary-foreground"
                        : "bg-surface border border-border text-muted-foreground",
                    )}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            ))}
          </div>

          {/* Content panel */}
          <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
            {activeTabConfig.loading ? (
              <SkeletonList />
            ) : activeTabConfig.data.length === 0 ? (
              <EmptyState tab={activeTab} />
            ) : (
              <div className="divide-y divide-border/60">
                {activeTabConfig.data.map((entry) => (
                  <EntryCard
                    key={entry.athleteId}
                    entry={entry}
                    tab={activeTab}
                    onAccept={(id) => accept({ athleteId: id })}
                    onRemove={(id) => remove({ athleteId: id })}
                    accepting={accepting}
                    removing={removing}
                  />
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
