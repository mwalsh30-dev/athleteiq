import { useState } from "react";
import { Link } from "wouter";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetFollowFriends,
  useGetFollowIncoming,
  useGetFollowFollowing,
  useGetFollowFollowers,
  useAcceptFollowRequest,
  useRemoveFollow,
  getGetFollowFriendsQueryKey,
  getGetFollowIncomingQueryKey,
  getGetFollowFollowingQueryKey,
  getGetFollowFollowersQueryKey,
} from "@workspace/api-client-react";
import type { FollowEntry } from "@workspace/api-client-react";
import { Users, UserPlus, UserCheck, CheckCircle2, X, Clock } from "lucide-react";
import VerifiedBadge, { type VerificationTier } from "@/components/VerifiedBadge";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

type Tab = "friends" | "requests" | "following" | "followers";

// ── Avatar ──────────────────────────────────────────────────────────────

const AVATAR_COLORS = [
  "bg-primary/20 text-primary",
  "bg-sky-500/20 text-sky-400",
  "bg-amber-500/20 text-amber-400",
  "bg-violet-500/20 text-violet-400",
  "bg-emerald-500/20 text-emerald-400",
];

function Avatar({ name, photoUrl }: { name: string; photoUrl?: string | null }) {
  const initials = name
    .split(" ")
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
  const color = AVATAR_COLORS[name.charCodeAt(0) % AVATAR_COLORS.length];

  if (photoUrl) {
    return (
      <div className="w-12 h-12 rounded-full overflow-hidden flex-shrink-0 ring-2 ring-border">
        <img src={photoUrl} alt={name} className="w-full h-full object-cover" />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "w-12 h-12 rounded-full flex-shrink-0 flex items-center justify-center font-display font-bold text-base ring-2 ring-border",
        color,
      )}
    >
      {initials}
    </div>
  );
}

