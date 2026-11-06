import { Avatar } from "../ui";
import type { CocaRotationMember, CocaScheduleItem } from "../../services/cocaService";

/** Only saved visits display a participant. Current profile data takes precedence. */
export function CocaCalendarAvatar({item,forecast,photo}: {item:CocaScheduleItem|undefined;forecast:CocaRotationMember|null;photo:string|null|undefined}) {
  if (!item || !forecast) return null;
  return <Avatar name={forecast.name} src={photo === undefined ? forecast.photo : photo} size="xs" className="ring-2 ring-emerald-500"/>;
}
