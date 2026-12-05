// tssrp6a 3.0.0, midonet/tssrp6a@ec90b271, Apache-2.0. See tssrp6a-LICENSE.
var __require = /* @__PURE__ */ ((x) => typeof require !== "undefined" ? require : typeof Proxy !== "undefined" ? new Proxy(x, {
  get: (a, b) => (typeof require !== "undefined" ? require : a)[b]
}) : x)(function(x) {
  if (typeof require !== "undefined") return require.apply(this, arguments);
  throw Error('Dynamic require of "' + x + '" is not supported');
});

// tssrp6a/src/cross-env-crypto.ts
var crossEnvCrypto;
try {
  const webcrypto = typeof window !== "undefined" && window.crypto || // eslint-disable-next-line @typescript-eslint/no-var-requires
  __require("crypto").webcrypto;
  if (webcrypto) {
    if (!webcrypto.subtle) {
      throw new Error(
        "Crypto.Subtle is undefined. Make sure you are using HTTPS in a compatible browser."
      );
    }
    const digestFunctionToHashFunction = (algorithm) => (data) => webcrypto.subtle.digest(algorithm, data);
    crossEnvCrypto = {
      randomBytes: webcrypto.getRandomValues.bind(webcrypto),
      hashFunctions: {
        SHA1: digestFunctionToHashFunction("SHA-1"),
        SHA256: digestFunctionToHashFunction("SHA-256"),
        SHA384: digestFunctionToHashFunction("SHA-384"),
        SHA512: digestFunctionToHashFunction("SHA-512")
      }
    };
  } else {
    const nodeCrypto = __require("crypto");
    const nodeCreateHashToHashFunction = (algorithm) => (data) => nodeCrypto.createHash(algorithm).update(data).digest().buffer;
    crossEnvCrypto = {
      randomBytes: nodeCrypto.randomFillSync,
      hashFunctions: {
        SHA1: nodeCreateHashToHashFunction("sha1"),
        SHA256: nodeCreateHashToHashFunction("sha256"),
        SHA384: nodeCreateHashToHashFunction("sha384"),
        SHA512: nodeCreateHashToHashFunction("sha512")
      }
    };
  }
} catch (e) {
  console.error(e);
  throw new Error(
    "No suitable crypto library was found. You may need a polyfill."
  );
}

// tssrp6a/src/parameters.ts
var SRPParameters = class _SRPParameters {
  constructor(primeGroup = _SRPParameters.PrimeGroup[2048], H = _SRPParameters.H.SHA512) {
    this.primeGroup = primeGroup;
    this.H = H;
    this.NBits = this.primeGroup.N.toString(2).length;
    if (!H) {
      throw new Error("Hash function required");
    }
  }
  static PrimeGroup;
  static H;
  NBits;
};
SRPParameters.PrimeGroup = {
  256: {
    N: BigInt(
      "125617018995153554710546479714086468244499594888726646874671447258204721048803"
    ),
    g: BigInt(2)
  },
  512: {
    N: BigInt(
      "11144252439149533417835749556168991736939157778924947037200268358613863350040339017097790259154750906072491181606044774215413467851989724116331597513345603"
    ),
    g: BigInt(2)
  },
  768: {
    N: BigInt(
      "1087179135105457859072065649059069760280540086975817629066444682366896187793570736574549981488868217843627094867924800342887096064844227836735667168319981288765377499806385489913341488724152562880918438701129530606139552645689583147"
    ),
    g: BigInt(2)
  },
  1024: {
    N: BigInt(
      "167609434410335061345139523764350090260135525329813904557420930309800865859473551531551523800013916573891864789934747039010546328480848979516637673776605610374669426214776197828492691384519453218253702788022233205683635831626913357154941914129985489522629902540768368409482248290641036967659389658897350067939"
    ),
    g: BigInt(2)
  },
  1536: {
    N: BigInt(
      "1486998185923128292816507353619409521152457662596380074614818966810244974827752411420380336514078832314731499938313197533147998565301020797040787428051479639316928015998415709101293902971072960487527411068082311763171549170528008620813391411445907584912865222076100726050255271567749213905330659264908657221124284665444825474741087704974475795505492821585749417639344967192301749033325359286273431675492866492416941152646940908101472416714421046022696100064262587"
    ),
    g: BigInt(2)
  },
  2048: {
    N: BigInt(
      "21766174458617435773191008891802753781907668374255538511144643224689886235383840957210909013086056401571399717235807266581649606472148410291413364152197364477180887395655483738115072677402235101762521901569820740293149529620419333266262073471054548368736039519702486226506248861060256971802984953561121442680157668000761429988222457090413873973970171927093992114751765168063614761119615476233422096442783117971236371647333871414335895773474667308967050807005509320424799678417036867928316761272274230314067548291133582479583061439577559347101961771406173684378522703483495337037655006751328447510550299250924469288819"
    ),
    g: BigInt(2)
  }
};
SRPParameters.H = {
  SHA1: crossEnvCrypto.hashFunctions.SHA1,
  SHA256: crossEnvCrypto.hashFunctions.SHA256,
  SHA384: crossEnvCrypto.hashFunctions.SHA384,
  SHA512: crossEnvCrypto.hashFunctions.SHA512
};

