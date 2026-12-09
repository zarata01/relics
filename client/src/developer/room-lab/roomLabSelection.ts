const KEY="relics.room-lab-selection.v1";
export function selectRoomLabEncounter(id:string){if(typeof window!=="undefined")window.sessionStorage.setItem(KEY,id);}
export function selectedRoomLabEncounter(){return typeof window==="undefined"?null:window.sessionStorage.getItem(KEY);}
