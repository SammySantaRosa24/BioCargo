import path from 'node:path';
import { fileURLToPath } from 'node:url';

const DEFAULT_PRIVATE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../storage/private');

export function resolvePrivateStoragePath(folderName, specificEnvironmentVariable) {
  const specificPath = process.env[specificEnvironmentVariable]?.trim();
  if (specificPath) return path.resolve(specificPath);

  const uploadsRoot = process.env.UPLOADS_DIR?.trim();
  if (uploadsRoot) return path.resolve(uploadsRoot, folderName);

  return path.resolve(DEFAULT_PRIVATE_ROOT, folderName);
}
