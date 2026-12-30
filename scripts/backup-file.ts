import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from "node:crypto";
import { createReadStream } from "node:fs";
import { open, rename, rm, stat } from "node:fs/promises";
import { createInterface } from "node:readline";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createGunzip, createGzip } from "node:zlib";

/**
 * One backup in one file: lines of JSON, packed with gzip, then encrypted with AES-256-GCM. The file starts with
 * MAGIC, a salt and an IV, and ends with the tag that proves nothing was changed or cut off.
 */

const MAGIC = Buffer.from("DUEBKP1\n");
const SALT = 16;
const IV = 12;
const TAG = 16;
const HEAD = MAGIC.length + SALT + IV;

const keyFrom = (secret: string, salt: Buffer): Buffer => {
  if (secret.length < 32) throw new Error("BACKUP_KEY must have at least 32 characters.");
  return Buffer.from(hkdfSync("sha256", secret, salt, "backup file", 32));
};

/** Writes next to the file and moves it into place when complete, so a half backup never looks like one. */
export async function writeBackup(file: string, secret: string, lines: AsyncIterable<string>): Promise<void> {
  const [salt, iv] = [randomBytes(SALT), randomBytes(IV)];
  const cipher = createCipheriv("aes-256-gcm", keyFrom(secret, salt), iv);
  const unfinished = `${file}.unfinished`;
  const handle = await open(unfinished, "wx", 0o600);
  try {
    await handle.write(Buffer.concat([MAGIC, salt, iv]));
    const text = async function* () {
      for await (const line of lines) yield `${line}\n`;
    };
    await pipeline(Readable.from(text()), createGzip(), cipher, async (packed: AsyncIterable<Buffer>) => {
      for await (const chunk of packed) await handle.write(chunk);
    });
    await handle.write(cipher.getAuthTag());
    await handle.sync();
    await handle.close();
    await rename(unfinished, file);
  } catch (error) {
    await handle.close().catch(() => undefined);
    await rm(unfinished, { force: true });
    throw error;
  }
}

/**
 * The lines of a backup. It throws at the end when the key is wrong or the file was changed, so do not keep
 * anything you did with the lines before the last one has arrived.
 */
export async function* readBackup(file: string, secret: string): AsyncGenerator<string> {
  const { size } = await stat(file);
  const head = Buffer.alloc(HEAD);
  const tag = Buffer.alloc(TAG);
  const handle = await open(file, "r");
  try {
    if (size < HEAD + TAG) throw new Error("This is not a backup file, or it was cut off.");
    await handle.read(head, 0, HEAD, 0);
    await handle.read(tag, 0, TAG, size - TAG);
  } finally {
    await handle.close();
  }
  if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("This is not a backup file.");

  const salt = head.subarray(MAGIC.length, MAGIC.length + SALT);
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(secret, salt), head.subarray(MAGIC.length + SALT));
  decipher.setAuthTag(tag);
  const unpacked = createGunzip();
  let failed: unknown;
  const done = pipeline(createReadStream(file, { start: HEAD, end: size - TAG - 1 }), decipher, unpacked).catch((error: unknown) => {
    failed = error;
  });
  try {
    for await (const line of createInterface({ input: unpacked, crlfDelay: Infinity })) yield line;
  } catch (error) {
    failed ??= error;
  }
  await done;
  if (failed) throw new Error("The backup cannot be read: the key is wrong, or the file is damaged.", { cause: failed });
}
