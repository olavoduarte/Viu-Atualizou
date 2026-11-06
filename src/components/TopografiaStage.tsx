import { useEffect, useRef } from "react";
import { mountTopografia } from "../lib/topografia-shader";

export function TopografiaStage() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) return mountTopografia(ref.current); }, []);
  return <div ref={ref} className="login-topografia" aria-label="Topografia luminosa animada">
    <div className="login-testimonials">
      {[{name:"Vandrei Ribeiro",text:"Ficou muito mais fácil acompanhar as atualizações e saber tudo o que acontece no grupo."},{name:"Kim Jam Young",text:"Interface bonita, rápida e organizada. Agora todas as informações estão em um só lugar."}].map((item)=><figure key={item.name}><span aria-hidden="true" className="login-avatar">{item.name.split(" ").map(n=>n[0]).join("")}</span><figcaption><strong>{item.name}</strong><small>Depoimento demonstrativo</small><blockquote>{item.text}</blockquote></figcaption></figure>)}
    </div>
  </div>;
}
