import { LoaderCircle, RadioTower } from "lucide-react";
import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "./AuthProvider";

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-dvh items-center justify-center bg-gray-50 px-5">
        <div className="text-center" role="status" aria-live="polite">
          <span className="mx-auto flex size-12 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-sm">
            <RadioTower className="size-6" aria-hidden="true" />
          </span>
          <LoaderCircle className="mx-auto mt-5 size-5 animate-spin text-emerald-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-medium text-gray-600">Carregando sua conta...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
