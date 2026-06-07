import { useState } from "react";
import { useApp } from "../../lib/store";
import { C } from "../../lib/theme";
import { Btn } from "../ui";
import { Navigation, Lock, EyeOff } from "lucide-react";
import { MOSCOW } from "../../lib/geo";

export default function LocationPermission() {
  const go = useApp((s) => s.go);
  const grantGeo = useApp((s) => s.grantGeo);
  const [loading, setLoading] = useState(false);

  // Объясняем выгоду ДО системного диалога; гео OFF по умолчанию.
  const enable = () => {
    setLoading(true);
    if (typeof navigator !== "undefined" && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          grantGeo({ lat: pos.coords.latitude, lng: pos.coords.longitude });
          setLoading(false);
          go("anketa");
        },
        () => {
          // отказ/ошибка — используем Москву для демо
          grantGeo(MOSCOW);
          setLoading(false);
          go("anketa");
        },
        { timeout: 8000 },
      );
    } else {
      grantGeo(MOSCOW);
      setLoading(false);
      go("anketa");
    }
  };

  const Bullet = ({ icon: Icon, title, text }) => (
    <div className="flex items-start gap-3">
      <div
        className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: C.card }}
      >
        <Icon size={20} color={C.cool} />
      </div>
      <div>
        <p
          className="font-manrope font-semibold text-[15px]"
          style={{ color: C.text }}
        >
          {title}
        </p>
        <p
          className="font-manrope text-[13px] mt-0.5 leading-relaxed"
          style={{ color: C.text2 }}
        >
          {text}
        </p>
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col px-6 pt-12 pb-10">
      <div className="flex-1">
        <div
          className="w-16 h-16 rounded-[22px] flex items-center justify-center mb-6"
          style={{ background: `linear-gradient(135deg, ${C.cool}, #7AA2FF)` }}
        >
          <Navigation size={32} color="#0A0C12" />
        </div>
        <h2
          className="font-manrope font-bold text-[28px] leading-tight"
          style={{ color: C.text }}
        >
          Включить геолокацию?
        </h2>
        <p
          className="font-manrope text-[15px] mt-2 mb-8 leading-relaxed"
          style={{ color: C.text2 }}
        >
          Чтобы показать, кто рядом. Сейчас геолокация выключена — ты решаешь,
          когда её включить.
        </p>
        <div className="flex flex-col gap-5">
          <Bullet
            icon={Navigation}
            title="Только зона, не точка"
            text="Координаты «размываются» на 300–700 м прямо на устройстве."
          />
          <Bullet
            icon={Lock}
            title="Точное место не хранится"
            text="На сервер уходит лишь зашумлённая ячейка карты."
          />
          <Bullet
            icon={EyeOff}
            title="Режим-призрак"
            text="В любой момент можно стать невидимым для всех."
          />
        </div>
      </div>

      <div className="flex flex-col gap-3">
        <Btn full variant="cool" onClick={enable} disabled={loading}>
          {loading ? "Определяем зону…" : "Включить геолокацию"}
        </Btn>
        <button
          onClick={() => go("anketa")}
          className="font-manrope text-[14px] font-medium py-2"
          style={{ color: C.muted }}
        >
          Не сейчас
        </button>
      </div>
    </div>
  );
}
