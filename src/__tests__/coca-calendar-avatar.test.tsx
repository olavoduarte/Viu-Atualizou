import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { CocaCalendarAvatar } from "../components/features/CocaCalendarAvatar";
import { forecastCocaMember } from "../utils/cocaCalendar";
import type { CocaRotationMember, CocaScheduleItem } from "../services/cocaService";
const order:CocaRotationMember[]=["Ana","Bia"].map((name,position)=>({memberId:name,name,position,photo:"https://example.test/old.jpg",isCurrent:position===0}));
const item:CocaScheduleItem={id:"visit",scheduledFor:"2026-12-01",note:"",memberId:null,memberName:null,memberPhoto:null,past:false};
const view=(visit:CocaScheduleItem|undefined,forecast:CocaRotationMember|null,photo?:string|null)=>renderToStaticMarkup(<CocaCalendarAvatar item={visit} forecast={forecast} photo={photo}/>);
describe("avatares da agenda",()=>{
 it("mostra responsável em data salva",()=>expect(view(item,order[0])).toContain("old.jpg"));
 it("oculta a previsão nos dias sem marcação",()=>expect(view(undefined,order[0])).toBe(""));
 it("oculta após remover a marcação",()=>expect(view(undefined,forecastCocaMember(item.scheduledFor,"2026-11-01",order,0,[]))).toBe(""));
 it("acompanha nova ordem",()=>expect(view(item,forecastCocaMember(item.scheduledFor,"2026-11-01",order,1,[item]))).toContain("Bia"));
 it("prefere foto editada e respeita remoção da foto",()=>{expect(view(item,order[0],"https://example.test/new.jpg")).toContain("new.jpg");expect(view(item,order[0],null)).not.toContain("old.jpg");});
 it("não inventa responsável histórico",()=>expect(view(item,forecastCocaMember(item.scheduledFor,"2026-12-02",order,0,[item]))).toBe(""));
 it("preserva sequência ao navegar para outro mês",()=>expect(forecastCocaMember("2027-01-01","2026-11-01",order,0,[item])?.name).toBe("Bia"));
});
