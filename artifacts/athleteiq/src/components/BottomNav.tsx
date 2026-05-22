import { useLocation } from "wouter";
import { LayoutDashboard, ClipboardList, Trophy, FileText, User } from "lucide-react";

const NAV_ITEMS = [
  { path: "/", label: "Dashboard", icon: LayoutDashboard },
  { path: "/log", label: "Log", icon: ClipboardList },
  { path: "/rankings", label: "Rankings", icon: Trophy },
  { path: "/report", label: "Report", icon: FileText },
  { path: "/profile", label: "Profile", icon: User },
];

export default function BottomNav() {
  const [location, setLocation] = useLocation();

  return (
    <nav
      data-testid="bottom-nav"
      className="fixed bottom-0 left-0 right-0 z-50 bg-card border-t border-border"
      style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
    >
      <div className="flex items-stretch max-w-lg mx-auto">
        {NAV_ITEMS.map(({ path, label, icon: Icon }) => {
          const active = location === path || (path !== "/" && location.startsWith(path));
          return (
            <button
              key={path}
              data-testid={`nav-${label.toLowerCase()}`}
              onClick={() => setLocation(path)}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 py-2 text-xs font-medium transition-colors ${
                active
                  ? "text-primary"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon
                size={22}
                strokeWidth={active ? 2.5 : 1.8}
                className={active ? "text-primary" : ""}
              />
              <span className={`text-[10px] ${active ? "text-primary" : ""}`}>{label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