// tssrp6a/src/utils.ts
var ZERO = BigInt(0);
var ONE = BigInt(1);
var TWO = BigInt(2);
var bigIntToArrayBuffer = (n) => {
  const hex = n.toString(16);
  const arrayBuffer = new ArrayBuffer(Math.ceil(hex.length / 2));
  const u8 = new Uint8Array(arrayBuffer);
  let offset = 0;
  if (hex.length % 2 !== 0) {
    u8[0] = parseInt(hex[0], 16);
    offset = 1;
  }
  for (let i = 0; i < arrayBuffer.byteLength; i++) {
    u8[i + offset] = parseInt(
      hex.slice(2 * i + offset, 2 * i + 2 + offset),
      16
    );
  }
  return arrayBuffer;
};
var arrayBufferToBigInt = (arrayBuffer) => {
  const hex = [];
  new Uint8Array(arrayBuffer).forEach((i) => {
    hex.push(("0" + i.toString(16)).slice(-2));
  });
  return BigInt(`0x${hex.join("")}`);
};
function stringToArrayBuffer(str) {
  return new TextEncoder().encode(str).buffer;
}
var padStartArrayBuffer = (arrayBuffer, targetLength) => {
  const u8 = new Uint8Array(arrayBuffer);
  if (u8.length < targetLength) {
    const tmp = new Uint8Array(targetLength);
    tmp.fill(0, 0, targetLength - u8.length);
    tmp.set(u8, targetLength - u8.length);
    return tmp;
  }
  return u8;
};
function hash(parameters, ...arrays) {
  const length = arrays.reduce((p, c) => p + c.byteLength, 0);
  const target = new Uint8Array(length);
  for (let offset = 0, i = 0; i < arrays.length; i++) {
    target.set(new Uint8Array(arrays[i]), offset);
    offset += arrays[i].byteLength;
  }
  return parameters.H(target);
}
function hashPadded(parameters, targetLen, ...arrays) {
  const arraysPadded = arrays.map(
    (arrayBuffer) => padStartArrayBuffer(arrayBuffer, targetLen)
  );
  return hash(parameters, ...arraysPadded);
}
function generateRandomBigInt(numBytes = 16) {
  return arrayBufferToBigInt(generateRandom(numBytes));
}
async function createVerifier(routines, I, s, P) {
  if (!I || !I.trim()) {
    throw new Error("Identity (I) must not be null or empty.");
  }
  if (!s) {
    throw new Error("Salt (s) must not be null.");
  }
  if (!P) {
    throw new Error("Password (P) must not be null");
  }
  const x = await routines.computeX(I, s, P);
  return routines.computeVerifier(x);
}
async function createVerifierAndSalt(routines, I, P, sBytes) {
  const s = await routines.generateRandomSalt(sBytes);
  return {
    s,
    v: await createVerifier(routines, I, s, P)
  };
}
var hashBitCount = async (parameters) => (await hash(parameters, bigIntToArrayBuffer(BigInt(1)))).byteLength * 8;
function modPow(x, pow, mod) {
  if (x < ZERO) {
    throw new Error("Invalid base: " + x.toString());
  }
  if (pow < ZERO) {
    throw new Error("Invalid power: " + pow.toString());
  }
  if (mod < ONE) {
    throw new Error("Invalid modulo: " + mod.toString());
  }
  let result = ONE;
  while (pow > ZERO) {
    if (pow % TWO == ONE) {
      result = x * result % mod;
      pow -= ONE;
    } else {
      x = x * x % mod;
      pow /= TWO;
    }
  }
  return result;
}
var generateRandom = (numBytes) => {
  const u8 = new Uint8Array(numBytes);
  crossEnvCrypto.randomBytes(u8);
  return u8.buffer;
};

