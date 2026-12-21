import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";

const N = 2 ** 17;
const r = 8;
const p = 1;
const parameters = `scrypt$N=${N},r=${r},p=${p}`;

function derive(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, 64, { N, r, p, maxmem: 256 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error);
      else resolve(key);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derive(password, salt);
  return [parameters, salt.toString("hex"), key.toString("hex")].join("$");
}

export async function verifyPassword(password: string, encoded: string) {
  const [algorithm, options, salt, hash, extra] = encoded.split("$");
  if (
    `${algorithm}$${options}` !== parameters ||
    extra !== undefined ||
    !/^[a-f0-9]{32}$/.test(salt) ||
    !/^[a-f0-9]{128}$/.test(hash)
  ) return false;

  const actual = await derive(password, Buffer.from(salt, "hex"));
  return timingSafeEqual(actual, Buffer.from(hash, "hex"));
}
