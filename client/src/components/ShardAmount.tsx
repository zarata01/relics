export type ShardKind="soul"|"blood";
export function ShardIcon({kind,className=""}:{kind:ShardKind;className?:string}){
 return <img className={`shard-icon ${className}`} src={`/currency/${kind}-shard.svg`} alt={`${kind==="soul"?"Soul":"Blood"} Shards`} draggable={false}/>;
}
/** Currency identity is accessible without repeated labels crowding the HUD. */
export function ShardAmount({kind,amount}:{kind:ShardKind;amount:number}){
 const text=Number.isFinite(amount)?amount.toLocaleString(undefined,{maximumFractionDigits:2}):"0";
 return <span className={`shard-amount shard-${kind}`} title={`${text} ${kind==="soul"?"Soul":"Blood"} Shards`} aria-label={`${text} ${kind==="soul"?"Soul":"Blood"} Shards`}><img className="shard-icon" src={`/currency/${kind}-shard.svg`} alt="" draggable={false}/><b>{text}</b></span>;
}
