import {SRPClientSession, SRPServerSession, SRPParameters, SRPRoutines, createVerifierAndSalt} from './vendor/tssrp6a.js';

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const routines = new SRPRoutines(new SRPParameters());
export function newPairCode() {
  let result = '';
  while (result.length < 4) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte < 252) result += alphabet[byte % 36];
  }
  return result;
}
export function normalizeCode(input) {
  const trimmed = input.trim();
  if (!/^[a-zA-Z0-9]{4}$/.test(trimmed)) throw Error('Enter four letters or digits.');
  return trimmed.toUpperCase();
}
function number(hex) {
  if (typeof hex !== 'string' || !/^[0-9a-f]{1,512}$/.test(hex)) throw Error('Invalid pairing proof.');
  return BigInt('0x' + hex);
}
// Include the full ordered DTLS certificate fingerprints in the SRP credential.
// A relay terminating either encrypted channel will derive a different credential.
export async function shortAuth(host, code, binding) {
  const id = 'JSCHED manual v1';
  const secret = normalizeCode(code) + ':' + binding;
  if (host) {
    const {s,v} = await createVerifierAndSalt(routines, id, secret);
    const session = await new SRPServerSession(routines).step1(id,s,v);
    return {
      challenge: {kind:'challenge', salt:s.toString(16), public:session.B.toString(16)},
      async verify(msg) {
        const proof = await session.step2(number(msg.public),number(msg.proof));
        return {kind:'confirmed', proof:proof.toString(16)};
      }
    };
  }
  const session = await new SRPClientSession(routines).step1(id,secret);
  let response;
  return {
    async answer(msg) {
      response = await session.step2(number(msg.salt),number(msg.public));
      return {kind:'response',public:response.A.toString(16),proof:response.M1.toString(16)};
    },
    async verify(msg) { await response.step3(number(msg.proof)); }
  };
}