// ── Entry card ───────────────────────────────────────────────────────────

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
  const nameEl = entry.username ? (
    <Link
      href={`/athlete/${entry.username}`}
      className="font-semibold text-foreground text-sm hover:text-primary transition-colors truncate"
    >
      {entry.name}
    </Link>
  ) : (
    <span className="font-semibold text-foreground text-sm truncate">{entry.name}</span>
  );

  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-surface/30 transition-colors">
      {entry.username ? (
        <Link href={`/athlete/${entry.username}`} className="flex-shrink-0">
          <Avatar name={entry.name} photoUrl={entry.profilePhotoUrl} />
        </Link>
      ) : (
        <Avatar name={entry.name} photoUrl={entry.profilePhotoUrl} />
      )}

      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5 min-w-0">
          {nameEl}
          <VerifiedBadge tier={entry.verificationTier as VerificationTier} size="sm" />
        </div>
        {entry.username && (
          <p className="text-[10px] font-mono text-muted-foreground leading-none mb-0.5">
            @{entry.username}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1 mt-0.5">
          {entry.school && (
            <span className="text-[10px] font-mono text-muted-foreground/70 truncate max-w-[130px]">
              {entry.school}
            </span>
          )}
          {entry.position && (
            <span className="text-[9px] font-mono font-bold uppercase px-1.5 py-0.5 bg-surface border border-border rounded text-muted-foreground">
              {entry.position}
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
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
        {tab === "friends" && (
          <button
            onClick={() => onRemove(entry.athleteId)}
            disabled={removing}
            className="text-[10px] font-mono font-bold uppercase px-2.5 py-1.5 rounded-lg bg-surface border border-border text-muted-foreground hover:text-red-400 hover:border-red-500/40 hover:bg-red-500/10 transition-colors disabled:opacity-50"
          >
            Unfriend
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
      </div>
    </div>
  );
}

// ── Empty state ──────────────────────────────────────────────────────────

function EmptyState({ tab }: { tab: Tab }) {
  const config = {
    friends: {
      Icon: Users,
      title: "No friends yet",
      desc: "Find athletes on the Rankings page and send a friend request.",
      link: true,
    },
    requests: {
      Icon: UserPlus,
      title: "No pending requests",
      desc: "When someone sends you a friend request, it will appear here.",
      link: false,
    },
    following: {
      Icon: UserCheck,
      title: "Not following anyone",
      desc: "Browse the Rankings to discover and follow other athletes.",
      link: true,
    },
    followers: {
      Icon: Users,
      title: "No followers yet",
      desc: "As you connect with teammates, they'll appear here.",
      link: false,
    },
  } as const;

  const { Icon, title, desc, link } = config[tab];

  return (
    <div className="flex flex-col items-center gap-3 py-16 px-8 text-center">
      <div className="w-14 h-14 rounded-full bg-surface border border-border flex items-center justify-center">
        <Icon size={24} className="text-muted-foreground" />
      </div>
      <div>
        <p className="font-semibold text-foreground">{title}</p>
        <p className="text-sm text-muted-foreground mt-1 leading-snug">{desc}</p>
      </div>
      {link && (
        <Link
          href="/rankings"
          className="text-sm font-semibold text-primary hover:underline mt-1"
        >
          Go to Rankings →
        </Link>
      )}
    </div>
  );
}

// ── Main page ────────────────────────────────────────────────────────────

export default function Friends() {
  const [activeTab, setActiveTab] = useState<Tab>("friends");
  const queryClient = useQueryClient();

  const { data: friends = [], isLoading: loadingFriends } = useGetFollowFriends();
  const { data: incoming = [], isLoading: loadingIncoming } = useGetFollowIncoming();
  const { data: following = [], isLoading: loadingFollowing } = useGetFollowFollowing();
  const { data: followers = [], isLoading: loadingFollowers } = useGetFollowFollowers();

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: getGetFollowFriendsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetFollowIncomingQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetFollowFollowingQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetFollowFollowersQueryKey() });
  };

  const { mutate: accept, isPending: accepting } = useAcceptFollowRequest({
    mutation: { onSuccess: invalidateAll },
  });

  const { mutate: remove, isPending: removing } = useRemoveFollow({
    mutation: { onSuccess: invalidateAll },
  });

  type TabConfig = { id: Tab; label: string; data: FollowEntry[]; loading: boolean };

  const TABS: TabConfig[] = [
    { id: "friends", label: "Friends", data: friends, loading: loadingFriends },
    { id: "requests", label: "Requests", data: incoming, loading: loadingIncoming },
    { id: "following", label: "Following", data: following, loading: loadingFollowing },
    { id: "followers", label: "Followers", data: followers, loading: loadingFollowers },
  ];

  const active = TABS.find((t) => t.id === activeTab)!;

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
            Friends
          </h1>
        </div>
        {incoming.length > 0 && (
          <span className="ml-auto text-[10px] font-mono font-bold px-2 py-1 rounded-full bg-primary text-primary-foreground">
            {incoming.length} request{incoming.length !== 1 ? "s" : ""}
          </span>
        )}
      </div>

      {/* Tab bar */}
      <div className="flex bg-surface rounded-xl border border-border p-1 gap-1">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              "relative flex-1 text-[9px] font-mono font-bold uppercase tracking-wider py-2 rounded-lg transition-all duration-200",
              activeTab === tab.id
                ? "bg-primary text-primary-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {tab.label}
            {tab.id === "requests" && incoming.length > 0 && (
              <span
                className={cn(
                  "absolute -top-1 -right-1 w-4 h-4 rounded-full text-[8px] font-bold flex items-center justify-center",
                  activeTab === "requests"
                    ? "bg-background text-primary"
                    : "bg-primary text-primary-foreground",
                )}
              >
                {incoming.length}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* List */}
      <div className="rounded-2xl bg-card border border-border overflow-hidden card-glow">
        {active.loading ? (
          <div className="divide-y divide-border/60">
            {[1, 2, 3].map((i) => (
              <div key={i} className="flex items-center gap-3 px-4 py-3">
                <Skeleton className="w-12 h-12 rounded-full flex-shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-3 w-32" />
                  <Skeleton className="h-2 w-48" />
                </div>
              </div>
            ))}
          </div>
        ) : active.data.length === 0 ? (
          <EmptyState tab={activeTab} />
        ) : (
          <div className="divide-y divide-border/60">
            {active.data.map((entry) => (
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
    </div>
  );
}
