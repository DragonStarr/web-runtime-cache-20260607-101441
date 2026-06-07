"use client";
import { useEffect } from "react";
import { useApp } from "../lib/store";
import TabBar from "./TabBar";
import AppFrame from "./AppFrame";
import Splash from "./screens/Splash";
import Onboarding from "./screens/Onboarding";
import LocationPermission from "./screens/LocationPermission";
import Anketa from "./screens/Anketa";
import MapScreen from "./screens/MapScreen";
import SwipeDeck from "./screens/SwipeDeck";
import Candidate from "./screens/Candidate";
import Matches from "./screens/Matches";
import Feed from "./screens/Feed";
import Settings from "./screens/Settings";
import Paywall from "./screens/Paywall";
import ActiveSearchScreen from "./screens/ActiveSearchScreen";

export default function RyadomApp() {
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
  else if (screen === "activeSearch") content = <ActiveSearchScreen />;
  else {
    // main: вкладки
    const tabView =
      tab === "map" ? (
        <MapScreen />
      ) : tab === "search" ? (
        <ActiveSearchScreen embedded />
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

  return <AppFrame>{content}</AppFrame>;
}
