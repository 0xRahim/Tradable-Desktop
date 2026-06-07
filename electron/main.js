const { app, BrowserWindow } = require("electron");
const path = require("path");
const { spawn } = require("child_process");
const http = require("http");

let mainWindow;
let processes = [];

function waitForServer(url, timeout = 30000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();

    function check() {
      http
        .get(url, (res) => {
          res.destroy();
          resolve();
        })
        .on("error", () => {
          if (Date.now() - start > timeout) {
            reject(new Error(`Timeout waiting for ${url}`));
            return;
          }

          setTimeout(check, 1000);
        });
    }

    check();
  });
}

function getAppRoot() {
  if (app.isPackaged) {
    return path.join(process.resourcesPath, "app");
  }

  return path.resolve(__dirname, "..");
}

function startNodeScript(scriptPath) {
  console.log(`Starting: ${scriptPath}`);

  const child = spawn(process.execPath, [scriptPath], {
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
    },
    cwd: path.dirname(scriptPath),
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
  });

  child.stdout.on("data", (data) => {
    console.log(`[${path.basename(scriptPath)}] ${data}`);
  });

  child.stderr.on("data", (data) => {
    console.error(`[${path.basename(scriptPath)} ERROR] ${data}`);
  });

  child.on("error", (err) => {
    console.error(`Failed to start ${scriptPath}`, err);
  });

  child.on("exit", (code) => {
    console.log(`${scriptPath} exited with code ${code}`);
  });

  processes.push(child);

  return child;
}

async function startBackendServices() {
  const appRoot = getAppRoot();

  console.log("appRoot:", appRoot);

  const apiServer = path.join(
    appRoot,
    "api_server",
    "server.js"
  );

  const uiServer = path.join(
    appRoot,
    "TradableUI",
    "server.js"
  );

  console.log("apiServer:", apiServer);
  console.log("uiServer:", uiServer);

  startNodeScript(apiServer);
  startNodeScript(uiServer);

  await waitForServer("http://127.0.0.1:3000");
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    show: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  mainWindow.once("ready-to-show", () => {
    mainWindow.show();
  });

  mainWindow.loadURL("http://127.0.0.1:3000/auth");
}

async function bootstrap() {
  try {
    await startBackendServices();
    createWindow();
  } catch (err) {
    console.error("Application startup failed:", err);
    app.quit();
  }
}

app.whenReady().then(bootstrap);

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("before-quit", () => {
  for (const proc of processes) {
    try {
      proc.kill();
    } catch (err) {
      console.error(err);
    }
  }
});

app.on("activate", () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow();
  }
});

