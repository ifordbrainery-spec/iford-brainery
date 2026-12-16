// Student photos without any storage bucket: every picture is cut to a centred square, shrunk to
// 200 × 200 px and saved as a small JPEG data URL (usually 10–30 KB) straight in the student record
// (students.photo_url). It works offline (kept in IndexedDB with the rest of the data) and needs no
// Supabase Storage setup.

export const PHOTO_SIZE = 200;
const MAX_CHARS = 42000; // ≈ 30 KB of JPEG

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('not_image'));
    img.src = src;
  });
}

// File / Blob / data URL → "data:image/jpeg;base64,…" (200 × 200, centre-cropped).
// Phone photos are turned the right way up (browsers apply the EXIF orientation when drawing).
export async function makeStudentPhoto(input) {
  let url = input;
  let revoke = null;
  if (typeof input !== 'string') {
    if (input.type && !/^image\//.test(input.type) && !/\.(jpe?g|png|webp|gif|bmp|heic|heif)$/i.test(input.name || '')) throw new Error('not_image');
    url = URL.createObjectURL(input);
    revoke = url;
  }
  try {
    const img = await loadImage(url);
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) throw new Error('not_image');
    const side = Math.min(w, h);
    const canvas = document.createElement('canvas');
    canvas.width = PHOTO_SIZE;
    canvas.height = PHOTO_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff'; // transparent PNGs get a white background
    ctx.fillRect(0, 0, PHOTO_SIZE, PHOTO_SIZE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, (w - side) / 2, (h - side) / 2, side, side, 0, 0, PHOTO_SIZE, PHOTO_SIZE);
    let out = '';
    for (const q of [0.82, 0.72, 0.62, 0.5]) { // smaller until it fits ~30 KB
      out = canvas.toDataURL('image/jpeg', q);
      if (out.length <= MAX_CHARS) break;
    }
    return out;
  } finally {
    if (revoke) URL.revokeObjectURL(revoke);
  }
}

export const photoKB = (dataUrl) => (dataUrl ? Math.round((dataUrl.length * 3) / 4 / 1024) : 0);

// ── matching file names to students ──
// one class chosen:  1.jpg · 01.png · roll1.jpeg · roll_01.jpg · r-1.jpg · "1 (2).jpg" → roll 1 of that class
//                    (7-1.jpg also works when 7 is the chosen class)
// all classes:       7-1.jpg · 9-12.png · 7_01.jpg · class7-roll1.jpg · cls9_r12.jpg → class 7 roll 1, class 9 roll 12
const stem = (name) => String(name || '').replace(/\.[a-z0-9]+$/i, '').trim().toLowerCase()
  .replace(/\s*\(\d+\)$/, '')            // "1 (2)" copies from downloads
  .replace(/^(img|image|photo|pic)[\s_-]+/, '');
const ROLL_ONLY = /^(?:roll|rollno|roll\s*no|r|no)?[\s._#-]*0*(\d{1,4})$/;
const CLASS_ROLL = /^(?:class|cls|std|c)?[\s._-]*([a-z0-9]+?)[\s._-]+(?:roll|rollno|roll\s*no|r|no)?[\s._#-]*0*(\d{1,4})$/;

// → { cls, roll } (cls may be null = "the chosen class"), or null when the name has no roll number
export function parsePhotoName(name, classIds) {
  const s = stem(name);
  let m = s.match(CLASS_ROLL);
  if (m) {
    const c = m[1].replace(/^0+(?=\d)/, '');
    const cls = classIds.find((id) => String(id).toLowerCase() === c);
    if (cls) return { cls, roll: +m[2] };
  }
  m = s.match(ROLL_ONLY);
  if (m) return { cls: null, roll: +m[1] };
  return null;
}

// files → [{ file, key, sid | null, reason }]  (target: a class id, or 'all')
export function matchPhotos(files, students, target, classIds) {
  return files.map((file, i) => {
    const p = parsePhotoName(file.name, classIds);
    let sid = null;
    let reason = 'no_roll';
    if (p) {
      const cls = p.cls || (target === 'all' ? null : target);
      if (!cls) reason = 'need_class';
      else if (target !== 'all' && cls !== target) reason = 'other_class';
      else {
        const s = students.find((x) => x.cls === cls && +x.roll === p.roll);
        if (s) { sid = s.id; reason = null; } else reason = 'no_student';
      }
    }
    return { key: i + ':' + file.name, file, sid, reason, parsed: p };
  });
}
