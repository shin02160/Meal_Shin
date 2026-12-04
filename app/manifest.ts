import type {MetadataRoute} from 'next';
export default function manifest():MetadataRoute.Manifest {
 return {id:'/',name:'Meal Note',short_name:'Meal Note',lang:'ko',start_url:'/review/home',scope:'/',display:'standalone',background_color:'#fff9f6',theme_color:'#fff9f6'};
}
