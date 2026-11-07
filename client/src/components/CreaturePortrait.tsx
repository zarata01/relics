import { memo } from "react";
/** Portrait identity comes from a template id/picture, never from creature kind
 * (many different monster species share the same kind). Purely visual. */
export const CreaturePortrait = memo(function CreaturePortrait({creatureId,picture,name,className=""}:{creatureId?:string;picture?:string;name:string;className?:string}){
 const src=picture ?? `/creatures/${creatureId ?? "training-dummy"}.svg`;
 return <img key={src} className={`creature-svg-portrait ${className}`} src={src} alt={name} draggable={false}
   onError={event=>{const img=event.currentTarget;if(img.dataset.usedFallback!=="true"){img.dataset.usedFallback="true";img.src="/creatures/training-dummy.svg";}}}/>;
});
