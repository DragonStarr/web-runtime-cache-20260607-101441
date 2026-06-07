import { C } from "../lib/theme";

export default function AppFrame({ children }) {
  return (
    <div
      className="w-full flex justify-center"
      style={{ backgroundColor: "#05060A", minHeight: "100dvh" }}
    >
      <div
        className="w-full max-w-[440px] flex flex-col relative overflow-hidden"
        style={{ backgroundColor: C.bg, minHeight: "100dvh", color: C.text }}
      >
        {children}
      </div>
    </div>
  );
}
