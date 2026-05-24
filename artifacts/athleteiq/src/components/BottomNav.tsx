import { useLocation } from "wouter";
import { LayoutDashboard, ClipboardList, Trophy, FileText, User } from "lucide-react";
import { useGetNotificationsUnreadCount } from "@workspace/api-client-react";

const NAV_ITEMS = [
  { path: "/", label: "Home", icon: LayoutDashboard },
  { path: "/log", label: "Log", icon: ClipboardList },
  { path: "/rankings", label: "Rankings", icon: Trophy },
  { path: "/report", label: "Report", icon: FileText },
  { path: "/profile", label: "Profile", icon: User },
];

export default function BottomNav() {
  const [location, setLocation] = useLocation();
  const { data: unreadData } = useGetNotificationsUnreadCount();
  const unreadCount = unreadData?.count ?? 0;

  return (
    <nav
      data-testid="bottom-nav"
      className="fixed bottom-0 left-0 right-0 z-50 bg-background/85 backdrop-blur-2xl border-t border-border/60"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-stretch max-w-lg mx-auto h-16">
        {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
          const active = location === path || (path !== "/" && location.startsWith(path));
          const isProfile = path === "/profile";

          return (
            <button
              key={path}
              data-testid={`nav-${label.toLowerCase()}`}
              onClick={() => setLocation(path)}
              className="relative flex flex-col items-center justify-center gap-1 flex-1 transition-all duration-200 group"
            >
              <span
                className={`absolute top-0 left-1/2 -translate-x-1/2 h-0.5 rounded-full bg-primary transition-all duration-300 ${
                  active ? "w-8 opacity-100" : "w-0 opacity-0"
                }`}
              />

              <div className={`relative p-1.5 rounded-lg transition-all duration-200 ${
                active ? "bg-primary/10" : "group-hover:bg-surface"
              }`}>
                <Icon
                  size={20}
                  strokeWidth={active ? 2.5 : 1.8}
                  className={`transition-colors duration-200 ${
                    active ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
                  }`}
                />
                {isProfile && unreadCount > 0 && (
                  <span className="absolute top-0.5 right-0.5 w-2 h-2 rounded-full bg-primary shadow-[0_0_6px_theme(colors.primary.DEFAULT)] animate-pulse" />
                )}
              </div>

              <span className={`text-[9px] font-semibold tracking-wider uppercase transition-colors duration-200 ${
                active ? "text-primary" : "text-muted-foreground group-hover:text-foreground"
              }`}>
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
