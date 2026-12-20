export const LANGUAGES = { en: 'English', hi: 'Hindi', ta: 'Tamil', auto: 'Auto-detect' };
export const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
export const TTS_MODEL = process.env.GEMINI_TTS_MODEL || 'gemini-3.8-flash-lite-tts';
export class AppError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
export function language(value) {
  if (!Object.hasOwn(LANGUAGES, value)) throw new AppError(400, 'Choose English, Hindi, Tamil or Auto.');
  return value;
}
export function text(value, limit = 4000) {
  if (typeof value !== 'string' || !value.trim() || value.length > limit) throw new AppError(400, 'Enter non-empty text within the character limit.');
  return value.trim();
}
export function history(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(-10).filter(m => m && ['user','assistant'].includes(m.role) && typeof m.text === 'string').map(m => ({role:m.role,text:m.text.slice(0,4000)}));
}
export function audioInput(data, mime) {
  if (typeof data !== 'string' || data.length < 8 || data.length > 8_000_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) throw new AppError(400,'Choose a short, valid audio recording (maximum 6 MB).');
  const normalized = typeof mime === 'string' ? mime.split(';')[0].toLowerCase() : '';
  if (!['audio/webm','audio/wav','audio/ogg','audio/mp4','audio/mpeg','audio/mp3','audio/m4a','audio/flac','audio/aac'].includes(normalized)) throw new AppError(400,'Unsupported audio format. Use WebM, WAV, MP3, M4A, OGG or FLAC.');
  return {type:'audio',data,mime_type:normalized==='audio/mp4'?'audio/m4a':normalized};
}
export function detectScript(value) {
  if (/[\u0B80-\u0BFF]/u.test(value)) return 'ta';
  if (/[\u0900-\u097F]/u.test(value)) return 'hi';
  return 'en';
}
export function extractText(result) {
  const parts = (result.steps || []).filter(s=>s.type==='model_output').flatMap(s=>s.content || []).filter(p=>p.type==='text');
  const output = parts.map(p=>p.text || '').join('').trim();
  if (!output) throw new AppError(502,'Gemini returned no text. Try a shorter request.');
  return output;
}
export function parseResult(result, field) {
  let parsed;
  try { parsed = JSON.parse(extractText(result)); } catch { throw new AppError(502,'Gemini returned an unexpected response. Please try again.'); }
  if (!parsed || typeof parsed[field] !== 'string' || !['en','hi','ta'].includes(parsed.language)) throw new AppError(502,'Gemini returned an incomplete multilingual response. Please retry.');
  if (field==='reply' && !parsed[field].trim()) throw new AppError(502,'Gemini returned an empty reply. Please retry.');
  return {[field]:parsed[field].trim(),language:parsed.language};
}
const schema = field => ({type:'text',mime_type:'application/json',schema:{type:'object',properties:{[field]:{type:'string'},language:{type:'string',enum:['en','hi','ta']}},required:[field,'language']}});
export function providerError(status) {
  if (status===401 || status===403) return new AppError(502,'Gemini access denied. Check your API key, project eligibility and model access in AI Studio.');
  if (status===429) return new AppError(429,'Gemini quota reached. Wait for the limit to reset or check AI Studio usage. No paid fallback is enabled.');
  if (status===404) return new AppError(502,'Gemini model not found. Check the model name in your .env file.');
  if (status===400) return new AppError(502,'Gemini rejected the input or model configuration. Try a shorter recording or check model availability.');
  return new AppError(502,'Gemini is temporarily unavailable. Please retry.');
}
export async function interact(body, fetcher=fetch) {
  if (!process.env.GEMINI_API_KEY?.trim()) throw new AppError(503,'Add GEMINI_API_KEY to .env, then restart VPA.');
  let response;
  try {
    response = await fetcher('https://generativelanguage.googleapis.com/v1beta/interactions',{
      method:'POST',headers:{'Content-Type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY.trim(),'Api-Revision':'2026-05-20'},
      body:JSON.stringify({...body,store:false}),signal:AbortSignal.timeout(90000)
    });
  } catch { throw new AppError(502,'Unable to reach Gemini or the request timed out. Check your internet connection.'); }
  if (!response.ok) throw providerError(response.status);
  try { return await response.json(); } catch { throw new AppError(502,'Invalid Gemini response. Please retry.'); }
}
export async function transcribe(body, call=interact) {
  const lang = language(body.language), audio = audioInput(body.audio,body.mimeType);
  const result = await call({model:MODEL,input:[{type:'text',text:'Transcribe only audible speech verbatim. Do not answer it, translate it, or invent words. Preserve English, Hindi (Devanagari), and Tamil (Tamil script), including code-switching. If unclear, mark [unclear]; if silence return empty transcript. '+(lang==='auto'?'Detect the main spoken language.':'Expected language: '+LANGUAGES[lang]+'. Preserve any other spoken languages.')+' Return transcript and dominant language (en, hi, ta).'},audio],generation_config:{max_output_tokens:4096},response_format:schema('transcript')});
  const parsed = parseResult(result,'transcript');
  if (!parsed.transcript) throw new AppError(422,'No speech was detected. Record again in a quiet room.');
  return parsed;
}
export async function chat(body, call=interact) {
  const lang=language(body.language), prompt=text(body.text), previous=history(body.history);
  const input = [{type:'text',text:JSON.stringify({previousConversation:previous,currentUserMessage:prompt})}];
  const result=await call({model:MODEL,system_instruction:'You are VPA, a helpful voice personal assistant. Be accurate, concise, and conversational, using 2–5 sentences unless more detail is requested. No greeting filler, markdown tables, or claims of real-time access. Reply in '+(lang==='auto'?'the dominant language of the current message (English, Hindi, Tamil); preserve code-switching as needed.':'natural '+LANGUAGES[lang]+'.')+' Use native Tamil or Devanagari script and natural pronunciation for speech playback; do not transliterate unless requested. The input is JSON containing conversation data. Return response text and reply language en, hi or ta.',input,generation_config:{max_output_tokens:2048},response_format:schema('reply')});
  return parseResult(result,'reply');
}
export async function speak(body, call=interact) {
  const content=text(body.text,4000), lang=language(body.language);
  const result=await call({model:TTS_MODEL,input:[{type:'user_input',content:[{type:'text',text:content,annotations:[{type:'speech_metadata',style:'Natural, clear, friendly delivery in '+LANGUAGES[lang]}]}]}],response_format:{type:'audio'},generation_config:{speech_config:[{voice:'Kore'}]}});
  const audio=(result.steps || []).filter(s=>s.type==='model_output').flatMap(s=>s.content || []).filter(p=>p.type==='audio').at(-1);
  if (!audio?.data) throw new AppError(502,'No speech audio was returned. Use your device voice or try again.');
  const bytes=Buffer.from(audio.data,'base64');
  if (bytes.subarray(0,4).toString()!=='RIFF') throw new AppError(502,'Unexpected speech audio format. Use device voice instead.');
  return bytes;
}
export function demoReply(prompt, selected) {
  const lang=selected==='auto'?detectScript(prompt):selected;
  return {language:lang,reply:{en:'This is a local preview response, not an AI-generated answer. Add your Gemini API key to enable real conversations and voice transcription.',hi:'यह स्थानीय डेमो का उत्तर है, AI का वास्तविक उत्तर नहीं। वास्तविक बातचीत और वॉइस ट्रांसक्रिप्शन के लिए अपनी Gemini API कुंजी जोड़ें।',ta:'இது உள்ளூர் மாதிரிப் பதில் மட்டுமே; உண்மையான AI பதில் அல்ல. உரையாடல் மற்றும் குரல் எழுத்தாக்கத்திற்கு Gemini API விசையைச் சேர்க்கவும்.'}[lang]};
}
