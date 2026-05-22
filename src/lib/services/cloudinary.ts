import { v2 as cloudinary } from 'cloudinary';

const CLOUDINARY_URL = process.env.CLOUDINARY_URL?.trim();
const CLOUDINARY_CLOUD_NAME = process.env.CLOUDINARY_CLOUD_NAME?.trim();
const CLOUDINARY_API_KEY = process.env.CLOUDINARY_API_KEY?.trim();
const CLOUDINARY_API_SECRET = process.env.CLOUDINARY_API_SECRET?.trim();

/** Cloudinary SDK often throws a plain object `{ message, http_code }`, not an `Error`. */
function cloudinaryErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error) {
    const m = (error as { message?: unknown }).message;
    if (typeof m === 'string' && m.trim()) return m;
  }
  if (typeof error === 'string') return error;
  return 'Unknown error';
}

if (!CLOUDINARY_URL && (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET)) {
  console.warn('⚠️  Cloudinary is not configured.');
  console.warn(
    '   Set CLOUDINARY_URL (paste from dashboard) or CLOUDINARY_CLOUD_NAME + CLOUDINARY_API_KEY + CLOUDINARY_API_SECRET.'
  );
}

// Prefer CLOUDINARY_URL so the cloud name cannot be overridden by a wrong CLOUDINARY_CLOUD_NAME.
if (CLOUDINARY_URL) {
  cloudinary.config(true);
  cloudinary.config({ secure: true });
} else {
  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true
  });
}

/** True when all three Cloudinary env vars are set (uploads will work). */
export function isCloudinaryConfigured(): boolean {
  if (CLOUDINARY_URL) return true;
  return Boolean(CLOUDINARY_CLOUD_NAME && CLOUDINARY_API_KEY && CLOUDINARY_API_SECRET);
}

export interface CloudinaryUploadResult {
  public_id: string;
  secure_url: string;
  url: string;
  format: string;
  resource_type: string;
  width?: number;
  height?: number;
  bytes: number;
  created_at: string;
}

export interface CloudinaryDeleteResult {
  result: string;
}

export interface UploadOptions {
  folder?: string;
  public_id?: string;
  resource_type?: 'image' | 'raw' | 'video' | 'auto';
  transformation?: object;
  tags?: string[];
}

/**
 * Cloudinary rejects many data: URLs when the MIME type includes parameters
 * (e.g. `audio/webm;codecs=opus` from MediaRecorder). Normalize to `type/subtype` only.
 */
export function normalizeDataUrlForCloudinary(dataUrl: string): string {
  if (!dataUrl.startsWith('data:') || !dataUrl.includes(';base64,')) {
    return dataUrl;
  }
  const base64Marker = ';base64,';
  const idx = dataUrl.indexOf(base64Marker);
  if (idx === -1) return dataUrl;
  const header = dataUrl.slice(0, idx);
  const payload = dataUrl.slice(idx + base64Marker.length);
  const afterData = header.slice('data:'.length);
  const mimeBase = afterData.split(';')[0]?.trim() || 'application/octet-stream';
  return `data:${mimeBase};base64,${payload}`;
}

export async function uploadFile(
  file: string | Buffer,
  options: UploadOptions = {}
): Promise<CloudinaryUploadResult> {
  try {
    if (!isCloudinaryConfigured()) {
      throw new Error(
        'Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in .env.local (see docs/ENVIRONMENT_VARIABLES.md).'
      );
    }

    const defaultOptions = {
      folder: options.folder || 'patient-documents',
      resource_type: options.resource_type || 'auto',
      ...options
    };

    let uploadResult;

    if (Buffer.isBuffer(file)) {
      const base64File = `data:application/octet-stream;base64,${file.toString('base64')}`;
      uploadResult = await cloudinary.uploader.upload(base64File, defaultOptions);
    } else {
      const safeFile = normalizeDataUrlForCloudinary(file);
      uploadResult = await cloudinary.uploader.upload(safeFile, defaultOptions);
    }

    return {
      public_id: uploadResult.public_id,
      secure_url: uploadResult.secure_url,
      url: uploadResult.url,
      format: uploadResult.format,
      resource_type: uploadResult.resource_type,
      width: uploadResult.width,
      height: uploadResult.height,
      bytes: uploadResult.bytes,
      created_at: uploadResult.created_at
    };
  } catch (error) {
    console.error('Cloudinary upload error:', error);
    let inner = cloudinaryErrorMessage(error);
    if (/invalid cloud_name/i.test(inner)) {
      inner += ` Set CLOUDINARY_CLOUD_NAME to the exact "Cloud name" from https://console.cloudinary.com (Dashboard), or paste the full CLOUDINARY_URL line from the dashboard into .env.local, then restart the dev server.`;
    }
    if (inner.includes('Cloudinary is not configured')) {
      throw new Error(inner);
    }
    throw new Error(`Failed to upload file to Cloudinary: ${inner}`);
  }
}

