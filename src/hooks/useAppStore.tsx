import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

import { useAuth } from "../auth/AuthContext";
import { createInitialState } from "../data/initialData";
import { getBrowserStorage, loadAppState, type StorageLike } from "../data/storage";
import { getSupabaseClient } from "../lib/supabase";
import { executeVerifiedOperation } from "../services/operationService";
import { runUpdatePhotoCleanup } from "../services/updatePhotoCleanupService";
import { loadUpdatePhotos, type UpdatePhotoView } from "../services/updatePhotoReadService";
import type {
  AppState,
  CurrentSnapshot,
  FaceVerificationProof,
  FaceVerificationRequest,
  Member,
  MemberStats,
  MonthlyStats,
  RankedMember,
  RoomHistoryEntry,
  Update,
  Warning,
} from "../types";
import { getMemberStats, selectDerivedState } from "../utils/selectors";

interface MemberRow {
  id: string;
  auth_user_id: string | null;
  nome: string;
  email: string;
  foto: string | null;
  role: "admin" | "member";
  facial_registered_at: string | null;
  created_at: string;
  updated_at: string | null;
  theme_preference?: "light" | "dark";
}

interface UpdateRow {
  id: string;
  member_id: string;
  tipo: Update["tipo"];
  aula: string | null;
  sala: string | null;
  local: string | null;
  descricao: string | null;
  data_hora: string;
  created_at: string;
  updated_at: string | null;
}

interface WarningRow {
  id: string;
  member_id: string;
  applied_by: string;
  motivo: string;
  data_hora: string;
  created_at: string;
}

export interface AppStoreContextValue {
  state: AppState;
  members: Member[];
  updates: Update[];
  photosByUpdate: Record<string, UpdatePhotoView>;
  photoError: string | null;
  warnings: Warning[];
  currentUpdate: Update | null;
  currentSnapshot: CurrentSnapshot;
  currentRoom: string;
  roomHistory: RoomHistoryEntry[];
  ranking: RankedMember[];
  monthlyStats: MonthlyStats;
  isLoading: boolean;
  error: string | null;
  legacyState: AppState;
  hasLegacyData: boolean;
  refresh: () => Promise<void>;
  performVerifiedOperation: (
    request: FaceVerificationRequest,
    proof: FaceVerificationProof,
  ) => Promise<void>;
  getMemberStats: (memberId: string) => MemberStats;
}

export interface AppStoreProviderProps {
  children: ReactNode;
  /** Kept injectable so legacy-import and domain tests can use an isolated store. */
  storage?: StorageLike;
}

const AppStoreContext = createContext<AppStoreContextValue | null>(null);

function mapMember(row: MemberRow): Member {
  return {
    id: row.id,
    authUserId: row.auth_user_id,
    nome: row.nome,
    email: row.email,
    foto: row.foto,
    role: row.role,
    facialRegistered: Boolean(row.facial_registered_at),
    facialRegisteredAt: row.facial_registered_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? undefined,
  };
}

function mapUpdate(row: UpdateRow): Update {
  return {
    id: row.id,
    membroId: row.member_id,
    tipo: row.tipo,
    aula: row.aula ?? "",
    sala: row.sala ?? "",
    local: row.local ?? "",
    descricao: row.descricao ?? "",
    dataHora: row.data_hora,
    createdAt: row.created_at,
    updatedAt: row.updated_at ?? undefined,
  };
}

function mapWarning(row: WarningRow): Warning {
  return {
    id: row.id,
    membroId: row.member_id,
    aplicadoPor: row.applied_by,
    motivo: row.motivo,
    dataHora: row.data_hora,
    createdAt: row.created_at,
  };
}

function loadErrorMessage(message: string): string {
  if (message.toLocaleLowerCase("pt-BR").includes("jwt")) {
    return "Sua sessão expirou. Entre novamente para atualizar os dados.";
  }
  return "Não foi possível carregar os dados compartilhados. Tente novamente.";
}

