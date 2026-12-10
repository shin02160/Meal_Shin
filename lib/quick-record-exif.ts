import {isDate} from './date';
// Read only DateTimeOriginal/OffsetTimeOriginal. GPS and other EXIF never leave this function.
export function quickCaptureTime(bytes:Uint8Array):{localDate:string;localTime:string;value:string|null}|null{
 try{const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);if(view.getUint16(0)!==0xffd8)return null;let cursor=2;
  while(cursor+4<bytes.length){if(bytes[cursor]!==255)return null;const marker=bytes[cursor+1],length=view.getUint16(cursor+2);if(length<2||cursor+2+length>bytes.length)return null;if(marker===0xda||marker===0xd9)return null;
   if(marker===0xe1&&String.fromCharCode(...bytes.subarray(cursor+4,cursor+10))==='Exif\0\0'){
    const start=cursor+10,end=cursor+2+length,little=view.getUint16(start)===0x4949;if(!little&&view.getUint16(start)!==0x4d4d)return null;
    const read16=(at:number)=>{if(at<start||at+2>end)throw new Error();return view.getUint16(at,little);},read32=(at:number)=>{if(at<start||at+4>end)throw new Error();return view.getUint32(at,little);};
    if(read16(start+2)!==42)return null;
    const tags=(offset:number)=>{const at=start+offset,count=read16(at),values=new Map<number,string|number>();if(count>256||at+2+count*12>end)throw new Error();for(let i=0;i<count;i++){const p=at+2+i*12,tag=read16(p),type=read16(p+2),n=read32(p+4);if(type===4&&n===1)values.set(tag,read32(p+8));if(type===2&&n>0&&n<=64){const a=n<=4?p+8:start+read32(p+8);if(a<start||a+n>end)throw new Error();values.set(tag,String.fromCharCode(...bytes.subarray(a,a+n)).replace(/\0.*$/,''));}}return values;};
    const root=tags(read32(start+4)),pointer=root.get(0x8769);if(typeof pointer!=='number')return null;const exif=tags(pointer),raw=exif.get(0x9003),offset=exif.get(0x9011);if(typeof raw!=='string')return null;const match=raw.match(/^(\d{4}):(\d\d):(\d\d) ([012]\d):([0-5]\d):([0-5]\d)$/);if(!match)return null;const localDate=match.slice(1,4).join('-'),localTime=match.slice(4).join(':');if(!isDate(localDate)||Number(match[4])>23)return null;const validOffset=typeof offset==='string'&&/^[+-](?:0\d|1[0-3]):[0-5]\d$|^[+-]14:00$/.test(offset);return {localDate,localTime,value:validOffset?localDate+'T'+localTime+offset:null};
   }cursor+=2+length;
  }return null;
 }catch{return null;}
}
