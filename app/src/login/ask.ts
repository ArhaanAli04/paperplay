import { refused, token } from "./session.ts";

/** What a server of ours says, asked with a token of whoever is signed in. Nothing, if there's no answer or nobody is signed in. */
export async function ask(address: string, how: RequestInit = {}): Promise<Response | undefined> {
  for (const last of [false, true]) {
    const key = await token();
    if (!key) return undefined;
    const headers = new Headers(how.headers);
    headers.set("Authorization", `Bearer ${key}`);
    const answer = await fetch(address, { ...how, headers }).catch(() => undefined);
    // A token can end while it's on its way
    if (answer?.status !== 401 || last) return answer;
    await refused();
  }
  return undefined;
}
