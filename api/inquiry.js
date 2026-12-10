// Only the server can access RESEND_API_KEY. The destination is fixed.
const origins = new Set(['https://www.nextupwholesale.com','https://nextupwholesale.com','https://nextup-solutions.vercel.app']);
const categories = new Set(['Apple products','Computers & storage','Gaming','Smart home & streaming','Cameras & wearables','Home electronics','Mixed inventory','Other']);
const MAX_BODY = 16000;
const response = (status, body) => Response.json(body, {status, headers:{'Cache-Control':'no-store'}});
const invalid = (message) => response(400,{ok:false,message});

// Lightweight shared-instance throttle; the fixed destination and honeypot
// also help limit abuse without collecting visitor data in a database.
const recent = new Map();
function rateLimited(ip){
  const now=Date.now();
  for(const [key,entry] of recent){if(entry.until<=now)recent.delete(key);}
  if(!ip)return false;
  const entry=recent.get(ip);
  if(entry){if(entry.count>=5)return true;entry.count++;return false;}
  if(recent.size<1000)recent.set(ip,{count:1,until:now+60000});
  return false;
}
function field(obj,name,max,required=false) {
  const val=obj[name];
  if(val==null&&!required)return '';
  if(typeof val!=='string')throw new Error('Invalid field');
  const trimmed=val.trim();
  if(trimmed.length>max||(required&&!trimmed))throw new Error('Invalid field');
  return trimmed;
}
export default {
  async fetch(request) {
    if(request.method!=='POST')return response(405,{ok:false,message:'Please submit the inquiry form.'});
    if(!origins.has(request.headers.get('origin')))return response(403,{ok:false,message:'Please submit from the NextUp website.'});
    if(!request.headers.get('content-type')?.toLowerCase().startsWith('application/json'))return response(415,{ok:false,message:'Please submit the inquiry form.'});
    if(Number(request.headers.get('content-length'))>MAX_BODY)return response(413,{ok:false,message:'The inquiry is too long.'});
    let input;
    try {
      const raw=await request.text();
      if(new TextEncoder().encode(raw).length>MAX_BODY)return response(413,{ok:false,message:'The inquiry is too long.'});
      input=JSON.parse(raw);
      if(!input||typeof input!=='object'||Array.isArray(input))return invalid('Please complete the inquiry form.');
    }catch{return invalid('Please complete the inquiry form.');}
    if(typeof input.website==='string'&&input.website.trim())return response(200,{ok:true});
    let name,company,email,category,inventory;
    try {
      name=field(input,'name',100,true);
      company=field(input,'company',150);
      email=field(input,'email',254,true);
      category=field(input,'category',100,true);
      inventory=field(input,'inventory',4000,true);
      if(!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)||!categories.has(category)||/[\r\n]/.test(name+company))throw new Error('Invalid field');
    }catch{return invalid('Please check your name, email, product category and inventory details.');}
    const apiKey=process.env.RESEND_API_KEY;
    if(!apiKey){console.error('Inquiry mail API key unavailable');return response(503,{ok:false,message:'Email delivery is temporarily unavailable.'});}
    const ip=request.headers.get('x-vercel-forwarded-for')||request.headers.get('x-forwarded-for');
    if(rateLimited(ip))return response(429,{ok:false,message:'Too many inquiries. Please wait a minute.'});
    const text=['New inventory inquiry via NextUp Wholesale','','Name: '+name,'Company: '+(company||'Not provided'),'Email: '+email,'Product category: '+category,'','Inventory details:',inventory].join('\n');
    // The same payload retried within Resend's idempotency window will not send twice.
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    const idempotencyKey='nextup-inquiry/'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    try {
      const result=await fetch('https://api.resend.com/emails',{
        method:'POST',
        headers:{'Authorization':'Bearer '+apiKey,'Content-Type':'application/json','Idempotency-Key':idempotencyKey},
        body:JSON.stringify({from:'NextUp Solutions <inquiries@mail.nextupwholesale.com>',to:['nextupllc029@gmail.com'],reply_to:email,subject:'New inventory inquiry | NextUp Solutions',text}),
        signal:AbortSignal.timeout(12000)
      });
      if(!result.ok){console.error('Resend rejected inquiry',result.status);return response(502,{ok:false,message:'Email delivery is temporarily unavailable.'});}
      const accepted=await result.json();
      if(!accepted.id){console.error('Resend response did not contain an email ID');return response(502,{ok:false,message:'Email delivery is temporarily unavailable.'});}
      return response(200,{ok:true});
    }catch(error){console.error('Inquiry send failed',error?.name||'Error');return response(502,{ok:false,message:'Email delivery is temporarily unavailable.'});}
  }
};
