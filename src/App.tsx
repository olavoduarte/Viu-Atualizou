import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";

import { AppShell } from "./components/layout";
import { DashboardPage } from "./pages/DashboardPage";
import { HistoryPage } from "./pages/HistoryPage";
import { MemberProfilePage } from "./pages/MemberProfilePage";
import { MembersPage } from "./pages/MembersPage";
import { NewUpdatePage } from "./pages/NewUpdatePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RankingPage } from "./pages/RankingPage";

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<AppShell />}>
          <Route index element={<DashboardPage />} />
          <Route path="atualizar" element={<NewUpdatePage />} />
          <Route path="historico" element={<HistoryPage />} />
          <Route path="ranking" element={<RankingPage />} />
          <Route path="membros" element={<MembersPage />} />
          <Route path="membros/:memberId" element={<MemberProfilePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </>
  );
}
