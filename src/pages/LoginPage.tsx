import {
  AlertTriangle,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  Mail,
  RadioTower,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../auth";
import { Button, Card, CardContent, FormField, Input } from "../components/ui";
import { CameraCapture, type FaceCapture } from "../components/facial";
import { faceLogin, FacialServiceError } from "../services/facialService";

interface LoginLocationState {
  from?: {
    pathname?: string;
    search?: string;
    hash?: string;
  };
}

export function LoginPage() {
  const {
    isAuthenticated,
    isLoading,
    signIn,
    resetPassword,
    authError,
    configurationError,
  } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recovering, setRecovering] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [facialMode, setFacialMode] = useState(false);
  const [facialSubmitting, setFacialSubmitting] = useState(false);
  useEffect(() => {
    const notice = sessionStorage.getItem("viu-atualizou:session-message");
    if (notice) { setMessage(notice); sessionStorage.removeItem("viu-atualizou:session-message"); }
  }, []);

  const state = location.state as LoginLocationState | null;
  const from = state?.from;
  const destination = from?.pathname
    ? `${from.pathname}${from.search ?? ""}${from.hash ?? ""}`
    : "/";

  if (!isLoading && isAuthenticated) {
    return <Navigate to={destination === "/login" ? "/" : destination} replace />;
  }

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitting(true);
    setError("");
    setMessage("");

    try {
      await signIn(email, password);
      navigate(destination === "/login" ? "/" : destination, { replace: true });
    } catch (signInError) {
      setError(
        signInError instanceof Error
          ? signInError.message
          : "Não foi possível entrar.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handlePasswordReset = async () => {
    setRecovering(true);
    setError("");
    setMessage("");

    try {
      await resetPassword(email);
      setMessage(
        "Se o email estiver habilitado, você receberá as instruções de recuperação.",
      );
    } catch (resetError) {
      setError(
        resetError instanceof Error
          ? resetError.message
          : "Não foi possível solicitar a recuperação.",
      );
    } finally {
      setRecovering(false);
    }
  };

  const handleFaceCapture = async (capture: FaceCapture) => {
    setFacialSubmitting(true); setError(""); setMessage("");
    try { await faceLogin(capture.descriptor); navigate(destination === "/login" ? "/" : destination, { replace: true }); }
    catch (faceError) {
      setError(faceError instanceof FacialServiceError && faceError.code === "FACE_NOT_RECOGNIZED" ? "Não foi possível reconhecer o usuário. Tente novamente." : faceError instanceof Error ? faceError.message : "Não foi possível reconhecer o usuário. Tente novamente.");
    } finally { setFacialSubmitting(false); }
  };

  return (
    <main className="min-h-dvh bg-gray-50 px-4 py-8 sm:flex sm:items-center sm:justify-center sm:px-6">
      <div className="mx-auto w-full max-w-md">
        <div className="mb-7 text-center">
          <span className="mx-auto flex size-14 items-center justify-center rounded-lg bg-emerald-600 text-white shadow-soft">
            <RadioTower className="size-7" aria-hidden="true" />
          </span>
          <h1 className="mt-4 text-3xl font-bold tracking-tight text-gray-950">
            Viu Atualizou
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            100% atualizado igual Bomba Patch.
          </p>
        </div>

        <Card className="shadow-soft">
          <CardContent className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-gray-950">Entre na sua conta</h2>
              <p className="mt-1 text-sm leading-6 text-gray-500">
                Use o acesso individual vinculado ao seu perfil do grupo.
              </p>
            </div>

            {configurationError && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
              >
                <AlertTriangle className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
                <div>
                  <p className="font-bold">Autenticação não configurada</p>
                  <p className="mt-1 leading-5">{configurationError}</p>
                </div>
              </div>
            )}

            {(error || (!configurationError && authError)) && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                {error || authError}
              </div>
            )}

            {message && (
              <div
                role="status"
                className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              >
                {message}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-5">
              <FormField label="Email" htmlFor="login-email" required>
                <div className="relative">
                  <Mail
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gray-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-email"
                    type="email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    autoComplete="email"
                    inputMode="email"
                    placeholder="nome@viuliberou.com.br"
                    className="pl-10"
                    disabled={submitting || Boolean(configurationError)}
                    required
                  />
                </div>
              </FormField>

              <FormField label="Senha" htmlFor="login-password" required>
                <div className="relative">
                  <KeyRound
                    className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-gray-400"
                    aria-hidden="true"
                  />
                  <Input
                    id="login-password"
                    type={showPassword ? "text" : "password"}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    autoComplete="current-password"
                    placeholder="Sua senha"
                    className="px-10"
                    disabled={submitting || Boolean(configurationError)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((current) => !current)}
                    aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"}
                    className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 hover:bg-gray-100 hover:text-gray-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                  >
                    {showPassword ? (
                      <EyeOff className="size-4" aria-hidden="true" />
                    ) : (
                      <Eye className="size-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </FormField>

              <Button
                type="submit"
                fullWidth
                size="lg"
                loading={submitting || isLoading}
                leadingIcon={<LogIn className="size-5" aria-hidden="true" />}
                disabled={Boolean(configurationError) || recovering}
              >
                Entrar
              </Button>
            </form>

            {facialMode ? (
              <div className="space-y-4 border-t border-gray-100 pt-5">
                <p className="text-center text-sm text-gray-600">Use a câmera frontal para entrar automaticamente.</p>
                <CameraCapture disabled={facialSubmitting} captureLabel="Entrar com reconhecimento facial" onCapture={handleFaceCapture} />
                <button type="button" className="mx-auto block text-sm font-semibold text-emerald-700" onClick={() => { setFacialMode(false); setError(""); }}>Voltar ao login tradicional</button>
              </div>
            ) : (
              <button type="button" disabled={Boolean(configurationError) || submitting} onClick={() => { setFacialMode(true); setError(""); }} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-lg border border-emerald-200 px-4 text-sm font-semibold text-emerald-700 hover:bg-emerald-50">
                <ShieldCheck className="size-4" /> Entrar com reconhecimento facial
              </button>
            )}

            <button
              type="button"
              onClick={() => void handlePasswordReset()}
              disabled={
                recovering || submitting || isLoading || Boolean(configurationError)
              }
              className="mx-auto block min-h-10 rounded-lg px-3 text-sm font-semibold text-emerald-700 hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {recovering ? "Enviando..." : "Esqueci minha senha"}
            </button>
          </CardContent>
        </Card>

        <p className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-gray-500">
          <ShieldCheck className="size-4 text-emerald-600" aria-hidden="true" />
          Ações importantes também exigem confirmação facial.
        </p>
      </div>
    </main>
  );
}
