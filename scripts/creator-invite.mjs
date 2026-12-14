import {randomBytes,createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {createInterface} from 'node:readline/promises';

export function issue(site,host,address){
 const email=address.trim().toLowerCase();
 if(!/^[a-zA-Z0-9_-]{1,128}$/.test(site)||site==='site-default'||
    !/^[a-z0-9.-]+$/.test(host)||!host.includes('.')||new URL('https://'+host).hostname!==host||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw Error('Érvénytelen meghívási adatok');
 const code=randomBytes(32).toString('base64url');
 const expiry=Math.floor(Date.now()/1000)+86400;
 const digest=createHash('sha256').update(JSON.stringify([site,host,email,expiry,code])).digest('hex');
 return {code,config:[site,host,expiry,digest].join(':'),expiry};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 if(!process.stdin.isTTY||!process.stdout.isTTY)throw Error('Csak interaktív terminálban használható.');
 const prompt=createInterface({input:process.stdin,output:process.stdout});
 try{
  const site=await prompt.question('Új webhely azonosítója: ');
  const host=await prompt.question('Ellenőrzött gépnév: ');
  const invite=issue(site,host,await prompt.question('Meghívott e-mail-címe: '));
  console.log('CREATOR_INVITE =',invite.config);
  console.log('Meghívott részére: https://'+host+'/admin/creator-invite');
  console.log('Egyszeri kód:',invite.code,'Lejárat:',new Date(invite.expiry*1000).toISOString());
 }finally{prompt.close()}
}
