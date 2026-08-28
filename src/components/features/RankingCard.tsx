import { Medal, ShieldAlert, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";

import type { RankedMember } from "../../types";
import { Avatar, Badge, Card, CardContent, cn } from "../ui";

const positionStyles: Record<number, { ring: string; medal: string; label: string }> = {
  1: { ring: "ring-amber-300", medal: "text-amber-500", label: "1º lugar" },
  2: { ring: "ring-gray-300", medal: "text-gray-500", label: "2º lugar" },
  3: { ring: "ring-orange-300", medal: "text-orange-600", label: "3º lugar" },
};

interface RankingCardProps {
  member: RankedMember;
  compact?: boolean;
}

export function RankingCard({ member, compact = false }: RankingCardProps) {
  const position = positionStyles[member.posicao];

  return (
    <Link
      to={`/membros/${member.id}`}
      className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:ring-offset-2"
    >
      <Card className="h-full transition hover:border-emerald-200 hover:shadow-soft">
        <CardContent className={cn("relative", compact ? "p-4 sm:p-5" : "p-5 sm:p-6")}>
          <div className="flex items-start gap-3">
            <div className="relative">
              <Avatar
                name={member.nome}
                src={member.foto}
                size={compact ? "md" : "lg"}
                className={cn(position && "ring-2", position?.ring)}
              />
              {position && (
                <span className="absolute -bottom-1 -right-1 flex size-5 items-center justify-center rounded-full border-2 border-white bg-white" title={position.label}>
                  <Medal className={cn("size-4", position.medal)} aria-hidden="true" />
                </span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p className="line-clamp-2 text-sm font-bold leading-5 text-gray-950">{member.nome}</p>
                <span className="shrink-0 text-xs font-bold text-gray-400">#{member.posicao}</span>
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Badge tone="accent"><Sparkles className="mr-1 size-3" />{member.totalAtualizacoes} ATT</Badge>
                <Badge tone={member.totalAdvertencias > 0 ? "warning" : "neutral"}>
                  <ShieldAlert className="mr-1 size-3" />{member.totalAdvertencias} ADV
                </Badge>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}
