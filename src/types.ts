export type Language='auto'|'en'|'hi'|'ta';
export type SpokenLanguage=Exclude<Language,'auto'>;
export type Message={id:string;role:'user'|'assistant';text:string;language:SpokenLanguage;time:number;demo?:boolean};
export type Session={id:string;title:string;updated:number;messages:Message[]};
export const languages:{id:Language;name:string;native:string;locale:string}[]=[
  {id:'auto',name:'Auto-detect',native:'Detect',locale:'en-IN'},
  {id:'en',name:'English',native:'EN',locale:'en-IN'},
  {id:'hi',name:'Hindi',native:'हिन्दी',locale:'hi-IN'},
  {id:'ta',name:'Tamil',native:'தமிழ்',locale:'ta-IN'}
];
export function scriptLanguage(text:string):SpokenLanguage{return /[\u0B80-\u0BFF]/u.test(text)?'ta':/[\u0900-\u097F]/u.test(text)?'hi':'en';}
