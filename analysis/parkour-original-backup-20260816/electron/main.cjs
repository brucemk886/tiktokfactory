const { app, BrowserWindow, ipcMain, shell } = require("electron");
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");

app.commandLine.appendSwitch("ignore-gpu-blocklist");
app.commandLine.appendSwitch("enable-gpu-rasterization");
app.commandLine.appendSwitch("enable-zero-copy");

function clipsDir() {
  const dir = path.join(app.getPath("videos"), "方块跑酷模拟器");
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 880,
    minWidth: 1100,
    minHeight: 720,
    backgroundColor: "#0e1116",
    autoHideMenuBar: true,
    title: "方块跑酷模拟器",
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
      backgroundThrottling: false,
    },
  });

  if (app.isPackaged) {
    win.loadFile(path.join(__dirname, "..", "dist", "index.html"));
  } else {
    win.loadURL("http://localhost:5173");
  }
}

app.whenReady().then(() => {
  createWindow();
  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});

ipcMain.handle("save-clip", async (_event, buffer, suggestedName) => {
  const filePath = path.join(clipsDir(), suggestedName);
  fs.writeFileSync(filePath, Buffer.from(buffer));
  const mp4Path = filePath.replace(/\.webm$/i, ".mp4");
  const converted = await convertMp4(filePath, mp4Path);
  return { filePath: converted || filePath, converted: Boolean(converted) };
});

ipcMain.handle("open-clips", async () => {
  const dir = clipsDir();
  await shell.openPath(dir);
  return dir;
});

function convertMp4(input, output) {
  return new Promise((resolve) => {
    const ff = spawn("ffmpeg", [
      "-y",
      "-i",
      input,
      "-c:v",
      "libx264",
      "-pix_fmt",
      "yuv420p",
      "-movflags",
      "+faststart",
      output,
    ], { windowsHide: true });
    ff.on("error", () => resolve(null));
    ff.on("close", (code) => resolve(code === 0 ? output : null));
  });
}
