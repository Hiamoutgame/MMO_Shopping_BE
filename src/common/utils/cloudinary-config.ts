export interface CloudinaryCredentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

export interface CloudinaryEnv {
  CLOUDINARY_URL?: string;
  CLOUDINARY_CLOUD_NAME?: string;
  CLOUDINARY_API_KEY?: string;
  CLOUDINARY_API_SECRET?: string;
}

/**
 * Reads Cloudinary credentials from `CLOUDINARY_URL`
 * (`cloudinary://<api_key>:<api_secret>@<cloud_name>`, the format Cloudinary's
 * dashboard gives) and lets `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET`
 * override each part. Returns null when any part is still missing.
 * Throws when `CLOUDINARY_URL` is set but is not a cloudinary:// URL.
 */
export function resolveCloudinaryCredentials(
  env: CloudinaryEnv,
): CloudinaryCredentials | null {
  const fromUrl = parseCloudinaryUrl(env.CLOUDINARY_URL);
  const cloudName = env.CLOUDINARY_CLOUD_NAME?.trim() || fromUrl.cloudName;
  const apiKey = env.CLOUDINARY_API_KEY?.trim() || fromUrl.apiKey;
  const apiSecret = env.CLOUDINARY_API_SECRET?.trim() || fromUrl.apiSecret;
  if (!cloudName || !apiKey || !apiSecret) {
    return null;
  }
  return { cloudName, apiKey, apiSecret };
}

function parseCloudinaryUrl(
  raw: string | undefined,
): Partial<CloudinaryCredentials> {
  const value = raw?.trim();
  if (!value) {
    return {};
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(
      'CLOUDINARY_URL must look like cloudinary://<api_key>:<api_secret>@<cloud_name>',
    );
  }
  if (url.protocol !== 'cloudinary:') {
    throw new Error(
      'CLOUDINARY_URL must look like cloudinary://<api_key>:<api_secret>@<cloud_name>',
    );
  }
  return {
    cloudName: url.hostname || undefined,
    apiKey: decodeURIComponent(url.username) || undefined,
    apiSecret: decodeURIComponent(url.password) || undefined,
  };
}
