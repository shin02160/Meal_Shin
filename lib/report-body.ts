import { NotionError,notion } from './notion';
import type { ReportBodyBlock } from './report-body-contracts';

type RichText = { plain_text:string;annotations?:{bold?:boolean;code?:boolean} };
const bodyText=(items?:RichText[])=>items?.map(item=>item.annotations?.bold?'**'+item.plain_text+'**':item.annotations?.code?'`'+item.plain_text+'`':item.plain_text).join('')??'';
type Block = {
  id: string;
  type: string;
  has_children?: boolean;
  [key: string]: unknown;
};
type Content = {
  rich_text?: RichText[];
  caption?: RichText[];
  cells?: RichText[][];
  has_column_header?: boolean;
  has_row_header?: boolean;
  checked?: boolean;
};

export async function readReportBody(id: string): Promise<ReportBodyBlock[]> {
  const blocks: ReportBodyBlock[] = [];
  let cursor: string | null = null;
  const seen=new Set<string>();
  do {
    const params = new URLSearchParams({ page_size: '100' });
    if (cursor) params.set('start_cursor', cursor);
    const result: { results: Block[]; next_cursor: string | null;has_more?:boolean } =
      await notion('/blocks/' + encodeURIComponent(id) + '/children?' + params);
    if(!Array.isArray(result.results)||(result.has_more===true&&!result.next_cursor)||(result.next_cursor&&seen.has(result.next_cursor)))throw new NotionError();
    if(result.next_cursor)seen.add(result.next_cursor);
    for (const block of result.results) {
      const content = (block[block.type] ?? {}) as Content;
      blocks.push({
        id: block.id,
        type: block.type,
        text: bodyText(content.rich_text ?? content.caption),
        children: block.has_children ? await readReportBody(block.id) : [],
        ...(content.cells ? { cells: content.cells.map(cell => bodyText(cell)) } : {}),
        ...(block.type === 'table' ? {
          columnHeader: content.has_column_header === true,
          rowHeader: content.has_row_header === true,
        } : {}),
        ...(block.type === 'to_do' ? { checked: content.checked === true } : {}),
      });
    }
    cursor = result.next_cursor;
  } while (cursor);
  return blocks;
}
