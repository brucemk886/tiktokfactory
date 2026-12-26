import fs from 'node:fs';
import path from 'node:path';

/** Path of ffmpeg or ffprobe on this computer; the bare name when only PATH knows it. */
export function findBinary(name, root) {
  const candidates = [
    path.join(root, 'node_modules', '@remotion', 'compositor-win32-x64-msvc', `${name}.exe`),
    path.join(process.env.LOCALAPPDATA || '', 'Microsoft', 'WinGet', 'Packages', 'Gyan.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe', 'ffmpeg-8.0.1-full_build', 'bin', `${name}.exe`),
  ];
  return candidates.find((file) => fs.existsSync(file)) || name;
}