export function AppStoreProvider({ children, storage }: AppStoreProviderProps) {
  const { isAuthenticated, isLoading: authLoading } = useAuth();
  const activeStorage = useMemo(() => storage ?? getBrowserStorage(), [storage]);
  const legacyStateRef = useRef<AppState | null>(null);
  if (!legacyStateRef.current) {
    legacyStateRef.current = loadAppState(activeStorage);
  }

  const legacyState = legacyStateRef.current;
  const [state, setState] = useState<AppState>(() => createInitialState());
  const [photosByUpdate, setPhotosByUpdate] = useState<Record<string, UpdatePhotoView>>({});
  const [photoError, setPhotoError] = useState<string | null>(null);
  const refreshSequence = useRef(0);
  const photosSignedAt = useRef(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const sequence = ++refreshSequence.current;
    if (!isAuthenticated) {
      setState(createInitialState());
      setPhotosByUpdate({});
      setPhotoError(null);
      photosSignedAt.current = 0;
      setIsLoading(false);
      setError(null);
      return;
    }

    const supabase = getSupabaseClient();
    if (!supabase) {
      setIsLoading(false);
      setError("O Supabase ainda não foi configurado.");
      return;
    }

    setIsLoading(true);
    const [membersResult, updatesResult, warningsResult] = await Promise.all([
      supabase
        .from("members")
        .select(
          "id,auth_user_id,nome,email,foto,role,facial_registered_at,theme_preference,created_at,updated_at",
        )
        .order("created_at", { ascending: true }),
      supabase
        .from("updates")
        .select(
          "id,member_id,tipo,aula,sala,local,descricao,data_hora,created_at,updated_at",
        )
        .order("data_hora", { ascending: true }),
      supabase
        .from("warnings")
        .select("id,member_id,applied_by,motivo,data_hora,created_at")
        .order("data_hora", { ascending: true }),
    ]);

    const firstError =
      membersResult.error ?? updatesResult.error ?? warningsResult.error;
    if (firstError) {
      setError(loadErrorMessage(firstError.message));
      setIsLoading(false);
      throw new Error(firstError.message);
    }

    const nextState = {
      members: ((membersResult.data ?? []) as MemberRow[]).map(mapMember),
      updates: ((updatesResult.data ?? []) as UpdateRow[]).map(mapUpdate),
      warnings: ((warningsResult.data ?? []) as WarningRow[]).map(mapWarning),
    };
    if (sequence !== refreshSequence.current) return;
    setState(nextState);
    try {
      const photos = await loadUpdatePhotos(nextState.updates);
      if (sequence === refreshSequence.current) {
        setPhotosByUpdate(photos);
        setPhotoError(null);
        photosSignedAt.current = Date.now();
      }
    } catch {
      if (sequence === refreshSequence.current) {
        setPhotosByUpdate({});
        setPhotoError("As fotografias não puderam ser carregadas. Atualize a página para tentar novamente.");
      }
    }
    setError(null);
    setIsLoading(false);
  }, [isAuthenticated]);

  useEffect(() => {
    if (authLoading) return;
    void refresh().catch(() => undefined);
  }, [authLoading, refresh]);

  useEffect(() => {
    if (!isAuthenticated || storage) return;
    // Retry inactivated files after connectivity returns; cron provides an offline backup.
    const retry = () => void runUpdatePhotoCleanup().catch(() => undefined);
    retry();
    const timer = window.setInterval(retry, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, [isAuthenticated, storage]);

  useEffect(() => {
    if (!isAuthenticated || state.updates.length === 0) return;
    // Signed URLs expire after an hour; refresh them before they become stale.
    let active = true;
    const renew = () => {
      void loadUpdatePhotos(state.updates).then((photos) => {
        if (active) { setPhotosByUpdate(photos); setPhotoError(null); photosSignedAt.current = Date.now(); }
      }).catch(() => {
        if (active) setPhotoError("As fotografias não puderam ser atualizadas. Atualize a página para tentar novamente.");
      });
    };
    const timer = window.setInterval(renew, 45 * 60 * 1000);
    const onVisible = () => {
      if (document.visibilityState === "visible" && Date.now() - photosSignedAt.current >= 45 * 60 * 1000) renew();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => { active = false; window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisible); };
  }, [isAuthenticated, state.updates]);

  useEffect(() => {
    if (!isAuthenticated || storage) return undefined;
    const supabase = getSupabaseClient();
    if (!supabase) return undefined;

    const channel = supabase
      .channel("viu-atualizou-domain")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "updates" },
        () => void refresh().catch(() => undefined),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "warnings" },
        () => void refresh().catch(() => undefined),
      )
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "members" },
        () => void refresh().catch(() => undefined),
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, refresh, storage]);

  const performVerifiedOperation = useCallback(
    async (
      request: FaceVerificationRequest,
      proof: FaceVerificationProof,
    ) => {
      await executeVerifiedOperation(request, proof);
      // A successful RPC is authoritative. A temporary refresh failure must not
      // suggest that the mutation was rolled back when it was already committed.
      await refresh().catch(() => undefined);
    },
    [refresh],
  );

  const memberStats = useCallback(
    (memberId: string) => {
      const member = state.members.find((candidate) => candidate.id === memberId);
      return getMemberStats(memberId, state.updates, state.warnings, member?.nome);
    },
    [state.members, state.updates, state.warnings],
  );

  const derived = useMemo(() => selectDerivedState(state), [state]);
  const hasLegacyData =
    legacyState.updates.length > 0 ||
    legacyState.warnings.length > 0 ||
    legacyState.members.some((member) => Boolean(member.foto));

  const value = useMemo<AppStoreContextValue>(
    () => ({
      state,
      members: state.members,
      updates: state.updates,
      photosByUpdate,
      photoError,
      warnings: state.warnings,
      ...derived,
      currentRoom: derived.currentSnapshot.sala,
      isLoading,
      error,
      legacyState,
      hasLegacyData,
      refresh,
      performVerifiedOperation,
      getMemberStats: memberStats,
    }),
    [
      derived,
      error,
      hasLegacyData,
      isLoading,
      legacyState,
      memberStats,
      photosByUpdate,
      photoError,
      performVerifiedOperation,
      refresh,
      state,
    ],
  );

  return (
    <AppStoreContext.Provider value={value}>
      {children}
    </AppStoreContext.Provider>
  );
}

export function useAppStore(): AppStoreContextValue {
  const store = useContext(AppStoreContext);
  if (!store) {
    throw new Error("useAppStore deve ser usado dentro de AppStoreProvider.");
  }
  return store;
}
