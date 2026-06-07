import { useApp } from "../lib/store";
import { C } from "../lib/theme";
import { Map, Layers, Newspaper, Heart, User, Radar } from "lucide-react";

const TABS = [
  { id: "map", icon: Map, label: "Карта" },
  { id: "search", icon: Radar, label: "Позвать" },
  { id: "swipe", icon: Layers, label: "Люди" },
  { id: "feed", icon: Newspaper, label: "На душе" },
  { id: "matches", icon: Heart, label: "Чаты" },
  { id: "profile", icon: User, label: "Профиль" },
];

export default function TabBar() {
  const { tab, setTab, matches } = useApp();
  return (
    <div
      className="flex items-stretch shrink-0"
      style={{
        backgroundColor: C.surface,
        borderTop: `1px solid ${C.hairline}`,
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      {TABS.map((t) => {
        const active = tab === t.id;
        const Icon = t.icon;
        const showBadge = t.id === "matches" && matches.length > 0;
        return (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="flex-1 flex flex-col items-center gap-1 py-2.5 active:scale-95 transition-transform relative"
          >
            <div className="relative">
              <Icon
                size={24}
                color={active ? C.warm : C.muted}
                fill={active && t.id === "matches" ? C.warm : "none"}
              />
              {showBadge && (
                <span
                  className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full flex items-center justify-center font-manrope text-[10px] font-bold"
                  style={{ backgroundColor: C.like, color: "#fff" }}
                >
                  {matches.length}
                </span>
              )}
            </div>
            <span
              className="font-manrope text-[9.5px] font-semibold"
              style={{ color: active ? C.warm : C.muted }}
            >
              {t.label}
            </span>
          </button>
        );
      })}
    </div>
  );
}
