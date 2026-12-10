/**
 * Visión Circular · Gateway privado de seguimiento por empresa
 * Desplegar como Cloudflare Worker. Configurar los secretos (nunca en GitHub):
 *   CONSULTAR_EMPRESA_URL, LINK_SIGNING_SECRET, ADMIN_LINK_KEY
 * y las variables: ALLOWED_ORIGIN, PORTAL_URL.
 *
 * El acceso se decide en el servidor por el slug firmado, NO por una query empresaId.
 */
const EMPRESAS = Object.freeze({
  plastiroad:{id:1,label:'Plasticaribe'},
  reusalo:{id:2,label:'Reúsalo'},
  homeko:{id:3,label:'Homeko'},
  sorter:{id:4,label:'Biocirculo'},
  sweven:{id:5,label:'Conceptos Plásticos'}
});
const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();
function json(value,status=200,headers={}){
  return new Response(JSON.stringify(value),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff',...headers}});
}
function safeEquals(a,b){
  const aa=textEncoder.encode(a||''),bb=textEncoder.encode(b||'');
  let diff=aa.length^bb.length;
  for(let i=0;i<Math.max(aa.length,bb.length);i++)diff|=(aa[i]||0)^(bb[i]||0);
  return diff===0;
}
function encode64(bytes){
  let binary='';
  for(const b of bytes)binary+=String.fromCharCode(b);
  return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
function decode64(value){
  if(!/^[A-Za-z0-9_-]+$/.test(value))throw Error('Token inválido');
  const bin=atob(value.replace(/-/g,'+').replace(/_/g,'/')+'='.repeat((4-value.length%4)%4));
  return Uint8Array.from(bin,c=>c.charCodeAt(0));
}
async function hmacKey(secret){
  return crypto.subtle.importKey('raw',textEncoder.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign','verify']);
}
async function signToken(slug,env){
  const payload=JSON.stringify({v:1,slug,scope:'empresa:lectura',exp:Math.floor(Date.now()/1000)+86400*365});
  const body=encode64(textEncoder.encode(payload));
  const signature=await crypto.subtle.sign('HMAC',await hmacKey(env.LINK_SIGNING_SECRET),textEncoder.encode(body));
  return body+'.'+encode64(new Uint8Array(signature));
}
async function verifyToken(token,env){
  if(typeof token!=='string'||token.length>2048)throw Error('Enlace inválido');
  const pair=token.split('.');
  if(pair.length!==2)throw Error('Enlace inválido');
  const body=pair[0],signature=decode64(pair[1]);
  const verified=await crypto.subtle.verify('HMAC',await hmacKey(env.LINK_SIGNING_SECRET),signature,textEncoder.encode(body));
  if(!verified)throw Error('Firma inválida');
  const payload=JSON.parse(textDecoder.decode(decode64(body)));
  if(payload.v!==1||payload.scope!=='empresa:lectura'||!EMPRESAS[payload.slug]||!Number.isSafeInteger(payload.exp)||payload.exp<Math.floor(Date.now()/1000))throw Error('Enlace vencido o inválido');
  return {slug:payload.slug,...EMPRESAS[payload.slug]};
}
export default {
  async fetch(request,env){
    const u=new URL(request.url);
    const origin=request.headers.get('Origin')||'';
    const allowOrigin=String(env.ALLOWED_ORIGIN||'').trim();
    const cors=origin&&origin===allowOrigin?{'Access-Control-Allow-Origin':origin,'Vary':'Origin'}:{'Vary':'Origin'};
    if(!env.CONSULTAR_EMPRESA_URL||!env.LINK_SIGNING_SECRET||!env.ADMIN_LINK_KEY)return json({error:'Servicio sin configurar'},503,cors);
    if(request.method==='OPTIONS'){
      if(origin!==allowOrigin)return json({error:'Origen no autorizado'},403,cors);
      return new Response(null,{status:204,headers:{...cors,'Access-Control-Allow-Methods':'GET,POST,OPTIONS','Access-Control-Allow-Headers':'Authorization,Content-Type,X-Admin-Key','Access-Control-Max-Age':'600'}});
    }
    if(u.pathname==='/admin/emitir'&&request.method==='POST'){
      // Solo para uso del administrador desde un terminal seguro; NO exponer la clave en el navegador.
      if(!safeEquals(request.headers.get('X-Admin-Key')||'',env.ADMIN_LINK_KEY))return json({error:'No autorizado'},401,cors);
      if(!/^https:\/\//i.test(env.PORTAL_URL||''))return json({error:'Configura PORTAL_URL HTTPS'},503,cors);
      const base=env.PORTAL_URL.replace(/#.*$/,'').replace(/\/?$/,'/');
      const links=await Promise.all(Object.entries(EMPRESAS).map(async ([slug,e])=>({empresa:e.label,slug,url:base+'#acceso='+await signToken(slug,env)})));
      return json({links},200,cors);
    }
    if(u.pathname==='/api/empresa'&&request.method==='GET'){
      if(origin!==allowOrigin)return json({error:'Origen no autorizado'},403,cors);
      const auth=request.headers.get('Authorization')||'';
      if(!auth.startsWith('Bearer '))return json({error:'Necesitas tu enlace individual de acceso'},401,cors);
      let business;
      try{business=await verifyToken(auth.slice(7),env);}
      catch{return json({error:'Enlace no válido o caducado'},401,cors);}
      try{
        const upstream=await fetch(env.CONSULTAR_EMPRESA_URL,{
          method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({empresaId:business.id}),redirect:'manual',cache:'no-store'
        });
        if(!upstream.ok)return json({error:'No se pudo consultar el seguimiento de esta empresa'},502,cors);
        const data=await upstream.json();
        if(data?.ok===false)return json({error:'No se encontró el seguimiento de esta empresa'},404,cors);
        const prediagnostico=(Array.isArray(data?.prediagnostico)?data.prediagnostico:[])
          .slice().sort((a,b)=>Number(a?.Orden||0)-Number(b?.Orden||0))
          .filter(row=>String(row?.Pregunta||'').trim()&&String(row?.Respuesta??'').trim())
          .map(row=>({pregunta:String(row.Pregunta),respuesta:String(row.Respuesta)}));
        // Nunca devolver la lista de empresas ni datos de otras organizaciones.
        return json({
          empresaId:business.id,empresa:business.label,prediagnostico,
          bitacoras:Array.isArray(data.bitacoras)?data.bitacoras:[],
          archivos:Array.isArray(data.archivos)?data.archivos:[]
        },200,cors);
      }catch{return json({error:'Servicio de consulta temporalmente no disponible'},502,cors);}
    }
    return json({error:'Ruta no disponible'},404,cors);
  }
};