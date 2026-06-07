// ReferralPromptBanner - floating moment-trigger banner after first match.
// slide-up bounce in, slide-down out. CSS only, compositor-only.
// REFERENCE (June 2026): Rivo in-product referral at aha-moment,
//   Cello VEED -90.4% CAC via in-product prompt, Andrew Chen ask-at-peak-emotion.
import { useState } from "react";
import { C } from "../../lib/theme";
import { Gift, X, Send } from "lucide-react";
import { buildInviteLink } from "../../lib/referral";

var BOT = "ryadom_app_bot";

var KF =
  "@keyframes bannerIn{0%{transform:translateY(110%);opacity:0}60%{transform:translateY(-6px);opacity:1}100%{transform:translateY(0);opacity:1}}" +
  "@keyframes bannerOut{0%{opacity:1;transform:translateY(0)}100%{opacity:0;transform:translateY(110%)}}" +
  "@media(prefers-reduced-motion:reduce){.rp-banner{animation:none!important}}";

export default function ReferralPromptBanner(props) {
  var refCode = props.refCode;
  var onDismiss = props.onDismiss;
  var leaving = useState(false);
  var isLeaving = leaving[0];
  var setLeaving = leaving[1];

  var dismiss = function() {
    setLeaving(true);
    setTimeout(function() { if (onDismiss) onDismiss(); }, 320);
  };

  var link = buildInviteLink(BOT, refCode || "");
  var txt = "\u0417\u0430\u043b\u0435\u0442\u0430\u0439 \u0432 \u00ab\u0420\u044f\u0434\u043e\u043c\u00bb \u2014 3 \u0434\u043d\u044f \u043f\u0440\u0435\u043c\u0438\u0443\u043c\u0430 \uD83C\uDF81";
  var share = "https://t.me/share/url?url=" + encodeURIComponent(link) + "&text=" + encodeURIComponent(txt);

  var wrap = {
    position: "fixed", bottom: 80, left: 16, right: 16, zIndex: 120,
    backgroundColor: C.card, border: "1px solid " + C.hairline,
    borderRadius: 20, padding: "14px 16px",
    boxShadow: "0 8px 32px rgba(0,0,0,0.28)",
    display: "flex", alignItems: "center", gap: 12,
    animationName: isLeaving ? "bannerOut" : "bannerIn",
    animationDuration: isLeaving ? "0.3s" : "0.48s",
    animationTimingFunction: "cubic-bezier(0.34,1.56,0.64,1)",
    animationFillMode: "both",
  };
  var icon = {
    width: 44, height: 44, borderRadius: 12, flexShrink: 0,
    backgroundColor: "color-mix(in srgb, var(--c-warm) 18%, transparent)",
    color: C.warm, display: "flex", alignItems: "center", justifyContent: "center",
  };
  var close = {
    position: "absolute", top: 10, right: 12,
    color: C.muted, background: "none", border: "none", cursor: "pointer", padding: 2,
  };
  var btn = {
    backgroundColor: C.warm, color: "#0A0C12",
    borderRadius: 10, padding: "7px 12px", fontWeight: 700, fontSize: 13,
    display: "flex", alignItems: "center", gap: 5,
    flexShrink: 0, whiteSpace: "nowrap", textDecoration: "none",
  };
  var titleSt = { color: C.text };
  var subSt = { color: C.text2 };

  return (
    <div>
      <style>{KF}</style>
      <div className="rp-banner font-manrope" style={wrap} role="dialog" aria-label="\u041f\u0440\u0438\u0433\u043b\u0430\u0441\u0438 \u0434\u0440\u0443\u0433\u0430">
        <button style={close} onClick={dismiss} aria-label="\u0417\u0430\u043a\u0440\u044b\u0442\u044c"><X size={16} /></button>
        <div style={icon}><Gift size={22} /></div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-[13.5px] leading-tight" style={titleSt}>
            \u0415\u0441\u0442\u044c \u043c\u044d\u0442\u0447! \u041f\u043e\u0437\u043e\u0432\u0438 \u0434\u0440\u0443\u0433\u0430 \uD83C\uDF81
          </p>
          <p className="text-[12px] mt-0.5" style={subSt}>
            \u041e\u043d \u043f\u043e\u043b\u0443\u0447\u0438\u0442 3 \u0434\u043d\u044f \u043f\u0440\u0435\u043c\u0438\u0443\u043c\u0430, \u0442\u044b \u2014 \u0431\u0443\u0441\u0442
          </p>
        </div>
        <a href={share} target="_blank" rel="noreferrer" style={btn}>
          <Send size={13} /> \u041f\u043e\u0437\u0432\u0430\u0442\u044c
        </a>
      </div>
    </div>
  );
}
