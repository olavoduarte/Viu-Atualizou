import {
  Fingerprint,
  KeyRound,
  LogOut,
  Mail,
  Save,
  UserRound,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";

import { useAuth } from "../auth";
import { FacialStatus } from "../components/auth";
import { PageHeader } from "../components/layout";
import {
  Avatar,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  useToast,
} from "../components/ui";
import { formatDateTime } from "../utils";
import { useTheme, type ThemePreference } from "../theme/ThemeProvider";
import { useAppStore } from "../hooks/useAppStore";

export function AccountPage() {
  const { members } = useAppStore();
  const {
    member,
    user,
    updateMemberName,
    updateEmail,
    updatePassword,
    revalidatePassword,
    signOut,
  } = useAuth();
  const toast = useToast();
  const { theme, setTheme } = useTheme();
  const navigate = useNavigate();
  const [name, setName] = useState(member?.nome ?? "");
  const [email, setEmail] = useState(user?.email ?? member?.email ?? "");
  const [emailPassword, setEmailPassword] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingName, setSavingName] = useState(false);
  const [savingEmail, setSavingEmail] = useState(false);
  const emailInFlight = useRef(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [savingTheme, setSavingTheme] = useState(false);

  useEffect(() => setName(member?.nome ?? ""), [member?.nome]);
  useEffect(
    () => setEmail(user?.email ?? member?.email ?? ""),
    [member?.email, user?.email],
  );

  if (!member || !user) return null;

  const saveName = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSavingName(true);
    try {
      await updateMemberName(name);
      toast.success("Nome atualizado com sucesso.");
    } catch (error) {
      toast.error(
        "Não foi possível atualizar o nome.",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setSavingName(false);
    }
  };

  const saveEmail = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (emailInFlight.current) return;
    emailInFlight.current = true;
    setSavingEmail(true);
    try {
      await revalidatePassword(emailPassword);
      const result = await updateEmail(email);
      setEmailPassword("");
      toast.success(
        result.pending ? "Confirmação de email pendente." : "Email atualizado.",
        result.pending ? "Verifique o endereço atual e o novo. Confirme os links enviados pelo Supabase; seu email permanece o atual até a confirmação." : "Seu endereço de acesso foi atualizado.",
      );
      if (result.profileRefreshFailed) toast.warning("Email aceito; perfil aguardando atualização.", "O endereço foi atualizado no serviço de autenticação. Recarregue a página para atualizar os dados do perfil.");
    } catch (error) {
      toast.error(
        "Não foi possível atualizar o email.",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      emailInFlight.current = false;
      setSavingEmail(false);
    }
  };

  const savePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("As novas senhas não coincidem.");
      return;
    }

    setSavingPassword(true);
    try {
      await revalidatePassword(currentPassword);
      await updatePassword(newPassword);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Senha atualizada com sucesso.");
    } catch (error) {
      toast.error(
        "Não foi possível atualizar a senha.",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSignOut = async () => {
    setLeaving(true);
    try {
      await signOut();
      navigate("/login", { replace: true });
    } catch (error) {
      toast.error(
        "Não foi possível sair.",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setLeaving(false);
    }
  };

  const saveTheme = async (nextTheme: ThemePreference) => {
    setSavingTheme(true);
    try { await setTheme(nextTheme); toast.success("Tema atualizado."); }
    catch (error) { toast.error("Não foi possível salvar o tema.", error instanceof Error ? error.message : undefined); }
    finally { setSavingTheme(false); }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Minha conta"
        description="Gerencie seus dados de acesso e sua identidade no sistema."
      />

      <Card className="overflow-hidden shadow-soft">
        <CardContent>
          <div className="flex flex-col items-center gap-4 text-center sm:flex-row sm:text-left">
            <Avatar
              name={member.nome}
              src={members.find((item) => item.id === member.id) ? members.find((item) => item.id === member.id)!.foto : member.foto}
              size="xl"
              className="ring-4 ring-white shadow-md"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold uppercase text-emerald-700">Sua conta</p>
              <h2 className="mt-1 break-words text-2xl font-bold text-gray-950">
                {member.nome}
              </h2>
              <p className="mt-1 break-all text-sm text-gray-500">
                {user.email ?? member.email}
              </p>
              <FacialStatus
                registered={member.facialRegistered}
                className="mt-3"
              />
              {member.facialRegisteredAt && (
                <p className="mt-2 text-xs text-gray-500">
                  Cadastrada em {formatDateTime(member.facialRegisteredAt)}
                </p>
              )}
            </div>
            <Link
              to="/minha-facial"
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg border border-gray-200 bg-white px-4 text-sm font-semibold text-gray-800 shadow-sm hover:bg-gray-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
            >
              <Fingerprint className="size-4 text-emerald-600" aria-hidden="true" />
              {member.facialRegistered ? "Gerenciar facial" : "Cadastrar facial"}
            </Link>
          </div>
        </CardContent>
      </Card>

      <div className="grid items-start gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Tema da interface</CardTitle></CardHeader>
          <CardContent>
            <p className="mb-4 text-sm leading-6 text-gray-500">Escolha a aparência usada neste sistema.</p>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tema">
              {(["light", "dark"] as ThemePreference[]).map((option) => (
                <button key={option} type="button" role="radio" aria-checked={theme === option}
                  disabled={savingTheme} onClick={() => void saveTheme(option)}
                  className={`rounded-lg border px-4 py-3 text-sm font-semibold transition ${theme === option ? "border-emerald-500 bg-emerald-50 text-emerald-700" : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"}`}>
                  {option === "light" ? "Claro" : "Escuro"}
                </button>
              ))}
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserRound className="size-5 text-emerald-600" aria-hidden="true" />
              Nome
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveName} className="space-y-5">
              <FormField label="Nome exibido" htmlFor="account-name" required>
                <Input
                  id="account-name"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  maxLength={100}
                  required
                />
              </FormField>
              <Button
                type="submit"
                loading={savingName}
                leadingIcon={<Save className="size-4" aria-hidden="true" />}
                disabled={name.trim() === member.nome}
              >
                Salvar nome
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="size-5 text-emerald-600" aria-hidden="true" />
              Email
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={saveEmail} className="space-y-5">
              {user.new_email && user.new_email !== user.email && <p role="status" className="text-sm text-gray-500">Alteração para {user.new_email} aguardando confirmação. Verifique as caixas de entrada do endereço atual e do novo.</p>}
              <FormField label="Novo email" htmlFor="account-email" required>
                <Input
                  id="account-email"
                  type="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  autoComplete="email"
                  required
                />
              </FormField>
              <FormField
                label="Senha atual"
                htmlFor="account-email-password"
                hint="Confirme sua senha antes de trocar o email."
                required
              >
                <Input
                  id="account-email-password"
                  type="password"
                  value={emailPassword}
                  onChange={(event) => setEmailPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
              </FormField>
              <Button
                type="submit"
                loading={savingEmail}
                leadingIcon={<Save className="size-4" aria-hidden="true" />}
                disabled={
                  !emailPassword ||
                  email.trim().toLocaleLowerCase("en-US") ===
                    (user.email ?? "").toLocaleLowerCase("en-US")
                }
              >
                Atualizar email
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <KeyRound className="size-5 text-emerald-600" aria-hidden="true" />
              Senha
            </CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={savePassword} className="space-y-5">
              <FormField label="Senha atual" htmlFor="account-current-password" required>
                <Input
                  id="account-current-password"
                  type="password"
                  value={currentPassword}
                  onChange={(event) => setCurrentPassword(event.target.value)}
                  autoComplete="current-password"
                  required
                />
              </FormField>
              <FormField
                label="Nova senha"
                htmlFor="account-new-password"
                hint="Use pelo menos 8 caracteres."
                required
              >
                <Input
                  id="account-new-password"
                  type="password"
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </FormField>
              <FormField label="Confirmar nova senha" htmlFor="account-confirm-password" required>
                <Input
                  id="account-confirm-password"
                  type="password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  required
                />
              </FormField>
              <Button
                type="submit"
                loading={savingPassword}
                leadingIcon={<Save className="size-4" aria-hidden="true" />}
              >
                Atualizar senha
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sessão</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm leading-6 text-gray-500">
              Ao sair, os tokens desta sessão serão removidos deste navegador.
            </p>
            <Button
              variant="danger"
              className="mt-5"
              loading={leaving}
              leadingIcon={<LogOut className="size-4" aria-hidden="true" />}
              onClick={() => void handleSignOut()}
            >
              Sair da conta
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
