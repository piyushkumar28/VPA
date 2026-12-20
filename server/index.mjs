import express from 'express';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { AppError, MODEL, TTS_MODEL, chat, transcribe, speak, demoReply, language, text } from './assistant.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const app=express();
const port=Number(process.env.PORT || 5173);
app.disable('x-powered-by');
app.use('/api',(req,res,next)=>{
  res.set('Cache-Control','no-store');
  const origin=req.get('origin');
  if (origin && !['http://localhost:'+port,'http://127.0.0.1:'+port].includes(origin)) return res.status(403).json({error:'Only same-origin local requests are allowed.'});
  if (req.method==='POST' && !req.is('application/json')) return res.status(415).json({error:'Expected JSON.'});
  next();
});
app.use(express.json({limit:'9mb'}));
app.get('/api/status',(_req,res)=>res.json({configured:!!process.env.GEMINI_API_KEY?.trim(),model:MODEL,ttsModel:TTS_MODEL}));
app.post('/api/transcribe',async(req,res)=>res.json(await transcribe(req.body)));
app.post('/api/chat',async(req,res)=>{
  if (req.body?.demo===true && !process.env.GEMINI_API_KEY?.trim()) return res.json({...demoReply(text(req.body.text),language(req.body.language)),demo:true});
  res.json(await chat(req.body));
});
app.post('/api/speak',async(req,res)=>res.type('audio/wav').send(await speak(req.body)));
app.use('/api',(_req,res)=>res.status(404).json({error:'API route not found.'}));
if(process.argv.includes('--production')){
  app.use(express.static(resolve(root,'dist')));
  app.get(/.*/,(_req,res)=>res.sendFile(resolve(root,'dist/index.html')));
}else{
  const {createServer}=await import('vite');
  const vite=await createServer({root,server:{middlewareMode:true,hmr:false},appType:'spa'});
  app.use(vite.middlewares);
}
app.use((err,_req,res,_next)=>{
  const status=err instanceof AppError?err.status:err.type==='entity.too.large'?413:err.type==='entity.parse.failed'?400:500;
  res.status(status).json({error:err instanceof AppError?err.message:status===413?'Recording is too large.':status===400?'Invalid request body.':'Unexpected server error. Please retry.'});
});
app.listen(port,'127.0.0.1',()=>console.log('VPA running at http://localhost:'+port+' · '+(process.env.GEMINI_API_KEY?.trim()?'Gemini configured':'Preview mode — add GEMINI_API_KEY in .env')));
