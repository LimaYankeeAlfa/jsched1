import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.window={crypto:globalThis.crypto};
const {normalizeCode,newPairCode,shortAuth}=await import('../manual-auth.js');
test('manual input uses all ASCII letters and digits',()=>{
 for(const char of 'abcdefghijklmnopqrstuvwxyz0123456789')assert.equal(normalizeCode(char.repeat(4)),char.toUpperCase().repeat(4));
 for(const invalid of ['123','12345','A-B1','KABC'])assert.throws(()=>normalizeCode(invalid));
 for(let i=0;i<200;i++)assert.match(newPairCode(),/^[0-9A-Z]{4}$/);
});
test('only matching codes on the same channel authenticate',async()=>{
 for(const [pin,binding,good] of [['k7mp','test-channel',true],['k7m0','test-channel',false],['K7MP','other-channel',false]]){
  const host=await shortAuth(true,'K7MP','test-channel');
  const phone=await shortAuth(false,pin,binding);
  const response=await phone.answer(host.challenge);
  if(good)await phone.verify(await host.verify(response));
  else await assert.rejects(host.verify(response));
 }
});
