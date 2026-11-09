import {
  Eye,
  EyeOff,
  RadioTower,
  ShieldCheck,
} from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../auth";
import { TopografiaStage } from "../components/TopografiaStage";
import "./LoginPage.css";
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
    refreshUser,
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
    try { await faceLogin(capture.descriptor); await refreshUser(); navigate(destination === "/login" ? "/" : destination, { replace: true }); }
    catch (faceError) {
      setError(faceError instanceof FacialServiceError && faceError.code === "FACE_NOT_RECOGNIZED" ? "Não foi possível reconhecer o usuário. Tente novamente." : faceError instanceof Error ? faceError.message : "Não foi possível reconhecer o usuário. Tente novamente.");
    } finally { setFacialSubmitting(false); }
  };

  const blocked = submitting || isLoading || recovering || Boolean(configurationError);
  return <main className="viu-login"><div className="login-layout">
    <section className="login-form-column"><div className="login-form-wrap">
      <div className="login-brand"><RadioTower aria-hidden="true"/><div><strong>Viu Atualizou</strong><span>100% atualizado igual Bomba Patch</span></div></div>
      <h1>Boas-vindas</h1><p className="login-description">Entre na sua conta e continue de onde parou.</p>
      {configurationError && <div className="login-notice" role="alert"><strong>Autenticação não configurada</strong><p>{configurationError}</p></div>}
      {(error || (!configurationError && authError)) && <div className="login-notice login-error" role="alert">{error || authError}</div>}
      {message && <div className="login-notice" role="status">{message}</div>}
      <form onSubmit={handleSubmit}>
        <label htmlFor="login-email">Email</label><input id="login-email" name="email" type="email" autoComplete="email" inputMode="email" placeholder="Digite seu e-mail" value={email} onChange={event=>setEmail(event.target.value)} disabled={blocked} required/>
        <label htmlFor="login-password">Senha</label><div className="login-password"><input id="login-password" name="password" type={showPassword ? "text" : "password"} autoComplete="current-password" placeholder="Digite sua senha" value={password} onChange={event=>setPassword(event.target.value)} disabled={blocked} required/><button type="button" aria-label={showPassword ? "Ocultar senha" : "Mostrar senha"} aria-pressed={showPassword} onClick={()=>setShowPassword(value=>!value)}>{showPassword ? <EyeOff size={18}/> : <Eye size={18}/>}</button></div>
        <button type="button" className="login-reset" onClick={()=>void handlePasswordReset()} disabled={blocked}>{recovering ? "Enviando..." : "Esqueci minha senha"}</button>
        <button type="submit" className="login-submit" disabled={blocked}>{submitting || isLoading ? "Entrando..." : "Entrar"}</button>
      </form>
      {facialMode ? <div className="login-facial"><CameraCapture disabled={facialSubmitting} captureLabel="Entrar com reconhecimento facial" onCapture={handleFaceCapture}/><button type="button" className="login-secondary" onClick={()=>{setFacialMode(false);setError("");}}>Voltar ao login tradicional</button></div> : <button type="button" className="login-secondary" disabled={blocked} onClick={()=>{setFacialMode(true);setError("");}}><ShieldCheck size={18}/>Entrar com reconhecimento facial</button>}
      <p className="login-security">Ações importantes exigem confirmação facial. A sessão segue a política de expiração por inatividade.</p>
    </div></section><aside className="login-hero"><TopografiaStage/></aside>
  </div></main>;
}
