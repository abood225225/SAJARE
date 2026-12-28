import fs from 'fs';
import path from 'path';
import os from 'os';

function getBackupFiles(dirPath) {
  try {
    if (!fs.existsSync(dirPath)) return [];
    const files = fs.readdirSync(dirPath);
    return files
      .filter(file => file.startsWith('shajareh-nameh-') && file.endsWith('.json'))
      .map(file => {
        const fullPath = path.join(dirPath, file);
        // Extract timestamp from filename
        // Filename format: shajareh-nameh-[timestamp].json
        const match = file.match(/shajareh-nameh-(\d+)\.json/);
        let timestamp = 0;
        if (match) {
          timestamp = parseInt(match[1], 10);
        } else {
          // fallback to file modified time
          timestamp = fs.statSync(fullPath).mtimeMs;
        }
        return {
          path: fullPath,
          filename: file,
          timestamp: timestamp
        };
      });
  } catch (e) {
    console.error(`Error scanning directory ${dirPath}:`, e);
    return [];
  }
}

function loadLatestBackup() {
  const currentDir = process.cwd();
  const downloadsDir = path.join(os.homedir(), 'Downloads');
  
  console.log('===================================================');
  console.log('       Scanning for Latest Backup Files...         ');
  console.log('===================================================');
  console.log(`Current Directory: ${currentDir}`);
  console.log(`Downloads Directory: ${downloadsDir}`);
  console.log('---------------------------------------------------');

  const allBackups = [
    ...getBackupFiles(currentDir),
    ...getBackupFiles(downloadsDir)
  ];

  // Sort backups by timestamp descending (newest first)
  allBackups.sort((a, b) => b.timestamp - a.timestamp);

  if (allBackups.length > 0) {
    const latest = allBackups[0];
    const dateStr = new Date(latest.timestamp).toLocaleString('fa-IR');
    console.log(`[FOUND] Newest backup file: ${latest.filename}`);
    console.log(`[INFO]  Backup Date: ${dateStr}`);
    
    try {
      const data = fs.readFileSync(latest.path, 'utf8');
      const parsed = JSON.parse(data);
      
      // Ensure public directory exists
      const publicDir = path.join(currentDir, 'public');
      if (!fs.existsSync(publicDir)) {
        fs.mkdirSync(publicDir);
      }
      
      const payload = {
        timestamp: latest.timestamp,
        members: parsed
      };
      
      fs.writeFileSync(path.join(publicDir, 'latest_backup.json'), JSON.stringify(payload, null, 2));
      console.log(`[SUCCESS] Backup successfully prepared for automatic loading!`);
    } catch (e) {
      console.error(`[ERROR] Failed to read or parse backup file:`, e);
    }
  } else {
    console.log('[INFO] No backup files matching "shajareh-nameh-*.json" found.');
    // Clean up public latest backup file if it exists to avoid loading old backups
    const latestBackupPath = path.join(currentDir, 'public', 'latest_backup.json');
    if (fs.existsSync(latestBackupPath)) {
      try {
        fs.unlinkSync(latestBackupPath);
      } catch (e) {}
    }
  }
  console.log('===================================================\n');
}

loadLatestBackup();
