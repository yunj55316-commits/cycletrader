// Uploads go straight from the browser to Pinata. The JWT is kept in memory only.
const API = "https://api.pinata.cloud";

async function send(path: string, jwt: string, init: RequestInit): Promise<string> {
  const res = await fetch(API + path, { ...init, headers: { ...init.headers, Authorization: `Bearer ${jwt}` } });
  if (!res.ok) {
    if (res.status === 401 || res.status === 403) throw new Error("Pinata rejected the JWT (needs pinFileToIPFS and pinJSONToIPFS access).");
    throw new Error(`Pinata upload failed (${res.status}): ${(await res.text()).slice(0, 120)}`);
  }
  return ((await res.json()) as { IpfsHash: string }).IpfsHash;
}

export async function testJwt(jwt: string) {
  const res = await fetch(`${API}/data/testAuthentication`, { headers: { Authorization: `Bearer ${jwt}` } });
  if (!res.ok) throw new Error(`Pinata rejected the JWT (${res.status}).`);
}

export function pinFile(jwt: string, file: File) {
  const form = new FormData();
  form.append("file", file, file.name);
  return send("/pinning/pinFileToIPFS", jwt, { method: "POST", body: form });
}

export function pinJson(jwt: string, name: string, content: unknown) {
  return send("/pinning/pinJSONToIPFS", jwt, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ pinataContent: content, pinataMetadata: { name } }),
  });
}
