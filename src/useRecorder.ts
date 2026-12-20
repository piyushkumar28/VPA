import {useEffect,useRef,useState} from 'react';
export function useRecorder(onClip:(blob:Blob)=>void,onError:(message:string)=>void){
  const [state,setState]=useState<'idle'|'starting'|'recording'>('idle');
  const [seconds,setSeconds]=useState(0);
  const [levels,setLevels]=useState<number[]>(Array(31).fill(0));
  const stream=useRef<MediaStream|null>(null),rec=useRef<MediaRecorder|null>(null),context=useRef<AudioContext|null>(null),timer=useRef<number|undefined>(undefined),raf=useRef<number>(0),disposed=useRef(false),cancelled=useRef(false);
  const callbacks=useRef({onClip,onError});callbacks.current={onClip,onError};
  function cleanup(){if(timer.current!==undefined)window.clearInterval(timer.current);cancelAnimationFrame(raf.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;if(context.current)void context.current.close().catch(()=>{});context.current=null;setLevels(Array(31).fill(0));}
  useEffect(()=>{disposed.current=false;return()=>{disposed.current=true;cancelled.current=true;if(rec.current?.state==='recording')rec.current.stop();cleanup();};},[]);
  function stop(){if(rec.current?.state==='recording')rec.current.stop();}
  function cancel(){cancelled.current=true;stop();}
  async function start(){
    if(state!=='idle')return;
    if(!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder){callbacks.current.onError('Microphone recording is unavailable. Use Chrome/Edge on localhost or upload an audio file.');return;}
    setState('starting');setSeconds(0);cancelled.current=false;
    try{
      const source=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      if(disposed.current){source.getTracks().forEach(t=>t.stop());return;}
      stream.current=source;
      const mime=['audio/webm;codecs=opus','audio/webm','audio/ogg;codecs=opus','audio/mp4'].find(t=>MediaRecorder.isTypeSupported(t));
      const recorder=new MediaRecorder(source,mime?{mimeType:mime}:undefined);rec.current=recorder;
      const chunks:Blob[]=[];
      recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data);};
      recorder.onerror=()=>{cancelled.current=true;cleanup();setState('idle');callbacks.current.onError('Microphone recording failed. Try again.');};
      recorder.onstop=()=>{const blob=new Blob(chunks,{type:recorder.mimeType||chunks[0]?.type||'audio/webm'});cleanup();rec.current=null;if(!disposed.current){setState('idle');if(!cancelled.current&&blob.size)callbacks.current.onClip(blob);}};
      recorder.start();setState('recording');
      const startTime=Date.now();
      timer.current=window.setInterval(()=>{const passed=Math.floor((Date.now()-startTime)/1000);setSeconds(passed);if(passed>=60)stop();},250);
      try{const ctx=new AudioContext();context.current=ctx;const analyser=ctx.createAnalyser();analyser.fftSize=256;ctx.createMediaStreamSource(source).connect(analyser);const buffer=new Uint8Array(analyser.frequencyBinCount);function frame(){analyser.getByteFrequencyData(buffer);setLevels(Array.from({length:31},(_,i)=>buffer[i*3]/255));raf.current=requestAnimationFrame(frame);}frame();}catch{/* meter unavailable, recording still works */}
    }catch(e){cleanup();setState('idle');callbacks.current.onError(e instanceof DOMException&&e.name==='NotAllowedError'?'Microphone permission was denied. Allow microphone access in your browser settings.':'Could not open microphone. Check your input device.');}
  }
  return {state,seconds,levels,start,stop,cancel};
}
