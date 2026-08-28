import { BarChart3, Copy, Crown, ShieldAlert, Sparkles, Trophy } from "lucide-react";

import { RankingCard } from "../components/features";
import { PageHeader } from "../components/layout";
import { Avatar, Badge, Button, Card, useToast } from "../components/ui";
import { useAppStore } from "../hooks/useAppStore";
import { copyToClipboard, formatRankingForClipboard } from "../utils";

export function RankingPage() {
  const { ranking, monthlyStats } = useAppStore();
  const toast = useToast();

  const copyRanking = async () => {
    const copied = await copyToClipboard(formatRankingForClipboard(ranking));
    if (copied) toast.success("Placar copiado", "Pronto para enviar no WhatsApp.");
    else toast.error("Não foi possível copiar o placar.");
  };

  return (
    <div className="space-y-7">
      <PageHeader
        title="Placar do grupo"
        description="Mais atualizações primeiro; menos advertências decide o empate."
        actions={<Button variant="secondary" leadingIcon={<Copy className="size-4" />} onClick={copyRanking}>Copiar placar</Button>}
      />

      {ranking[0] && ranking[0].totalAtualizacoes > 0 && (
        <section className="overflow-hidden rounded-lg border border-amber-200 bg-white shadow-soft">
          <div className="grid items-center gap-6 p-6 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:p-8">
            <span className="flex size-14 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
              <Trophy className="size-7" aria-hidden="true" />
            </span>
            <div className="flex min-w-0 items-center gap-4">
              <Avatar name={ranking[0].nome} src={ranking[0].foto} size="lg" className="ring-2 ring-amber-300" />
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-amber-700"><Crown className="size-3.5" />Líder do placar</p>
                <h2 className="mt-1 truncate text-xl font-bold text-gray-950 sm:text-2xl">{ranking[0].nome}</h2>
              </div>
            </div>
            <div className="flex gap-2 sm:justify-end">
              <Badge tone="accent" className="min-h-8 px-3"><Sparkles className="mr-1.5 size-4" />{ranking[0].totalAtualizacoes} ATT</Badge>
              <Badge tone={ranking[0].totalAdvertencias ? "warning" : "neutral"} className="min-h-8 px-3"><ShieldAlert className="mr-1.5 size-4" />{ranking[0].totalAdvertencias} ADV</Badge>
            </div>
          </div>
        </section>
      )}

      <section aria-labelledby="general-ranking-title">
        <div className="mb-4">
          <h2 id="general-ranking-title" className="text-lg font-bold text-gray-950">Classificação geral</h2>
          <p className="mt-0.5 text-sm text-gray-500">Pontuação acumulada desde o primeiro registro.</p>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {ranking.map((member) => <RankingCard key={member.id} member={member} />)}
        </div>
      </section>

      <Card>
        <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-4 sm:px-6">
          <BarChart3 className="size-5 text-emerald-600" aria-hidden="true" />
          <div>
            <h2 className="text-base font-bold text-gray-950">Desempenho do mês</h2>
            <p className="text-xs text-gray-500">{monthlyStats.label}</p>
          </div>
        </div>
        <div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead className="border-b border-gray-100 bg-gray-50 text-xs uppercase text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-semibold sm:px-6">Membro</th>
                  <th className="px-5 py-3 text-right font-semibold">ATT no mês</th>
                  <th className="px-5 py-3 text-right font-semibold sm:px-6">Advertências</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {monthlyStats.porMembro.map((item) => (
                  <tr key={item.member.id}>
                    <td className="px-5 py-4 sm:px-6">
                      <div className="flex items-center gap-3">
                        <Avatar name={item.member.nome} src={item.member.foto} size="sm" />
                        <span className="font-semibold text-gray-900">{item.member.nome}</span>
                      </div>
                    </td>
                    <td className="px-5 py-4 text-right font-bold text-emerald-700">{item.totalAtualizacoes}</td>
                    <td className="px-5 py-4 text-right font-semibold text-gray-700 sm:px-6">{item.totalAdvertencias}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </Card>
    </div>
  );
}
