const menu=document.querySelector('.menu'),nav=document.querySelector('#navigation');
menu.addEventListener('click',()=>{const open=nav.classList.toggle('open');menu.setAttribute('aria-expanded',String(open));});
nav.querySelectorAll('a').forEach(a=>a.addEventListener('click',()=>{nav.classList.remove('open');menu.setAttribute('aria-expanded','false');}));
document.addEventListener('keydown',e=>{if(e.key==='Escape'){nav.classList.remove('open');menu.setAttribute('aria-expanded','false');}});

const form=document.querySelector('#quote-form'),note=document.querySelector('#form-note'),copy=document.querySelector('#copy');
const submitButton=form.querySelector('button[type="submit"]');
let draft='',sending=false;
form.addEventListener('submit',async e=>{
  e.preventDefault();
  if(sending||!form.reportValidity())return;
  const data=Object.fromEntries(new FormData(form));
  draft=['Hello NextUp Solutions,','','I have inventory available for purchase.','','Name: '+data.name,'Company: '+(data.company||'Not provided'),'Email: '+data.email,'Category: '+data.category,'Inventory details: '+data.inventory,'','Thank you!'].join('\n');
  sending=true;submitButton.disabled=true;submitButton.textContent='Sending…';form.setAttribute('aria-busy','true');
  note.textContent='Sending your inquiry…';note.removeAttribute('data-state');copy.hidden=true;
  try{
    const response=await fetch('/api/inquiry',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data),signal:AbortSignal.timeout(20000)});
    const result=await response.json();
    if(!response.ok||result.ok!==true)throw new Error(typeof result.message==='string'?result.message:'Unable to send your inquiry right now.');
    form.reset();note.textContent='Thanks! Your inquiry has been sent. Our team will review your inventory and get back to you.';note.dataset.state='success';
  }catch(err){
    note.textContent=(err instanceof Error&&err.name!=='TimeoutError'&&err.message!=='Failed to fetch'?err.message:'We could not send the inquiry right now.')+' Please try again or copy your inquiry and email us directly.';note.dataset.state='error';copy.hidden=false;
  }finally{
    sending=false;submitButton.disabled=false;submitButton.textContent='Send inventory inquiry →';form.removeAttribute('aria-busy');
  }
});
copy.addEventListener('click',async()=>{try{await navigator.clipboard.writeText(draft);note.textContent='Inquiry copied. Paste it into an email to nextupllc029@gmail.com.';note.removeAttribute('data-state');}catch{note.textContent='Copy is unavailable. Email us directly using the address shown.';}});
document.querySelector('#year').textContent=new Date().getFullYear();
