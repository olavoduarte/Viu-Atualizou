import { DatabaseBackup, UploadCloud } from "lucide-react";
import { useEffect, useState } from "react";

import { useAuth } from "../../auth/AuthContext";
import { useAppStore } from "../../hooks/useAppStore";
import {
  importLegacyState,
  wasLegacyStateImported,
} from "../../services/legacyMigrationService";
import { Button, Card, CardContent, useToast } from "../ui";

export function LegacyMigrationCard() {
  const { member } = useAuth();
  const { hasLegacyData, legacyState, refresh } = useAppStore();
  const toast = useToast();
  const [checking, setChecking] = useState(true);
  const [imported, setImported] = useState(false);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    let active = true;
    void wasLegacyStateImported(legacyState)
      .then((value) => active && setImported(value))
      .finally(() => active && setChecking(false));
    return () => {
      active = false;
    };
  }, [legacyState]);

  if (
    checking ||
    imported ||
    !hasLegacyData ||
    member?.role !== "admin"
  ) {
    return null;
  }

  const migrate = async () => {
    setImporting(true);
    try {
      await importLegacyState(legacyState);
      setImported(true);
      await refresh().catch(() => undefined);
      toast.success(
        "Dados anteriores importados.",
        "O conteúdo original e um backup continuam guardados neste navegador.",
      );
    } catch (error) {
      toast.error(
        "Importação não concluída",
        error instanceof Error ? error.message : undefined,
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <Card className="border-sky-200 bg-sky-50/60">
      <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-700">
          <DatabaseBackup className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-bold text-gray-950">Dados deste navegador encontrados</h2>
          <p className="mt-1 text-sm leading-6 text-gray-600">
            Importe o histórico local para o banco compartilhado. O original não será apagado.
          </p>
        </div>
        <Button
          variant="secondary"
          loading={importing}
          leadingIcon={<UploadCloud className="size-4" />}
          onClick={() => void migrate()}
        >
          Importar dados
        </Button>
      </CardContent>
    </Card>
  );
}

