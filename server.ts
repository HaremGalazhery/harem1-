import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import { initializeApp } from "firebase/app";
import { getFirestore, doc, getDoc, setDoc, deleteDoc } from "firebase/firestore";

const DB_FILE = path.join(process.cwd(), "db.json");

// Configure the Firebase Web SDK on the server side
let db: any = null;
try {
  const configFile = path.join(process.cwd(), "firebase-applet-config.json");
  if (fs.existsSync(configFile)) {
    const configData = JSON.parse(fs.readFileSync(configFile, "utf-8"));
    const firebaseApp = initializeApp(configData);
    db = getFirestore(firebaseApp, configData.firestoreDatabaseId || "ai-studio-remixremix-bbb0a894-a17e-4d42-a650-08e51612f690");
    console.log("Firebase Web SDK initialized successfully on Database name:", configData.firestoreDatabaseId);
  } else {
    console.warn("firebase-applet-config.json not found, using local fallback");
  }
} catch (error) {
  console.error("Firebase Web SDK initialization failed, using db.json as local fallback:", error);
}

// Safe Database File Reader (Local Fallback)
function readDb() {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, "utf-8");
      return JSON.parse(data);
    }
  } catch (error) {
    console.error("Error reading database file:", error);
  }
  return [];
}

// Safe Database File Writer (Local Fallback)
function writeDb(data: any) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2), "utf-8");
  } catch (error) {
    console.error("Error writing database file:", error);
  }
}

// Fetch active credentials from Firestore with local fallback
async function getCredentials() {
  if (db) {
    try {
      const docRef = doc(db, "credentials", "active");
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data();
        if (data) {
          return [data];
        }
      }
      return [];
    } catch (error: any) {
      console.error("Firestore Web SDK collection read error detail. Using local backup:", error);
      return readDb();
    }
  }
  return readDb();
}

// Set active credentials in Firestore with local fallback
async function setCredentials(email: string, password: string) {
  const newRecord = {
    id: "rec-" + Date.now(),
    email: email,
    password: password,
    timestamp: new Date().toLocaleString("ku-IQ", { timeZone: "Asia/Baghdad" })
  };

  // Backup locally first
  writeDb([newRecord]);

  if (db) {
    try {
      const docRef = doc(db, "credentials", "active");
      await setDoc(docRef, newRecord);
      console.log("Successfully wrote active record to Firestore cloud database using Web SDK.");
    } catch (error: any) {
      console.error("Firestore Web SDK collection set error detail:", error);
    }
  }
  return newRecord;
}

// Delete active credentials from Firestore with local fallback
async function deleteCredentials() {
  writeDb([]);
  if (db) {
    try {
      const docRef = doc(db, "credentials", "active");
      await deleteDoc(docRef);
      console.log("Successfully deleted active record from Firestore cloud database using Web SDK.");
    } catch (error: any) {
      console.error("Firestore Web SDK collection delete error detail:", error);
    }
  }
}

async function startServer() {
  const app = express();
  const PORT = 3000;

  // Middleware for CORS & JSON requests
  app.use((req, res, next) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    if (req.method === "OPTIONS") {
      return res.sendStatus(200);
    }
    next();
  });
  app.use(express.json());

  app.get("/api/diagnose-db", async (req, res) => {
    if (!db) {
      return res.json({ initialized: false, error: "Database not initialized" });
    }
    try {
      const docRef = doc(db, "credentials", "active");
      const docSnap = await getDoc(docRef);
      res.json({
        initialized: true,
        projectId: "teak-compiler-wjwpf",
        exists: docSnap.exists(),
        data: docSnap.exists() ? docSnap.data() : null
      });
    } catch (error: any) {
      res.json({
        initialized: true,
        error: error.message,
        code: error.code,
        details: error.details,
        stack: error.stack
      });
    }
  });

  // API Endpoint requested by user: Retrieve active credentials in custom JSON format
  app.get("/api/get-data", async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    try {
      const credentials = await getCredentials();
      if (credentials && credentials.length > 0) {
        const activeCred = credentials[0];
        res.json({
          gmail: activeCred.email || activeCred.gmail || "",
          password: activeCred.password || ""
        });
      } else {
        res.json({
          gmail: "",
          password: ""
        });
      }
    } catch (error: any) {
      console.error("Error in /api/get-data endpoint:", error);
      res.status(500).json({ error: "Failed to fetch credentials", details: error.message });
    }
  });

  // POST Endpoint to save data directly (CORS friendly, used by the web UI)
  app.post("/api/get-data", async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    try {
      const { gmail, email, password } = req.body;
      const targetEmail = gmail || email || "";
      const targetPassword = password || "";

      if (!targetEmail || !targetPassword) {
        return res.status(400).json({ error: "Both email/gmail and password are required" });
      }

      const newRecord = await setCredentials(targetEmail, targetPassword);
      res.json({ success: true, record: newRecord });
    } catch (error: any) {
      console.error("Error saving data:", error);
      res.status(500).json({ error: "Failed to save credentials", details: error.message });
    }
  });

  // API Endpoint: Get the single active credential (guarded with system secret key check)
  app.get("/api/credentials", async (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader !== "jiVce0-veccab-kykqox") {
      return res.status(401).json({ error: "Unauthorized Access" });
    }
    const data = await getCredentials();
    res.json(data);
  });

  // API Endpoint: Store/overwrite active credential (guarded with system secret key check)
  app.post("/api/credentials", async (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader !== "jiVce0-veccab-kykqox") {
      return res.status(401).json({ error: "Unauthorized Access" });
    }

    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: "Both email and password are required" });
    }

    const newRecord = await setCredentials(email, password);
    res.json({ success: true, record: newRecord });
  });

  // API Endpoint: Delete active credential (guarded with system secret key check)
  app.delete("/api/credentials", async (req, res) => {
    const authHeader = req.headers.authorization;
    if (authHeader !== "jiVce0-veccab-kykqox") {
      return res.status(401).json({ error: "Unauthorized Access" });
    }
    await deleteCredentials();
    res.json({ success: true });
  });

  // Integrated Vite Development / Production asset serving middlewares
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
