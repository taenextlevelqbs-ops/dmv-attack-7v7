// Synthetic state only; no network clients or production credentials.
import { randomBytes } from 'node:crypto';
export function createFamilyFixture() {
  const email='fixture@example.invalid', birthdate='01012014';
  const firstId='22222222-2222-4222-8222-222222222222', secondId='22222222-2222-4222-8222-222222222223', outsiderId='22222222-2222-4222-8222-222222222224';
  const siblings=['Sam Example','Alex Example'], outsider='Other Example';
  const registrations=[{id:firstId,athlete_first_name:'Sam',athlete_last_name:'Example',parent_email:email,date_of_birth:'2014-01-01'},{id:secondId,athlete_first_name:'Alex',athlete_last_name:'Example',parent_email:email,date_of_birth:'2013-02-02'},{id:outsiderId,athlete_first_name:'Other',athlete_last_name:'Example',parent_email:'other@example.invalid',date_of_birth:'2014-03-03'}];
  const sent=[], requests=new Map(), jerseys=new Map(), confirmations=new Map(), tokens=new Map();
  let reject=false, password=null, passwordWrites=0, now=Date.now();
  const expiredToken='e'.repeat(64); tokens.set(expiredToken,{email,expires:now-1});
  const key=(email,bucket)=>JSON.stringify([email,bucket]);
  return {email,birthdate,firstId,secondId,outsiderId,siblings,outsider,registrations,sent,requests,jerseys,confirmations,expiredToken,
    get passwordWrites(){return passwordWrites},
    rejectNextEmail(){reject=true}, advance(ms){now+=ms},
    reserve(email,bucket){const k=key(email,bucket);if(requests.has(k))return false;requests.set(k,true);return true},
    release(email,bucket){return requests.delete(key(email,bucket))},
    generate(email){const token=randomBytes(32).toString('hex');tokens.set(token,{email,expires:now+600000});return token},
    deliver(email,token){if(!email.endsWith('@example.invalid')||tokens.get(token)?.email!==email)throw Error('Non-fixture email or token');sent.push({email,token});const status=reject?422:200;reject=false;return status},
    verify(token){const row=tokens.get(token);if(!row||row.used||row.expires<=now)return null;row.used=true;return row.email},
    updatePassword(value){password=value;passwordWrites++}, login(emailValue,value){return emailValue===email&&password!==null&&value===password},
    saveUniform(id,choices,size){if(!registrations.some(r=>r.id===id)||jerseys.get(id)?.final_number!=null||choices.length!==3||new Set(choices).size!==3||choices.some(n=>!Number.isInteger(n)||n<0||n>99)||!['YXS','YS','YM','YL','YXL','AS','AM','AL','AXL','A2XL','A3XL','A4XL'].includes(size))return false;jerseys.set(id,{registration_id:id,choices:[...choices],jersey_size:size,final_number:null,updated_at:new Date(now).toISOString()});return true}
  };
}
