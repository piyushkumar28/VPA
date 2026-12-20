import type { Language, Message, SpokenLanguage } from './types';
export type Status={configured:boolean;model:string;ttsModel:string};
async function request(path:string,body?:unknown){
  let response:Response;
  try{response=await fetch('/api/'+path,body===undefined?undefined:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});}catch{throw new Error('Cannot reach the local VPA server. Make sure npm run dev is running.');}
  if(!response.ok){let message='Request failed ('+response.status+').';try{message=(await response.json()).error || message;}catch{/* non-json */}throw new Error(message);}
  return response;
}
export const status=async():Promise<Status>=>(await request('status')).json();
export const chat=async(text:string,language:Language,history:Message[],demo:boolean):Promise<{reply:string;language:SpokenLanguage;demo?:boolean}>=>(await request('chat',{text,language,history:history.slice(-10).map(({role,text})=>({role,text})),demo})).json();
export async function transcribe(blob:Blob,language:Language):Promise<{transcript:string;language:SpokenLanguage}>{
  if(blob.size>6_000_000)throw new Error('Audio exceeds 6 MB. Record a shorter clip.');
  const data=await new Promise<string>((resolve,reject)=>{const reader=new FileReader();reader.onerror=()=>reject(new Error('Unable to read recording.'));reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.readAsDataURL(blob);});
  return (await request('transcribe',{audio:data,mimeType:blob.type,language})).json();
}
export async function speak(text:string,language:SpokenLanguage){return (await request('speak',{text,language})).blob();}
