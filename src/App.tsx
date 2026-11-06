import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";

import { ProtectedRoute } from "./auth";
import { AppShell } from "./components/layout";
import { AccountPage } from "./pages/AccountPage";
import { DashboardPage } from "./pages/DashboardPage";
import { FacialPage } from "./pages/FacialPage";
import { HistoryPage } from "./pages/HistoryPage";
import { MemberProfilePage } from "./pages/MemberProfilePage";
import { MembersPage } from "./pages/MembersPage";
import { LoginPage } from "./pages/LoginPage";
import { NewUpdatePage } from "./pages/NewUpdatePage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { RankingPage } from "./pages/RankingPage";
import { CocaPage } from "./pages/CocaPage";

function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "auto" });
    document.getElementById("app-scroll")?.scrollTo({ top: 0, behavior: "auto" });
  }, [pathname]);

  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route path="login" element={<LoginPage />} />
        <Route element={<ProtectedRoute />}>
          <Route element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="atualizar" element={<NewUpdatePage />} />
            <Route path="historico" element={<HistoryPage />} />
            <Route path="ranking" element={<RankingPage />} />
            <Route path="membros" element={<MembersPage />} />
            <Route path="membros/:memberId" element={<MemberProfilePage />} />
            <Route path="coca" element={<CocaPage />} />
            <Route path="minha-conta" element={<AccountPage />} />
            <Route path="minha-facial" element={<FacialPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
    </>
  );
}
