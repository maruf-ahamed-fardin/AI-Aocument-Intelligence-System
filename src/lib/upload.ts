/**
 * Client-side checks before anything is sent. The API repeats every check (it trusts nothing from
 * the browser); these exist so people get an instant, specific answer instead of a failed upload.
 */
export const ACCEPTED_EXTENSIONS = [".pdf", ".jpg", ".jpeg", ".png", ".tif", ".tiff", ".xlsx", ".xls", ".csv"];
export const ACCEPT_ATTR = ACCEPTED_EXTENSIONS.join(",");
export const MAX_FILE_MB = Number(process.env.NEXT_PUBLIC_MAX_UPLOAD_MB) || 200;
export const MAX_FILES = 50;

export interface LocalRejection {
  filename: string;
  reason: string;
}

function extension(name: string): string {
  const i = name.lastIndexOf(".");
  return i < 0 ? "" : name.slice(i).toLowerCase();
}

export function checkFiles(files: File[]): { accepted: File[]; rejected: LocalRejection[] } {
  const accepted: File[] = [];
  const rejected: LocalRejection[] = [];
  for (const f of files) {
    if (!ACCEPTED_EXTENSIONS.includes(extension(f.name))) {
      rejected.push({ filename: f.name, reason: "This file type isn't supported." });
    } else if (f.size === 0) {
      rejected.push({ filename: f.name, reason: "The file is empty." });
    } else if (f.size > MAX_FILE_MB * 1024 * 1024) {
      rejected.push({ filename: f.name, reason: `Larger than the ${MAX_FILE_MB} MB limit.` });
    } else if (accepted.length >= MAX_FILES) {
      rejected.push({ filename: f.name, reason: `Only ${MAX_FILES} files can be sent at once.` });
    } else {
      accepted.push(f);
    }
  }
  return { accepted, rejected };
}
