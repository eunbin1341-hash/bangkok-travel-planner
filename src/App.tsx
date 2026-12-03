import { useState, type ReactNode } from "react";
import { APIProvider } from "@vis.gl/react-google-maps";
import { IconBookOpenLine, IconCalendarLine, IconCheckmarkClipboardLine, IconToolboxLine, IconWonLine } from "@karrotmarket/react-monochrome-icon";
import { SnackbarAvoidOverlap, SnackbarProvider } from "seed-design/ui/snackbar";
import { StoreProvider } from "./store";
import { MAPS_KEY } from "./lib/routes";
import { Itinerary } from "./screens/Itinerary";
import { Tools } from "./screens/Tools";
import { Expenses } from "./screens/Expenses";
import { Info } from "./screens/Info";
import { Guide } from "./screens/Guide";
import { Checklist } from "./screens/Checklist";
import { SharedSync } from "./components/SharedSync";

type Tab = "itinerary" | "tools" | "expenses" | "guide" | "checklist";

function Maps({ children }: { children: ReactNode }) {
  if (!MAPS_KEY) return <>{children}</>;
  return (
    <APIProvider apiKey={MAPS_KEY} language="ko" region="TH">
      {children}
    </APIProvider>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>("itinerary");
  const [infoOpen, setInfoOpen] = useState(false);

  return (
    <StoreProvider>
      <SnackbarProvider>
        <Maps>
          <SharedSync />
          <div className="app">
            <main className="screen">
              {/* 일정 화면은 지도 상태를 유지하도록 숨기기만 한다 */}
              <div className="screen" hidden={tab !== "itinerary"} style={{ display: tab === "itinerary" ? undefined : "none" }}>
                <Itinerary onOpenInfo={() => setInfoOpen(true)} />
              </div>
              {tab === "tools" && <Tools />}
              {tab === "expenses" && <Expenses />}
              {tab === "guide" && <Guide />}
              {tab === "checklist" && <Checklist />}
            </main>
            <SnackbarAvoidOverlap>
            <nav className="bottom-nav" aria-label="주요 메뉴">
              <NavBtn icon={<IconCalendarLine />} label="일정" active={tab === "itinerary"} onClick={() => setTab("itinerary")} />
              <NavBtn icon={<IconToolboxLine />} label="여행 도구" active={tab === "tools"} onClick={() => setTab("tools")} />
              <NavBtn icon={<IconWonLine />} label="경비" active={tab === "expenses"} onClick={() => setTab("expenses")} />
              <NavBtn icon={<IconBookOpenLine />} label="가이드" active={tab === "guide"} onClick={() => setTab("guide")} />
              <NavBtn icon={<IconCheckmarkClipboardLine />} label="체크리스트" active={tab === "checklist"} onClick={() => setTab("checklist")} />
            </nav>
            </SnackbarAvoidOverlap>
            {infoOpen && <Info onClose={() => setInfoOpen(false)} />}
          </div>
        </Maps>
      </SnackbarProvider>
    </StoreProvider>
  );
}

function NavBtn({ icon, label, active, onClick }: { icon: ReactNode; label: string; active: boolean; onClick: () => void }) {
  return (
    <button type="button" aria-current={active ? "page" : undefined} onClick={onClick}>
      {icon}
      {label}
    </button>
  );
}
