/**
 * Safe JSON POST helper that gracefully handles non-JSON proxy/gateway error pages
 * (such as HTTP 502/503/504 timeouts or 413 payload-too-large HTML responses).
 */
export async function postJson<T = any>(url: string, body: unknown): Promise<T> {
  const resp = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify(body),
  });

  const rawText = await resp.text();
  let parsed: any = null;

  if (rawText) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!resp.ok) {
    if (parsed && typeof parsed.error === 'string' && parsed.error.trim()) {
      throw new Error(parsed.error);
    }
    if (resp.status === 413) {
      throw new Error(
        'The attached evidence or PDF exceeded the upload size limit. Try a smaller photo, shorter clip, or fewer attached PDFs.'
      );
    }
    if (resp.status === 502 || resp.status === 503 || resp.status === 504) {
      throw new Error(
        `The inspection server timed out or restarted temporarily (HTTP ${resp.status}). Please tap Run Audit again.`
      );
    }
    throw new Error(
      `Server returned an unexpected response (HTTP ${resp.status}). Please retry in a moment.`
    );
  }

  if (parsed === null) {
    throw new Error(
      'The server returned an unreadable non-JSON response. Please refresh the page and retry.'
    );
  }

  return parsed as T;
}