// tssrp6a/src/routines.ts
var SRPRoutines = class {
  constructor(parameters) {
    this.parameters = parameters;
  }
  hash(...as) {
    return hash(this.parameters, ...as);
  }
  hashPadded(...as) {
    const targetLength = Math.trunc((this.parameters.NBits + 7) / 8);
    return hashPadded(this.parameters, targetLength, ...as);
  }
  async computeK() {
    return arrayBufferToBigInt(
      await this.hashPadded(
        bigIntToArrayBuffer(this.parameters.primeGroup.N),
        bigIntToArrayBuffer(this.parameters.primeGroup.g)
      )
    );
  }
  async generateRandomSalt(numBytes) {
    const HBits = await hashBitCount(this.parameters);
    const saltBytes = numBytes || 2 * HBits / 8;
    return generateRandomBigInt(saltBytes);
  }
  async computeX(I, s, P) {
    return arrayBufferToBigInt(
      await this.hash(
        bigIntToArrayBuffer(s),
        await this.computeIdentityHash(I, P)
      )
    );
  }
  async computeXStep2(s, identityHash) {
    return arrayBufferToBigInt(
      await this.hash(bigIntToArrayBuffer(s), identityHash)
    );
  }
  async computeIdentityHash(_, P) {
    return await this.hash(stringToArrayBuffer(P));
  }
  computeVerifier(x) {
    return modPow(
      this.parameters.primeGroup.g,
      x,
      this.parameters.primeGroup.N
    );
  }
  generatePrivateValue() {
    const numBits = Math.max(256, this.parameters.NBits);
    let bi;
    do {
      bi = generateRandomBigInt(numBits / 8) % this.parameters.primeGroup.N;
    } while (bi === BigInt(0));
    return bi;
  }
  computeClientPublicValue(a) {
    return modPow(
      this.parameters.primeGroup.g,
      a,
      this.parameters.primeGroup.N
    );
  }
  isValidPublicValue(value) {
    return value % this.parameters.primeGroup.N !== BigInt(0);
  }
  async computeU(A, B) {
    return arrayBufferToBigInt(
      await this.hashPadded(bigIntToArrayBuffer(A), bigIntToArrayBuffer(B))
    );
  }
  async computeClientEvidence(_I, _s, A, B, S) {
    return arrayBufferToBigInt(
      await this.hash(
        bigIntToArrayBuffer(A),
        bigIntToArrayBuffer(B),
        bigIntToArrayBuffer(S)
      )
    );
  }
  async computeServerEvidence(A, M1, S) {
    return arrayBufferToBigInt(
      await this.hash(
        bigIntToArrayBuffer(A),
        bigIntToArrayBuffer(M1),
        bigIntToArrayBuffer(S)
      )
    );
  }
  computeClientSessionKey(k, x, u, a, B) {
    const N = this.parameters.primeGroup.N;
    const exp = u * x + a;
    const tmp = modPow(this.parameters.primeGroup.g, x, N) * k % N;
    return modPow(B + N - tmp, exp, N);
  }
};

