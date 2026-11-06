import { useEffect, useRef } from "react";
import { mountTopografia } from "../lib/topografia-shader";

export function TopografiaStage() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => { if (ref.current) return mountTopografia(ref.current); }, []);
  return <div ref={ref} className="login-topografia" aria-label="Topografia luminosa animada">
    <div className="login-testimonials">
      {[{name:"Marina Costa",text:"Tudo organizado em um só lugar. Ficou muito mais fácil acompanhar o grupo."},{name:"Rafael Lima",text:"Uma experiência simples e fluida para manter a rotina em dia."}].map((item)=><figure key={item.name}><span aria-hidden="true" className="login-avatar">{item.name.split(" ").map(n=>n[0]).join("")}</span><figcaption><strong>{item.name}</strong><small>Depoimento demonstrativo</small><blockquote>{item.text}</blockquote></figcaption></figure>)}
    </div>
  </div>;
}
