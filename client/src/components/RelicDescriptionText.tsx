import { Fragment, type ReactNode } from "react";
import type { RankValueToken } from "@/lib/descriptions/formatters";
import { MECHANIC_GLOSSARY, MECHANIC_TERM_PATTERN } from "@/lib/descriptions/mechanics";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

function MechanicText({ text }: { text: string }) {
  const nodes: ReactNode[]=[]; let offset=0; const pattern=new RegExp(MECHANIC_TERM_PATTERN.source, MECHANIC_TERM_PATTERN.flags);
  for(const match of text.matchAll(pattern)) {
    const index=match.index ?? 0, label=match[0], definition=MECHANIC_GLOSSARY[label.toLowerCase()];
    if(index>offset)nodes.push(text.slice(offset,index));
    nodes.push(definition ? <Tooltip key={`mechanic-${index}`}><TooltipTrigger asChild><button type="button" className="relic-mechanic-term">{label}</button></TooltipTrigger><TooltipContent className="max-w-64 leading-relaxed">{definition}</TooltipContent></Tooltip> : label);
    offset=index+label.length;
  }
  if(offset<text.length)nodes.push(text.slice(offset));
  return <>{nodes}</>;
}

/** Render only formatter-owned rank tokens. Text remains escaped React text. */
export function RelicDescriptionText({text,tokens}:{text:string;tokens:readonly RankValueToken[]}) {
  const nodes:ReactNode[]=[];
  const pattern=/\uE000R(\d+)\uE001/g;
  let offset=0;
  for(const match of text.matchAll(pattern)) {
    const position=match.index!;
    if(position>offset)nodes.push(<MechanicText key={`text-${offset}`} text={text.slice(offset,position)}/>);
    const token=tokens[Number(match[1])];
    if(!token)nodes.push(match[0]);
    else nodes.push(<span key={`rank-${position}`} className="relic-inline-rank-vector" role="group" aria-label="Values by relic level">
      [{token.values.map((value,index)=><Fragment key={index}>{index>0?",":null}<span
        className={token.activeIndex===index?"relic-inline-rank-value active-level":"relic-inline-rank-value"}
        aria-current={token.activeIndex===index?"true":undefined}
        title={`Level ${index+1}${token.activeIndex===index?" · current level":""}`}>{value}</span></Fragment>)}]
    </span>);
    offset=position+match[0].length;
  }
  if(offset<text.length)nodes.push(<MechanicText key={`text-${offset}`} text={text.slice(offset)}/>);
  return <>{nodes}</>;
}
