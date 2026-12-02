export function durationText(minutes:number|null|undefined) {
 if(minutes==null||!Number.isFinite(minutes)||minutes<0)return '미기록';
 const total=Math.round(minutes*60),hours=Math.floor(total/3600),rest=Math.floor(total%3600/60),seconds=total%60;
 return [hours?hours+'시간':'',rest||!hours?rest+'분':'',seconds?seconds+'초':''].filter(Boolean).join(' ');
}