export async function uploadPatientDocument(
  file: string | Buffer,
  patientId: string,
  documentType: string
): Promise<CloudinaryUploadResult> {
  try {
    const folder = `patient-documents/${patientId}`;
    const tags = ['patient-document', documentType, patientId];
    
    return await uploadFile(file, {
      folder,
      tags,
      resource_type: 'auto'
    });
  } catch (error) {
    console.error('Patient document upload error:', error);
    throw error;
  }
}

export async function uploadPatientImage(
  file: string | Buffer,
  patientId: string
): Promise<CloudinaryUploadResult> {
  try {
    const folder = `patient-images/${patientId}`;
    const tags = ['patient-image', patientId];
    
    return await uploadFile(file, {
      folder,
      tags,
      resource_type: 'image',
      transformation: {
        width: 1000,
        height: 1000,
        crop: 'limit',
        quality: 'auto:good'
      }
    });
  } catch (error) {
    console.error('Patient image upload error:', error);
    throw error;
  }
}

export async function deleteFile(publicId: string): Promise<CloudinaryDeleteResult> {
  try {
    if (!isCloudinaryConfigured()) {
      throw new Error('Cloudinary is not configured. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.');
    }

    const result = await cloudinary.uploader.destroy(publicId);
    
    if (result.result !== 'ok' && result.result !== 'not found') {
      throw new Error(`Failed to delete file: ${result.result}`);
    }

    return { result: result.result };
  } catch (error) {
    console.error('Cloudinary delete error:', error);
    throw new Error(`Failed to delete file from Cloudinary: ${cloudinaryErrorMessage(error)}`);
  }
}

export async function deleteMultipleFiles(publicIds: string[]): Promise<{ deleted: string[]; errors: string[] }> {
  const deleted: string[] = [];
  const errors: string[] = [];

  for (const publicId of publicIds) {
    try {
      await deleteFile(publicId);
      deleted.push(publicId);
    } catch (error) {
      errors.push(publicId);
      console.error(`Failed to delete ${publicId}:`, error);
    }
  }

  return { deleted, errors };
}

export function getFileUrl(
  publicId: string,
  options: {
    transformation?: object;
    format?: string;
    secure?: boolean;
  } = {}
): string {
  try {
    const cfg = cloudinary.config() as { cloud_name?: string };
    if (!cfg?.cloud_name) {
      throw new Error('Cloudinary cloud name is not configured.');
    }

    const { transformation, format, secure = true } = options;

    return cloudinary.url(publicId, {
      transformation,
      format,
      secure
    });
  } catch (error) {
    console.error('Error generating Cloudinary URL:', error);
    throw new Error(
      `Failed to generate file URL: ${error instanceof Error ? error.message : 'Unknown error'}`
    );
  }
}

export function getOptimizedImageUrl(
  publicId: string,
  width?: number,
  height?: number
): string {
  return getFileUrl(publicId, {
    transformation: {
      width,
      height,
      crop: 'limit',
      quality: 'auto:best',
      fetch_format: 'auto'
    },
    secure: true
  });
}

export const cloudinaryService = {
  uploadFile,
  normalizeDataUrlForCloudinary,
  uploadPatientDocument,
  uploadPatientImage,
  deleteFile,
  deleteMultipleFiles,
  getFileUrl,
  getOptimizedImageUrl
};

export default cloudinaryService;
