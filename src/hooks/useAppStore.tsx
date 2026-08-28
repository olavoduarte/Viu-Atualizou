import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { createInitialState } from "../data/initialData";
import {
  getBrowserStorage,
  loadAppState,
  parseAppState,
  saveAppState,
  STORAGE_KEY,
  type StorageLike,
} from "../data/storage";
import type {
  AppState,
  CurrentSnapshot,
  Member,
  MemberStats,
  MonthlyStats,
  RankedMember,
  RoomHistoryEntry,
  Update,
  UpdateChanges,
  UpdateDraft,
  Warning,
  WarningChanges,
  WarningDraft,
} from "../types";
import { createId } from "../utils/id";
import { getMemberStats, selectDerivedState } from "../utils/selectors";

export interface AppStoreContextValue {
  state: AppState;
  members: Member[];
  updates: Update[];
  warnings: Warning[];
  currentUpdate: Update | null;
  currentSnapshot: CurrentSnapshot;
  currentRoom: string;
  roomHistory: RoomHistoryEntry[];
  ranking: RankedMember[];
  monthlyStats: MonthlyStats;
  addUpdate: (draft: UpdateDraft) => Update;
  updateUpdate: (id: string, changes: UpdateChanges) => void;
  editUpdate: (id: string, changes: UpdateChanges) => void;
  deleteUpdate: (id: string) => void;
  removeUpdate: (id: string) => void;
  addWarning: (draft: WarningDraft) => Warning;
  updateWarning: (id: string, changes: WarningChanges) => void;
  deleteWarning: (id: string) => void;
  removeWarning: (id: string) => void;
  updateMemberPhoto: (memberId: string, photo: string | null) => void;
  getMemberStats: (memberId: string) => MemberStats;
  clearRecords: () => void;
  resetData: () => void;
}

export interface AppStoreProviderProps {
  children: ReactNode;
  /** Injectable storage keeps the domain layer easy to test. */
  storage?: StorageLike;
}

const AppStoreContext = createContext<AppStoreContextValue | null>(null);

function normalizeDateTime(value?: string): string {
  const date = value ? new Date(value) : new Date();
  return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
}

function requireMember(members: Member[], memberId: string, fieldName: string): void {
  if (!members.some((member) => member.id === memberId)) {
    throw new Error(`${fieldName} não corresponde a um membro cadastrado.`);
  }
}

