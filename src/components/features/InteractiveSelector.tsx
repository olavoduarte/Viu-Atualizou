import { BookOpen, CircleX, Coffee, House, Image as ImageIcon, MapPinned, Radio, School, Store, Utensils, type LucideIcon } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import type { UpdateType } from "../../types";
import "./InteractiveSelector.css";

export interface SelectorOption {
  id: string;
  title: string;
  description?: string;
  meta: string;
  image: string;
  type: UpdateType;
}

interface Props {
  options: SelectorOption[];
  onOpen: (id: string) => void;
}

const TYPE_ICONS: Record<UpdateType, LucideIcon> = {
  Aula: BookOpen,
  Sala: School,
  Localização: Store,
  Lanchonete: Utensils,
  Intervalo: Coffee,
  "Aula cancelada": CircleX,
  "Indo embora": House,
  Aviso: Radio,
  Outro: MapPinned,
};

/** A faixa usa apenas fotos reais fornecidas pela página; a opção aberta pode ser ampliada. */
export function InteractiveSelector({ options, onOpen }: Props) {
  const [selectedId, setSelectedId] = useState(options[0]?.id);
  const [paused, setPaused] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [hidden, setHidden] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const touchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = Math.max(0, options.findIndex((option) => option.id === selectedId));

  useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!media) return;
    const update = () => setReducedMotion(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const update = () => setHidden(document.hidden);
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  useEffect(() => {
    if (paused || hidden || reducedMotion || options.length < 2) return;
    const timer = window.setInterval(() => setSelectedId((previous) => {
      const index = options.findIndex((option) => option.id === previous);
      return options[(index + 1) % options.length].id;
    }), 8_000);
    return () => window.clearInterval(timer);
  }, [hidden, options, paused, reducedMotion]);

  useEffect(() => () => { if (touchTimer.current) clearTimeout(touchTimer.current); }, []);

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (!options.length) return;
    let next = active;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (active + 1) % options.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (active - 1 + options.length) % options.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = options.length - 1;
    else return;
    event.preventDefault();
    setSelectedId(options[next].id);
    event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]')[next]?.focus();
  }

  if (!options.length) return null;

  return <div ref={root} className="isel-root"
    onPointerEnter={() => setPaused(true)} onPointerLeave={() => { if (!root.current?.contains(document.activeElement)) setPaused(false); }}
    onFocusCapture={() => setPaused(true)} onBlurCapture={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setPaused(false); }}
    onTouchStart={() => { setPaused(true); if (touchTimer.current) clearTimeout(touchTimer.current); touchTimer.current = setTimeout(() => setPaused(false), 15_000); }}>
    <div className="isel-list" role="radiogroup" aria-label="Momentos do grupo" onKeyDown={onKeyDown}>
      {options.map((option, index) => { const TypeIcon = TYPE_ICONS[option.type] ?? ImageIcon; return <button key={option.id} type="button" role="radio" aria-checked={index === active} tabIndex={index === active ? 0 : -1} className="isel-option" onClick={() => { if (index === active) onOpen(option.id); else setSelectedId(option.id); }} aria-label={`${option.title}. ${option.meta}. ${index === active ? "Abrir fotografia" : "Selecionar fotografia"}`}>
        <img className="isel-image" src={option.image} alt="" loading="lazy" decoding="async" draggable={false} />
        <span className="isel-shade" aria-hidden="true" />
        <span className="isel-label"><span className="isel-icon"><TypeIcon size={20} aria-hidden="true" /></span><span className="isel-info"><strong>{option.title}</strong>{option.description && <span>{option.description}</span>}<small>{option.meta}</small></span></span>
      </button>; })}
    </div>
    <button type="button" className="isel-open" onClick={() => onOpen(options[active].id)}>Ver foto ampliada</button>
  </div>;
}
