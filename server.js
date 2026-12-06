import { GoogleGenAI } from "@google/genai";
import express from "express";
import multer from "multer";
import path from "node:path";
import { fileURLToPath } from "node:url";

const app = express();
const port = Number(process.env.PORT) || 3000;
const model = process.env.GEMINI_MODEL || "gemini-4-hydrogen";
const maxImageBytes = 10 * 1024 * 1024;
const maxPromptLength = 1000;
const allowedMimeTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const __dirname = path.dirname(fileURLToPath(import.meta.url));

let geminiClient;
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: maxImageBytes,
    files: 1,
    fields: 1,
    fieldSize: 2048,
  },
  fileFilter(_request, file, callback) {
    callback(null, allowedMimeTypes.has(file.mimetype));
  },
});

function hasValidImageSignature(buffer, mimeType) {
  if (mimeType === "image/jpeg") {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }

  if (mimeType === "image/png") {
    return buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  }

  if (mimeType === "image/webp") {
    return buffer.length >= 12 && buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
  }

  return false;
}


function getGeminiClient() {
  if (!process.env.GEMINI_API_KEY) return null;

  if (!geminiClient) {
    geminiClient = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: "v1beta"
    });
  }
  return geminiClient;
}

app.post("/api/analyze", upload.single("image"), async (request, response) => {
  const image = request.file;
  const prompt = typeof request.body.prompt === "string" ? request.body.prompt.trim() : "";

  if (!image) {
    return response.status(400).json({ success: false, error: "Choose a JPEG, PNG, or WebP image." });
  }

  if (!hasValidImageSignature(image.buffer, image.mimetype)) {
    return response.status(400).json({ success: false, error: "The uploaded file does not match its image type." });
  }

  if (!prompt) {
    return response.status(400).json({ success: false, error: "Enter a prompt for Gemini." });
  }

  if (prompt.length > maxPromptLength) {
    return response.status(400).json({ success: false, error: `The prompt must be ${maxPromptLength} characters or fewer.` });
  }

  const client = getGeminiClient();
  if (!client) {
    return response.status(500).json({
      success: false,
      error: "GEMINI_API_KEY is missing. Add it to the .env file and restart the server.",
    });
  }

  try {
    const result = await client.interactions.create({
      model,
      input: [
        { type: "text", text: prompt },
        {
          type: "image",
          data: image.buffer.toString("base64"),
          mime_type: image.mimetype,
        },
      ],
    });

    return response.json({
      success: true,
      message: "Image sent to Gemini successfully.",
      responseText: typeof result.output_text === "string" ? result.output_text : null,
    });
  } catch (error) {
    console.error("Gemini request failed:", error?.message || "Unknown error");
    return response.status(502).json({
      success: false,
      error: "Gemini could not process the request. Check the server logs, API key, and model setting.",
    });
  }
});

app.use(express.static(path.join(__dirname, "public")));

app.use((error, _request, response, _next) => {
  if (error instanceof multer.MulterError) {
    if (error.code === "LIMIT_FILE_SIZE") {
      return response.status(413).json({ success: false, error: "The image must be 10 MB or smaller." });
    }
    return response.status(400).json({ success: false, error: "Upload one image and one prompt." });
  }

  console.error("Request failed:", error?.message || "Unknown error");
  return response.status(500).json({ success: false, error: "The server could not handle the request." });
});

app.listen(port, () => {
  console.log(`Image upload prototype is running at http://localhost:${port}`);
});