// tssrp6a/src/session-client.ts
var SRPClientSession = class {
  constructor(routines) {
    this.routines = routines;
  }
  async step1(userId, userPassword) {
    if (!userId || !userId.trim()) {
      throw new Error("User identity must not be null nor empty");
    }
    if (!userPassword) {
      throw new Error("User password must not be null");
    }
    const IH = await this.routines.computeIdentityHash(userId, userPassword);
    return new SRPClientSessionStep1(this.routines, userId, IH);
  }
};
var SRPClientSessionStep1 = class _SRPClientSessionStep1 {
  constructor(routines, I, IH) {
    this.routines = routines;
    this.I = I;
    this.IH = IH;
  }
  async step2(salt, B) {
    if (!salt) {
      throw new Error("Salt (s) must not be null");
    }
    if (!B) {
      throw new Error("Public server value (B) must not be null");
    }
    const x = await this.routines.computeXStep2(salt, this.IH);
    const a = this.routines.generatePrivateValue();
    const A = this.routines.computeClientPublicValue(a);
    const k = await this.routines.computeK();
    const u = await this.routines.computeU(A, B);
    const S = this.routines.computeClientSessionKey(k, x, u, a, B);
    const M1 = await this.routines.computeClientEvidence(this.I, salt, A, B, S);
    return new SRPClientSessionStep2(this.routines, A, M1, S);
  }
  toJSON() {
    return { I: this.I, IH: Array.from(new Uint8Array(this.IH)) };
  }
  static fromState(routines, state) {
    return new _SRPClientSessionStep1(
      routines,
      state.I,
      new Uint8Array(state.IH).buffer
    );
  }
};
var SRPClientSessionStep2 = class _SRPClientSessionStep2 {
  constructor(routines, A, M1, S) {
    this.routines = routines;
    this.A = A;
    this.M1 = M1;
    this.S = S;
  }
  async step3(M2) {
    if (!M2) {
      throw new Error("Server evidence (M2) must not be null");
    }
    const computedM2 = await this.routines.computeServerEvidence(
      this.A,
      this.M1,
      this.S
    );
    if (computedM2 !== M2) {
      throw new Error("Bad server credentials");
    }
  }
  toJSON() {
    return {
      A: this.A.toString(16),
      M1: this.M1.toString(16),
      S: this.S.toString(16)
    };
  }
  static fromState(routines, state) {
    return new _SRPClientSessionStep2(
      routines,
      BigInt("0x" + state.A),
      BigInt("0x" + state.M1),
      BigInt("0x" + state.S)
    );
  }
};

// tssrp6a/src/session-server.ts
var SRPServerSession = class {
  constructor(routines) {
    this.routines = routines;
  }
  async step1(identifier, salt, verifier) {
    const b = this.routines.generatePrivateValue();
    const k = await this.routines.computeK();
    const B = computeServerPublicValue(
      this.routines.parameters,
      k,
      verifier,
      b
    );
    return new SRPServerSessionStep1(
      this.routines,
      identifier,
      salt,
      verifier,
      b,
      B
    );
  }
};
var SRPServerSessionStep1 = class _SRPServerSessionStep1 {
  constructor(routines, identifier, salt, verifier, b, B) {
    this.routines = routines;
    this.identifier = identifier;
    this.salt = salt;
    this.verifier = verifier;
    this.b = b;
    this.B = B;
  }
  /**
   * Compute the session key "S" without computing or checking client evidence
   */
  async sessionKey(A) {
    if (A === null) {
      throw new Error("Client public value (A) must not be null");
    }
    if (!this.routines.isValidPublicValue(A)) {
      throw new Error(`Invalid Client public value (A): ${A.toString(16)}`);
    }
    const u = await this.routines.computeU(A, this.B);
    const S = computeServerSessionKey(
      this.routines.parameters.primeGroup.N,
      this.verifier,
      u,
      A,
      this.b
    );
    return S;
  }
  async step2(A, M1) {
    if (!M1) {
      throw new Error("Client evidence (M1) must not be null");
    }
    const S = await this.sessionKey(A);
    const computedM1 = await this.routines.computeClientEvidence(
      this.identifier,
      this.salt,
      A,
      this.B,
      S
    );
    if (computedM1 !== M1) {
      throw new Error("Bad client credentials");
    }
    const M2 = this.routines.computeServerEvidence(A, M1, S);
    return M2;
  }
  toJSON() {
    return {
      identifier: this.identifier,
      salt: this.salt.toString(16),
      verifier: this.verifier.toString(16),
      b: this.b.toString(16),
      B: this.B.toString(16)
    };
  }
  static fromState(routines, state) {
    return new _SRPServerSessionStep1(
      routines,
      state.identifier,
      BigInt("0x" + state.salt),
      BigInt("0x" + state.verifier),
      BigInt("0x" + state.b),
      BigInt("0x" + state.B)
    );
  }
};
var computeServerPublicValue = (parameters, k, v, b) => {
  return (modPow(parameters.primeGroup.g, b, parameters.primeGroup.N) + v * k) % parameters.primeGroup.N;
};
var computeServerSessionKey = (N, v, u, A, b) => {
  return modPow(modPow(v, u, N) * A, b, N);
};
export {
  SRPClientSession,
  SRPClientSessionStep1,
  SRPClientSessionStep2,
  SRPParameters,
  SRPRoutines,
  SRPServerSession,
  SRPServerSessionStep1,
  arrayBufferToBigInt,
  bigIntToArrayBuffer,
  createVerifierAndSalt,
  generateRandomBigInt
};
