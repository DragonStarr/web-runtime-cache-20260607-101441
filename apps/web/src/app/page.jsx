"use client";
import { useEffect } from "react";
import { useApp } from "../lib/store";
import { C } from "../lib/theme";
import TabBar from "../components/TabBar";
import Splash from "../components/screens/Splash";
import Onboarding from "../components/screens/Onboarding";
import LocationPermission from "../components/screens/LocationPermission";
import Anketa from "../components/screens/Anketa";
import MapScreen from "../components/screens/MapScreen";
import SwipeDeck from "../components/screens/SwipeDeck";
import Candidate from "../components/screens/Candidate";
import Matches from "../components/screens/Matches";
import Feed from "../components/screens/Feed";
import Settings from "../components/screens/Settings";
import Paywall from "../components/screens/Paywall";

export default function App() {
  const { screen, tab } = useApp();
  const setTheme = useApp((s) => s.setTheme);
  const bootstrap = useApp((s) => s.bootstrap);

  // Применяем сохранённую тему при запуске (тёмная по умолчанию).
  useEffect(() => {
    const saved =
      (typeof localStorage !== "undefined" &&
        localStorage.getItem("ryadom-theme")) ||
      "dark";
    setTheme(saved);
  }, [setTheme]);

  // Бутстрап: подтягиваем профиль/ленту/мэтчи с сервера (безопасно при оффлайне).
  useEffect(() => {
    bootstrap();
  }, [bootstrap]);

  let content;
  if (screen === "splash") content = <Splash />;
  else if (screen === "onboarding") content = <Onboarding />;
  else if (screen === "location") content = <LocationPermission />;
  else if (screen === "anketa") content = <Anketa />;
  else if (screen === "candidate") content = <Candidate />;
  else if (screen === "paywall") content = <Paywall />;
  else {
    // main: вкладки
    const tabView =
      tab === "map" ? (
        <MapScreen />
      ) : tab === "swipe" ? (
        <SwipeDeck />
      ) : tab === "feed" ? (
        <Feed />
      ) : tab === "matches" ? (
        <Matches />
      ) : (
        <Settings />
      );
    content = (
      <>
        <div className="flex-1 flex flex-col overflow-hidden">{tabView}</div>
        <TabBar />
      </>
    );
  }

  return (
    <div
      className="w-full flex justify-center"
      style={{ backgroundColor: "#05060A", minHeight: "100dvh" }}
    >
      {/* мобильный фрейм, центрирован на десктопе */}
      <div
        className="w-full max-w-[440px] flex flex-col relative overflow-hidden"
        style={{ backgroundColor: C.bg, minHeight: "100dvh", color: C.text }}
      >
        {content}
      </div>
    </div>
  );
}
