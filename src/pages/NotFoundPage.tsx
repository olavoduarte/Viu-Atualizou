import { ArrowLeft, SearchX } from "lucide-react";
import { Link } from "react-router-dom";

import { Card, CardContent, EmptyState } from "../components/ui";

export function NotFoundPage() {
  return (
    <Card>
      <CardContent>
        <EmptyState
          icon={SearchX}
          title="Página não encontrada"
          description="O endereço informado não existe neste painel."
          action={
            <Link to="/" className="inline-flex min-h-11 items-center gap-2 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700">
              <ArrowLeft className="size-4" aria-hidden="true" />
              Voltar ao início
            </Link>
          }
        />
      </CardContent>
    </Card>
  );
}
