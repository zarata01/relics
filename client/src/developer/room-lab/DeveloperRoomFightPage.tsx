import uniqueRooms from "@/config/uniqueRooms.json";
import { selectedRoomLabEncounter } from "./roomLabSelection";
import TestArea from "@/developer/test-area/TestArea";
import { ArrowLeft } from "lucide-react";
import { useLocation } from "wouter";

/** Developer combat entry point. The selected JSON id is deliberately kept in
 * session storage so it never enters normal run persistence. */
export default function DeveloperRoomFightPage(){
 const [,navigate]=useLocation(); const id=selectedRoomLabEncounter(); const room=uniqueRooms.rooms.find(item=>item.id===id);
 if(!room)return <main className="game-shell"><button onClick={()=>navigate("/developer/room-lab")}><ArrowLeft/> Back to Room Lab</button><p>No Room Lab encounter is selected.</p></main>;
 return <TestArea multiTarget roomLabEncounter={room as any}/>;
}
