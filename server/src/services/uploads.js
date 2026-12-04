import multer from 'multer';
import { v2 as cloudinary } from 'cloudinary';
import { env, integrations } from '../config/env.js';
import { badRequest, HttpError } from '../lib/errors.js';

if (integrations.cloudinary) {
  cloudinary.config({ cloud_name: env.cloudinary.cloudName, api_key: env.cloudinary.apiKey, api_secret: env.cloudinary.apiSecret, secure: true });
}

const ALLOWED = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/avif'],
  video: ['video/mp4', 'video/webm', 'video/quicktime'],
};

// Files are held in memory (never written to disk) and type/size checked before upload.
export const uploader = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 1 },
  fileFilter: (_req, file, cb) => {
    const ok = [...ALLOWED.image, ...ALLOWED.video].includes(file.mimetype);
    cb(ok ? null : badRequest(`Unsupported file type ${file.mimetype}`), ok);
  },
});

export async function uploadToCloudinary(file, { folder, kind }) {
  if (!integrations.cloudinary) throw new HttpError(503, 'File uploads are not configured (set CLOUDINARY_* env vars). You can paste an image/video URL instead.', 'UPLOADS_DISABLED');
  const isVideo = ALLOWED.video.includes(file.mimetype);
  if (kind === 'image' && isVideo) throw badRequest('Expected an image');
  if (!isVideo && file.size > 8 * 1024 * 1024) throw badRequest('Images must be under 8 MB');
  const result = await new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: `fitcore/${folder}`,
        resource_type: isVideo ? 'video' : 'image',
        // Automatic format + quality keeps images small; videos are transcoded by Cloudinary.
        transformation: isVideo ? [{ quality: 'auto', width: 1280, crop: 'limit' }] : [{ quality: 'auto', fetch_format: 'auto', width: 1600, crop: 'limit' }],
      },
      (err, res) => (err ? reject(err) : resolve(res)),
    );
    stream.end(file.buffer);
  });
  return { url: result.secure_url, publicId: result.public_id, type: isVideo ? 'video' : 'image', width: result.width, height: result.height };
}
