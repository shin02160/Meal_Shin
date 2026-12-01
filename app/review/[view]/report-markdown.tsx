import { Fragment,type ReactNode } from 'react';

// Deliberately small Markdown subset. Raw HTML and images never become executable DOM.
function inline(value:string):ReactNode[] {
  const parts=value.split(/(\*\*[^*\n]+\*\*|<b>[^\n]*?<\/b>|`[^`\n]+`|\[[^\]\n]+\]\([^\s)]+\)|\\[\\*_[\]~|])/g);
  return parts.map((part,i)=>{
    if(part.startsWith('**')&&part.endsWith('**')) return <strong key={i}>{part.slice(2,-2)}</strong>;
    if(part.startsWith('<b>')&&part.endsWith('</b>')) return <strong key={i}>{part.slice(3,-4)}</strong>;
    if(part.startsWith('`')&&part.endsWith('`')) return <code key={i}>{part.slice(1,-1)}</code>;
    const link=part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
    if(link){
      try {const url=new URL(link[2]);if(url.protocol==='https:'&&!url.username&&!url.password)return <a key={i} href={url.href} target="_blank" rel="noreferrer noopener">{link[1]}</a>;}catch{}
      return <Fragment key={i}>{link[1]} ({link[2]})</Fragment>;
    }
    return <Fragment key={i}>{part.replace(/\\([\\*_[\]~|])/g,'$1')}</Fragment>;
  });
}
const cells=(line:string)=>line.trim().replace(/^\|/,'').replace(/\|$/,'').split(/(?<!\\)\|/).map(cell=>cell.trim());
const rule=(line:string)=>/^\s*\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line);
const special=(line:string)=>/^\s*(?:#{1,6}\s|[-*+]\s|\d+[.)]\s|>\s|```|---\s*$)/.test(line);
export function ReportMarkdown({text}:{text:string}) {
  const lines=text.replace(/\r\n?/g,'\n').split('\n'),out:ReactNode[]=[];
  for(let i=0;i<lines.length;){
    const line=lines[i];if(!line.trim()){i++;continue;}
    if(line.trimStart().startsWith('```')){const code=[];i++;while(i<lines.length&&!lines[i].trimStart().startsWith('```'))code.push(lines[i++]);i++;out.push(<pre key={i}>{code.join('\n')}</pre>);continue;}
    const heading=line.match(/^\s*(#{1,6})\s+(.+)$/);
    if(heading){const Tag=heading[1].length<=2?'h3':'h4';out.push(<Tag key={i}>{inline(heading[2])}</Tag>);i++;continue;}
    if(i+1<lines.length&&line.includes('|')&&rule(lines[i+1])){
      const head=cells(line),rows:string[][]=[];i+=2;while(i<lines.length&&lines[i].includes('|')&&lines[i].trim())rows.push(cells(lines[i++]));
      out.push(<div className="report-table" key={i}><div className="report-table-scroll" role="region" tabIndex={0} aria-label="분석 표"><table><thead><tr>{head.map((c,j)=><th key={j} scope="col">{inline(c)}</th>)}</tr></thead><tbody>{rows.map((row,j)=><tr key={j}>{row.map((c,k)=><td key={k}>{inline(c)}</td>)}</tr>)}</tbody></table></div></div>);continue;
    }
    const list=line.match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.+)$/);
    if(list){const ordered=!!list[2],items:string[]=[];while(i<lines.length){const next=lines[i].match(/^\s*(?:([-*+])|(\d+)[.)])\s+(.+)$/);if(!next||!!next[2]!==ordered)break;items.push(next[3]);i++;}const Tag=ordered?'ol':'ul';out.push(<Tag key={i}>{items.map((v,j)=><li key={j}>{inline(v)}</li>)}</Tag>);continue;}
    if(/^\s*>\s?/.test(line)){const quote=[];while(i<lines.length&&/^\s*>/.test(lines[i]))quote.push(lines[i++].replace(/^\s*>\s?/,''));out.push(<blockquote key={i}>{inline(quote.join('\n'))}</blockquote>);continue;}
    if(/^\s*---\s*$/.test(line)){out.push(<hr key={i++}/>);continue;}
    const paragraph=[line];i++;while(i<lines.length&&lines[i].trim()&&!special(lines[i])&&!(i+1<lines.length&&lines[i].includes('|')&&rule(lines[i+1])))paragraph.push(lines[i++]);
    out.push(<p className="report-copy" key={i}>{inline(paragraph.join('\n'))}</p>);
  }
  return <div className="report-markdown">{out}</div>;
}

export function ReportInline({text}:{text:string}) {return <>{inline(text)}</>;}
