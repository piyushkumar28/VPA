import {useEffect,useRef,useState} from 'react';
import {AudioLines,Mic,Square,Plus,MessageSquare,Settings2,ArrowUpRight,Upload,Send,Volume2,VolumeX,Copy,Download,Trash2,ChevronDown,Globe2,AlertCircle,LoaderCircle,Menu,X,Check,Keyboard,Languages,BookOpen,Lightbulb,ShieldCheck,RefreshCw} from 'lucide-react';
import * as api from './api';
import {languages,scriptLanguage,type Session,type Language,type SpokenLanguage,type Message} from './types';
import {useRecorder} from './useRecorder';

const uid=()=>crypto.randomUUID();
const newSession=():Session=>({id:uid(),title:'New conversation',updated:Date.now(),messages:[]});
const initial=():Session[]=>{try{const parsed=JSON.parse(localStorage.getItem('vpa-sessions-v2')||'[]');if(Array.isArray(parsed)&&parsed.every(s=>typeof s.id==='string'&&typeof s.title==='string'&&Array.isArray(s.messages))&&parsed.length)return parsed.slice(0,30);}catch{/* start fresh */}return[newSession()];};
const langName=(id:Language)=>languages.find(l=>l.id===id)?.name||'English';
const clock=(n:number)=>new Date(n).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
const suggestions:Record<Language,{title:string;prompt:string;kind:number}[]>={
  auto:[{title:'Learn something new',prompt:'Explain how solar panels work in simple words.',kind:0},{title:'தமிழில் கேளுங்கள்',prompt:'செயற்கை நுண்ணறிவு என்றால் என்ன?',kind:1},{title:'हिंदी में बात करें',prompt:'मुझे समय प्रबंधन के कुछ आसान तरीके बताओ।',kind:2}],
  en:[{title:'Learn something new',prompt:'Explain how solar panels work in simple words.',kind:0},{title:'Plan your day',prompt:'Help me plan a productive morning.',kind:1},{title:'Practice a conversation',prompt:'Help me practice a job interview introduction.',kind:2}],
  hi:[{title:'कुछ नया सीखें',prompt:'सौर ऊर्जा कैसे काम करती है?',kind:0},{title:'दिन की योजना',prompt:'मेरे लिए एक अच्छी सुबह की योजना बनाओ।',kind:1},{title:'बातचीत करें',prompt:'साक्षात्कार की तैयारी में मेरी मदद करो।',kind:2}],
  ta:[{title:'புதிதாகக் கற்க',prompt:'சூரிய ஆற்றல் எவ்வாறு செயல்படுகிறது?',kind:0},{title:'நாளை திட்டமிட',prompt:'எனது காலை நேரத்தை சிறப்பாகத் திட்டமிட உதவுங்கள்.',kind:1},{title:'உரையாடலைப் பயிற்சி செய்',prompt:'நேர்முகத் தேர்வுக்காக என்னை அறிமுகப்படுத்த உதவுங்கள்.',kind:2}]
};
function App(){
  const [sessions,setSessions]=useState(initial),[active,setActive]=useState(()=>sessions[0].id),[selected,setSelected]=useState<Language>('auto');
  const [draft,setDraft]=useState(''),[detected,setDetected]=useState<SpokenLanguage|null>(null),[status,setStatus]=useState<api.Status|null>(null),[busy,setBusy]=useState<'transcribing'|'thinking'|null>(null),[error,setError]=useState(''),[settings,setSettings]=useState(false),[mobile,setMobile]=useState(false),[preview,setPreview]=useState(false),[autoSpeak,setAutoSpeak]=useState(false),[audioUrl,setAudioUrl]=useState(''),[speech,setSpeech]=useState<'gemini'|'device'>('gemini'),[playing,setPlaying]=useState(''),[voiceBusy,setVoiceBusy]=useState(''),[copied,setCopied]=useState(''),[notice,setNotice]=useState('');
  const audioRef=useRef<HTMLAudioElement|null>(null),speechUrl=useRef(''),speechToken=useRef(0),fileRef=useRef<HTMLInputElement>(null),endRef=useRef<HTMLDivElement>(null),formRef=useRef<HTMLTextAreaElement>(null);
  const current=sessions.find(s=>s.id===active)||sessions[0];
  const refresh=()=>api.status().then(setStatus).catch(e=>setError(e.message));
  useEffect(()=>{void refresh();},[]);
  useEffect(()=>{try{localStorage.setItem('vpa-sessions-v2',JSON.stringify(sessions.slice(0,30)));}catch{/* storage unavailable */}},[sessions]);
  useEffect(()=>{endRef.current?.scrollIntoView({behavior:'smooth',block:'nearest'});},[current.messages.length,busy]);
  useEffect(()=>()=>{if(audioUrl)URL.revokeObjectURL(audioUrl);},[audioUrl]);
  useEffect(()=>()=>{stopVoice();},[]);
  function update(id:string,fn:(session:Session)=>Session){setSessions(old=>old.map(s=>s.id===id?fn(s):s));}
  function stopVoice(){speechToken.current++;audioRef.current?.pause();audioRef.current=null;if(speechUrl.current){URL.revokeObjectURL(speechUrl.current);speechUrl.current='';}if('speechSynthesis' in window)window.speechSynthesis.cancel();setPlaying('');setVoiceBusy('');}
  async function play(message:Message){
    if(playing===message.id||voiceBusy===message.id){stopVoice();return;}
    stopVoice();setError('');const token=speechToken.current;
    try{
      if(speech==='device'||!status?.configured||message.demo){
        if(!('speechSynthesis' in window))throw new Error('Device speech is unavailable in this browser.');
        const locale=languages.find(l=>l.id===message.language)!.locale;
        const voice=window.speechSynthesis.getVoices().find(v=>v.lang.toLowerCase().startsWith(message.language));
        if(!voice)throw new Error('No '+langName(message.language)+' device voice found. Select Gemini voice in Settings and configure your API key.');
        const utterance=new SpeechSynthesisUtterance(message.text);utterance.lang=locale;utterance.voice=voice;utterance.rate=.95;utterance.onend=()=>{if(token===speechToken.current)setPlaying('');};utterance.onerror=()=>{if(token===speechToken.current){setPlaying('');setError('Device speech failed. Try Gemini voice.');}};setPlaying(message.id);window.speechSynthesis.speak(utterance);return;
      }
      setVoiceBusy(message.id);const blob=await api.speak(message.text,message.language);if(token!==speechToken.current)return;const url=URL.createObjectURL(blob);speechUrl.current=url;
      const player=new Audio(url);audioRef.current=player;player.onended=()=>{if(token===speechToken.current)stopVoice();};player.onerror=()=>{if(token===speechToken.current){stopVoice();setError('Unable to play generated speech.');}};await player.play();if(token===speechToken.current){setVoiceBusy('');setPlaying(message.id);}
    }catch(e){if(token===speechToken.current){stopVoice();setError(e instanceof Error?e.message:'Speech playback failed.');}}
  }
  async function processAudio(blob:Blob){
    setError('');if(blob.size>6_000_000){setError('Audio exceeds 6 MB. Choose a shorter recording.');return;}setAudioUrl(URL.createObjectURL(blob));setDetected(null);
    if(!status?.configured){setError('Recording captured. Add your Gemini API key and restart VPA to transcribe it.');return;}
    setBusy('transcribing');try{const result=await api.transcribe(blob,selected);setDraft(result.transcript);setDetected(result.language);setNotice('Transcript ready. Review it before sending.');formRef.current?.focus();}catch(e){setError(e instanceof Error?e.message:'Transcription failed.');}finally{setBusy(null);}
  }
  const recorder=useRecorder(blob=>void processAudio(blob),setError);
  const locked=!!busy||recorder.state!=='idle';
  function resetDraft(){setDraft('');setDetected(null);setAudioUrl('');setError('');setNotice('');stopVoice();}
  function create(){if(locked)return;const s=newSession();setSessions(old=>[s,...old].slice(0,30));setActive(s.id);resetDraft();setMobile(false);}
  function select(id:string){if(locked)return;setActive(id);resetDraft();setMobile(false);}
  function clear(){if(locked)return;if(!window.confirm('Delete all conversations stored in this browser?'))return;const s=newSession();setSessions([s]);setActive(s.id);resetDraft();}
  async function send(value=draft){
    const content=value.trim();if(!content||locked)return;
    if(!status?.configured&&!preview){setError('Add your Gemini API key in .env or enable Preview mode in Settings.');return;}
    if(!status){setError('The local server is not responding. Retry connection in Settings.');return;}
    setBusy('thinking');setError('');setNotice('');stopVoice();const id=current.id,history=current.messages;
    const user:Message={id:uid(),role:'user',text:content,language:detected||(selected==='auto'?scriptLanguage(content):selected),time:Date.now()};
    update(id,s=>({...s,title:s.messages.length?s.title:content.slice(0,48),updated:Date.now(),messages:[...s.messages,user]}));
    setDraft('');setDetected(null);setAudioUrl('');
    try{const result=await api.chat(content,selected,history,preview);const reply:Message={id:uid(),role:'assistant',text:result.reply,language:result.language,time:Date.now(),demo:result.demo};update(id,s=>({...s,updated:Date.now(),messages:[...s.messages,reply]}));if(autoSpeak&&!reply.demo)void play(reply);}
    catch(e){setError(e instanceof Error?e.message:'Could not get a response.');setDraft(content);update(id,s=>({...s,messages:s.messages.filter(m=>m.id!==user.id)}));}
    finally{setBusy(null);}
  }
  function exportChat(){const content=current.messages.map(m=>m.role.toUpperCase()+' ['+langName(m.language)+']\n'+m.text).join('\n\n');const url=URL.createObjectURL(new Blob([content],{type:'text/plain;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download='VPA-conversation.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  async function copy(m:Message){try{await navigator.clipboard.writeText(m.text);setCopied(m.id);setTimeout(()=>setCopied(''),1800);}catch{setError('Clipboard unavailable. Select and copy the text manually.');}}
  const icons=[BookOpen,Lightbulb,Languages];
  const isRecording=recorder.state==='recording';
  return <div className="app">
    {mobile&&<button className="scrim" aria-label="Close menu" onClick={()=>setMobile(false)}/>}
    <aside className={'sidebar '+(mobile?'open':'')}>
      <div className="brand"><span className="brand-icon"><AudioLines size={26} strokeWidth={2.2}/></span><div><strong>vpa<span>.</span></strong><small>Voice Personal Assistant</small></div></div>
      <button className="new-chat" onClick={create} disabled={locked}><Plus size={19}/> New conversation <span className="shortcut"><MessageSquare size={15}/></span></button>
      <div className="side-label">CONVERSATIONS</div>
      <div className="sessions">{sessions.map(s=><button key={s.id} onClick={()=>select(s.id)} disabled={locked} className={'session '+(current.id===s.id?'selected':'')}><MessageSquare size={16}/><span>{s.title}</span></button>)}</div>
      <div className="side-bottom"><button onClick={()=>setSettings(true)}><Settings2 size={18}/> Settings</button><button onClick={clear} disabled={locked}><Trash2 size={18}/> Clear history</button><div className="local-note"><ShieldCheck size={17}/><div><strong>Local workspace</strong><small>History stays in this browser.</small></div></div></div>
    </aside>
    <div className="workspace">
      <header className="top"><div className="top-left"><button className="icon mobile-toggle" aria-label="Open menu" onClick={()=>setMobile(true)}><Menu size={23}/></button><span className="breadcrumb">Workspace <span>/</span> Assistant</span></div><button className="connection" onClick={()=>setSettings(true)}><i className={status?.configured?'connected':''}/>{status?.configured?'Gemini configured':status?'API key required':'Connecting…'}<ChevronDown size={15}/></button></header>
      <main className="main">
        <div className="heading"><div><div className="section-kicker"><AudioLines size={16}/> VOICE ASSISTANT</div><h1>Let's talk<span>.</span></h1><p>Speak naturally in English, हिन्दी or தமிழ்.</p></div><button className="subtle-button" onClick={exportChat} disabled={!current.messages.length}><Download size={17}/> Export chat</button></div>
        <div className="workspace-grid">
          <section className="voice-panel">
            <div className="voice-title"><div><h2>Voice workspace</h2><p>Choose a language or let VPA detect it.</p></div><Globe2 size={22}/></div>
            <div className="language-options" role="group" aria-label="Input language">{languages.map(l=><button key={l.id} className={selected===l.id?'lang active':'lang'} disabled={locked} onClick={()=>{setSelected(l.id);setDetected(null);}} aria-pressed={selected===l.id}><b>{l.native}</b><small>{l.name}</small></button>)}</div>
            <div className="voice-stage">
              <div className={'orb '+(isRecording?'recording':'')}><div className="orb-ring"/><div className="orb-middle"/><button type="button" className="mic" disabled={!!busy||recorder.state==='starting'} onClick={()=>isRecording?recorder.stop():void recorder.start()} aria-label={isRecording?'Stop recording':'Start recording'}>{isRecording?<Square size={30} fill="currentColor"/>:busy==='transcribing'?<LoaderCircle className="spin" size={36}/>:<Mic size={40} strokeWidth={1.7}/>}</button></div>
              <div className={'wave '+(isRecording?'live':'')}>{recorder.levels.map((v,i)=><i key={i} style={{height:(isRecording?Math.max(4,v*44):[7,10,16,9,22,13,28,17,8,23,34,18,26,40,22,31,20,38,24,15,29,12,20,10,18,24,11,16,7,11,5][i])+'px'}}/>)}</div>
              <h3>{isRecording?'Listening…':recorder.state==='starting'?'Waiting for microphone…':busy==='transcribing'?'Transcribing your voice…':'Ready when you are'}</h3>
              <p>{isRecording?'00:'+String(recorder.seconds).padStart(2,'0')+' / 01:00 · Tap to stop':busy==='transcribing'?'Sending audio to Gemini for transcription':'Tap the microphone to start recording'}</p>
              {isRecording&&<button className="small-link" onClick={recorder.cancel}>Cancel recording</button>}
            </div>
            <div className="voice-footer"><button className="subtle-button" disabled={locked} onClick={()=>fileRef.current?.click()}><Upload size={17}/> Upload audio</button><span>Up to 60 sec recording</span><input hidden type="file" accept="audio/*,.wav,.mp3,.m4a,.webm,.ogg,.flac" ref={fileRef} onChange={e=>{const f=e.target.files?.[0];e.target.value='';if(f){const ext=f.name.split('.').pop()?.toLowerCase();const formats:Record<string,string>={wav:'audio/wav',mp3:'audio/mpeg',m4a:'audio/m4a',webm:'audio/webm',ogg:'audio/ogg',flac:'audio/flac',aac:'audio/aac'};void processAudio(f.type?f:new Blob([f],{type:formats[ext||'']||'application/octet-stream'}));}}}/></div>
            {audioUrl&&<div className="audio-preview"><small>Recording preview</small><audio controls src={audioUrl}/></div>}
          </section>
          <section className="chat-panel">
            <div className="chat-title"><div className="chat-icon"><AudioLines size={22}/></div><div><h2>Conversation</h2><p>{current.messages.length?current.title:'Your messages appear here'}</p></div>{preview&&!status?.configured&&<span className="preview-tag">Preview</span>}</div>
            <div className="messages">
              {!current.messages.length&&!busy&&<div className="empty-chat"><div className="empty-mark"><MessageSquare size={29}/></div><h3>Start a conversation</h3><p>Record a voice message or type a question below. Review your transcript before sending.</p><div className="suggestions">{suggestions[selected].map(s=>{const Icon=icons[s.kind];return <button key={s.title} disabled={locked} onClick={()=>{setDraft(s.prompt);setDetected(null);formRef.current?.focus();}}><Icon size={17}/><span>{s.title}</span><ArrowUpRight size={15}/></button>})}</div></div>}
              {current.messages.map(m=><article key={m.id} className={'message '+m.role}><div className="message-label">{m.role==='assistant'?<><AudioLines size={15}/> VPA</>:'You'}<span>{langName(m.language)} · {clock(m.time)}</span></div><div className="message-content" lang={m.language}>{m.text}</div>{m.role==='assistant'&&<div className="message-actions"><button className="icon" aria-label={playing===m.id||voiceBusy===m.id?'Stop speech':'Listen to response'} onClick={()=>void play(m)}>{voiceBusy===m.id?<LoaderCircle size={17} className="spin"/>:playing===m.id?<VolumeX size={17}/>:<Volume2 size={17}/>}</button><button className="icon" aria-label="Copy response" onClick={()=>void copy(m)}>{copied===m.id?<Check size={17}/>:<Copy size={16}/>}</button>{m.demo&&<span>Demo response</span>}</div>}</article>)}
              {busy==='thinking'&&<div className="thinking" role="status"><LoaderCircle size={20} className="spin"/> VPA is thinking…</div>}
              <div ref={endRef}/>
            </div>
            <form className="composer" onSubmit={e=>{e.preventDefault();void send();}}>
              {detected&&<div className="detected"><Check size={14}/> Detected {langName(detected)} · Editable transcript</div>}
              <div className="input-wrap"><Keyboard size={20}/><textarea ref={formRef} rows={2} maxLength={4000} value={draft} onChange={e=>setDraft(e.target.value)} placeholder={busy==='transcribing'?'Transcribing…':'Type a message, or use the microphone…'} aria-label="Message or transcript" disabled={locked} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();void send();}}}/><button className="send" type="submit" aria-label="Send message" disabled={locked||!draft.trim()}><Send size={20}/></button></div>
              <div className="compose-meta"><span>Enter to send · Shift + Enter for newline</span><span>{draft.length}/4000</span></div>
            </form>
          </section>
        </div>
        {error&&<div className="alert" role="alert"><AlertCircle size={19}/><span>{error}</span><button className="icon" onClick={()=>setError('')} aria-label="Dismiss error"><X size={17}/></button></div>}
        {notice&&!error&&<div className="notice" role="status"><Check size={18}/>{notice}<button className="icon" onClick={()=>setNotice('')} aria-label="Dismiss notice"><X size={17}/></button></div>}
        <footer><ShieldCheck size={15}/><span>Recordings and prompts are sent to Gemini when configured. Avoid sensitive information; history stays in your browser.</span><a href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer">Manage API key <ArrowUpRight size={14}/></a></footer>
      </main>
    </div>
    {settings&&<div className="modal-backdrop" onClick={()=>setSettings(false)}><section className="modal" role="dialog" aria-modal="true" aria-label="Settings" onClick={e=>e.stopPropagation()}><div className="modal-head"><h2>Settings</h2><button className="icon" aria-label="Close settings" onClick={()=>setSettings(false)}><X size={21}/></button></div><div className="setting-section"><h3>Gemini connection</h3><p>{status?.configured?'API key found on the local server. A live request will verify access.':'Create a free-tier eligible API key, copy .env.example to .env and add GEMINI_API_KEY. Restart the local server.'}</p><a className="subtle-button" href="https://aistudio.google.com/api-keys" target="_blank" rel="noreferrer">Get API key <ArrowUpRight size={16}/></a><button className="subtle-button" onClick={()=>void refresh()}><RefreshCw size={16}/> Retry connection</button><div className="model-info">Chat model: {status?.model||'—'}<br/>Speech model: {status?.ttsModel||'—'}</div></div><div className="setting-section"><h3>Speech playback</h3><label className="radio"><input type="radio" name="voice" checked={speech==='gemini'} onChange={()=>{stopVoice();setSpeech('gemini');}}/> Gemini voice (multilingual, uses quota)</label><label className="radio"><input type="radio" name="voice" checked={speech==='device'} onChange={()=>{stopVoice();setSpeech('device');}}/> Device voice (language must be installed)</label></div><div className="setting-section"><label className="radio"><input type="checkbox" checked={autoSpeak} onChange={e=>setAutoSpeak(e.target.checked)}/> Automatically speak new AI replies</label><p>Automatic Gemini speech uses an additional API request per reply. Browsers may require manual playback.</p></div><div className="setting-section"><label className="radio"><input type="checkbox" checked={preview} disabled={!!status?.configured} onChange={e=>setPreview(e.target.checked)}/> Allow preview responses without API key</label><p>Preview responses are fixed demonstration text, not AI-generated answers. Real transcription requires an API key. Free-tier Google requests may be used to improve its products.</p></div><button className="send done" onClick={()=>setSettings(false)}>Done</button></section></div>}
  </div>;
}
export default App;
