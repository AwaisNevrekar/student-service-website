/** What `pg` needs to reach a database. Also used by the scripts, so it reads no environment itself. */
export interface Connection {
  connectionString: string;
  ssl?: { ca: string; rejectUnauthorized: true };
}

/**
 * With `ca`, the server must show a certificate that this one signed, for the name in the address. Without it, the
 * address decides (`sslmode`), and only certificates that everybody trusts pass.
 */
export function connectionTo(address: string, ca?: string): Connection {
  if (!ca) return { connectionString: address };
  const url = new URL(address);
  // The driver lets the address win over `ssl`, and `sslmode` there would drop our certificate.
  for (const name of [...url.searchParams.keys()]) if (name.startsWith("ssl")) url.searchParams.delete(name);
  return { connectionString: url.href, ssl: { ca, rejectUnauthorized: true } };
}