export function AppStoreProvider({
  children,
  storage,
}: AppStoreProviderProps) {
  const activeStorage = useMemo(
    () => storage ?? getBrowserStorage(),
    [storage],
  );
  const [state, setState] = useState<AppState>(() => loadAppState(activeStorage));

  useEffect(() => {
    saveAppState(state, activeStorage);
  }, [activeStorage, state]);

  useEffect(() => {
    if (typeof window === "undefined" || storage) {
      return undefined;
    }

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) {
        return;
      }

      try {
        setState(
          event.newValue ? parseAppState(event.newValue) : createInitialState(),
        );
      } catch {
        // Ignore malformed writes from another tab and retain the valid session.
      }
    };

    window.addEventListener("storage", handleStorage);
    return () => window.removeEventListener("storage", handleStorage);
  }, [storage]);

  const addUpdate = useCallback(
    (draft: UpdateDraft): Update => {
      requireMember(state.members, draft.membroId, "O responsável");
      const createdAt = new Date().toISOString();
      const update: Update = {
        id: createId("update"),
        membroId: draft.membroId,
        tipo: draft.tipo,
        aula: draft.aula?.trim() ?? "",
        sala: draft.sala?.trim() ?? "",
        local: draft.local?.trim() ?? "",
        descricao: draft.descricao?.trim() ?? "",
        dataHora: normalizeDateTime(draft.dataHora),
        createdAt,
      };
      setState((current) => ({
        ...current,
        updates: [...current.updates, update],
      }));
      return update;
    },
    [state.members],
  );

  const updateUpdate = useCallback(
    (id: string, changes: UpdateChanges) => {
      if (changes.membroId) {
        requireMember(state.members, changes.membroId, "O responsável");
      }

      setState((current) => ({
        ...current,
        updates: current.updates.map((update) => {
          if (update.id !== id) {
            return update;
          }
          return {
            ...update,
            ...changes,
            ...(changes.aula !== undefined ? { aula: changes.aula.trim() } : {}),
            ...(changes.sala !== undefined ? { sala: changes.sala.trim() } : {}),
            ...(changes.local !== undefined ? { local: changes.local.trim() } : {}),
            ...(changes.descricao !== undefined
              ? { descricao: changes.descricao.trim() }
              : {}),
            ...(changes.dataHora !== undefined
              ? { dataHora: normalizeDateTime(changes.dataHora) }
              : {}),
            updatedAt: new Date().toISOString(),
          };
        }),
      }));
    },
    [state.members],
  );

  const deleteUpdate = useCallback((id: string) => {
    setState((current) => ({
      ...current,
      updates: current.updates.filter((update) => update.id !== id),
    }));
  }, []);

  const addWarning = useCallback(
    (draft: WarningDraft): Warning => {
      requireMember(state.members, draft.membroId, "O membro advertido");
      requireMember(state.members, draft.aplicadoPor, "Quem aplicou a advertência");
      const motivo = draft.motivo.trim();
      if (!motivo) {
        throw new Error("Informe o motivo da advertência.");
      }

      const createdAt = new Date().toISOString();
      const warning: Warning = {
        id: createId("warning"),
        membroId: draft.membroId,
        aplicadoPor: draft.aplicadoPor,
        motivo,
        dataHora: normalizeDateTime(draft.dataHora),
        createdAt,
      };
      setState((current) => ({
        ...current,
        warnings: [...current.warnings, warning],
      }));
      return warning;
    },
    [state.members],
  );

  const updateWarning = useCallback(
    (id: string, changes: WarningChanges) => {
      if (changes.membroId) {
        requireMember(state.members, changes.membroId, "O membro advertido");
      }
      if (changes.aplicadoPor) {
        requireMember(
          state.members,
          changes.aplicadoPor,
          "Quem aplicou a advertência",
        );
      }
      if (changes.motivo !== undefined && !changes.motivo.trim()) {
        throw new Error("Informe o motivo da advertência.");
      }

      setState((current) => ({
        ...current,
        warnings: current.warnings.map((warning) =>
          warning.id === id
            ? {
                ...warning,
                ...changes,
                ...(changes.motivo !== undefined
                  ? { motivo: changes.motivo.trim() }
                  : {}),
                ...(changes.dataHora !== undefined
                  ? { dataHora: normalizeDateTime(changes.dataHora) }
                  : {}),
              }
            : warning,
        ),
      }));
    },
    [state.members],
  );

  const deleteWarning = useCallback((id: string) => {
    setState((current) => ({
      ...current,
      warnings: current.warnings.filter((warning) => warning.id !== id),
    }));
  }, []);

  const updateMemberPhoto = useCallback(
    (memberId: string, photo: string | null) => {
      requireMember(state.members, memberId, "O perfil");
      setState((current) => ({
        ...current,
        members: current.members.map((member) =>
          member.id === memberId
            ? { ...member, foto: photo?.trim() || null }
            : member,
        ),
      }));
    },
    [state.members],
  );

  const memberStats = useCallback(
    (memberId: string) => getMemberStats(memberId, state.updates, state.warnings),
    [state.updates, state.warnings],
  );

  const clearRecords = useCallback(() => {
    setState((current) => ({ ...current, updates: [], warnings: [] }));
  }, []);

  const resetData = useCallback(() => setState(createInitialState()), []);

  const derived = useMemo(() => selectDerivedState(state), [state]);

  const value = useMemo<AppStoreContextValue>(
    () => ({
      state,
      members: state.members,
      updates: state.updates,
      warnings: state.warnings,
      ...derived,
      currentRoom: derived.currentSnapshot.sala,
      addUpdate,
      updateUpdate,
      editUpdate: updateUpdate,
      deleteUpdate,
      removeUpdate: deleteUpdate,
      addWarning,
      updateWarning,
      deleteWarning,
      removeWarning: deleteWarning,
      updateMemberPhoto,
      getMemberStats: memberStats,
      clearRecords,
      resetData,
    }),
    [
      addUpdate,
      addWarning,
      clearRecords,
      deleteUpdate,
      deleteWarning,
      derived,
      memberStats,
      resetData,
      state,
      updateMemberPhoto,
      updateUpdate,
      updateWarning,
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
