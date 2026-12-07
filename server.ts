import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function parseDataUrl(dataUrl: string): { mimeType: string; data: string } | null {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
  if (!match) return null;
  return { mimeType: match[1], data: match[2] };
}

function formatGeminiError(error: unknown): { status: number; message: string; code: string } {
  const msg = error instanceof Error ? error.message : String(error);
  if (msg.includes('403') || msg.includes('PERMISSION_DENIED') || msg.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      code: 'API_KEY_INVALID',
      message: 'Gemini API key is missing or invalid. Check Settings > Secrets.',
    };
  }
  if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      code: 'RESOURCE_EXHAUSTED',
      message: 'AI rate limit reached. Please try again in a moment.',
    };
  }
  if (msg.includes('404') || msg.includes('NOT_FOUND')) {
    return {
      status: 404,
      code: 'NOT_FOUND',
      message: 'Requested Gemini model was not found.',
    };
  }
  return {
    status: 500,
    code: 'AI_SERVICE_ERROR',
    message: msg || 'AI service encountered an unexpected error.',
  };
}

const ADJUSTMENT_PROPERTIES = {
  exposure: { type: Type.NUMBER, description: 'Exposure shift from -50 to 50' },
  brightness: { type: Type.NUMBER, description: 'Brightness shift from -50 to 50' },
  contrast: { type: Type.NUMBER, description: 'Contrast shift from -50 to 50' },
  highlights: { type: Type.NUMBER, description: 'Highlights recovery from -60 to 60' },
  shadows: { type: Type.NUMBER, description: 'Shadow lift from -60 to 60' },
  whites: { type: Type.NUMBER, description: 'White point adjustment from -40 to 40' },
  blacks: { type: Type.NUMBER, description: 'Black point adjustment from -40 to 40' },
  temperature: { type: Type.NUMBER, description: 'Color temperature warm(+)/cool(-) from -50 to 50' },
  tint: { type: Type.NUMBER, description: 'Green(-)/Magenta(+) tint from -40 to 40' },
  vibrance: { type: Type.NUMBER, description: 'Smart vibrance from -50 to 60' },
  saturation: { type: Type.NUMBER, description: 'Global saturation from -100 to 60' },
  clarity: { type: Type.NUMBER, description: 'Midtone micro-contrast from -30 to 50' },
  sharpen: { type: Type.NUMBER, description: 'Sharpening amount from 0 to 50' },
  fade: { type: Type.NUMBER, description: 'Film fade lift in blacks from 0 to 40' },
  vignette: { type: Type.NUMBER, description: 'Edge vignette from 0 to 50' },
  grain: { type: Type.NUMBER, description: 'Film grain amount from 0 to 35' },
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.get('/api/health', (_req, res) => {
    const ai = getGeminiClient();
    res.json({
      status: 'ok',
      app: 'PHOTO MASTER',
      version: '1.0.0',
      aiConfigured: Boolean(ai),
    });
  });

  // Signature Feature: Recommend a Preset for My Photo (Top 5)
  app.post('/api/ai/recommend-presets', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        message: 'Gemini API key is not configured in Settings > Secrets. Offline pixel recommendation remains available.',
      });
    }

    try {
      const { imageDataUrl, catalog, metadata, toneMetrics } = req.body as {
        imageDataUrl?: string;
        catalog?: Array<{ id: string; name: string; category: string; description: string }>;
        metadata?: { fileName?: string; width?: number; height?: number; orientation?: string; megapixels?: number };
        toneMetrics?: { avgLuminance?: number; contrastSpread?: number; warmthBalance?: number; avgSaturation?: number };
      };
      if (!imageDataUrl || !Array.isArray(catalog) || catalog.length === 0) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Missing imageDataUrl or catalog.' });
      }
      const parsed = parseDataUrl(imageDataUrl);
      if (!parsed) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Invalid base64 imageDataUrl.' });
      }

      const catalogText = catalog
        .map((p) => `${p.id} | ${p.name} (${p.category}): ${p.description}`)
        .join('\n');

      const metaContext = metadata
        ? `Image metadata: file="${metadata.fileName ?? 'photo'}", dimensions=${metadata.width ?? 0}x${metadata.height ?? 0} (${metadata.orientation ?? 'unknown'}, ${metadata.megapixels ?? 0}MP). `
        : '';
      const toneContext = toneMetrics
        ? `Measured brightness=${Math.round(toneMetrics.avgLuminance ?? 128)}/255, contrastSpread=${Math.round(toneMetrics.contrastSpread ?? 45)}, warmth=${Math.round(toneMetrics.warmthBalance ?? 0)}. `
        : '';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: parsed },
            {
              text:
                'Analyze this photograph (subject, lighting, color temperature, dynamic range, mood). ' +
                metaContext +
                toneContext +
                'Select the 5 most suitable presets strictly from the catalog below. ' +
                'For each pick, explain concisely why it suits this specific photo and suggest an ideal intensity (40-100).\n\n' +
                catalogText,
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              sceneSummary: { type: Type.STRING, description: '1-sentence visual analysis of the photo' },
              detectedSubject: { type: Type.STRING, description: 'Primary subject category e.g. Portrait, Landscape, Product, Food, Street' },
              recommendations: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    presetId: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    suggestedIntensity: { type: Type.INTEGER },
                  },
                  required: ['presetId', 'reason', 'suggestedIntensity'],
                },
              },
            },
            required: ['sceneSummary', 'detectedSubject', 'recommendations'],
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      const json = JSON.parse(raw);
      return res.json(json);
    } catch (error) {
      const err = formatGeminiError(error);
      return res.status(err.status).json(err);
    }
  });

  // Smart Auto-Enhance / AI Color Correction / AI Restoration Parameter Generator
  app.post('/api/ai/analyze-enhance', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        message: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    try {
      const { imageDataUrl, mode = 'balanced', task = 'auto-enhance' } = req.body as {
        imageDataUrl?: string;
        mode?: string;
        task?: string;
      };
      if (!imageDataUrl) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Missing imageDataUrl.' });
      }
      const parsed = parseDataUrl(imageDataUrl);
      if (!parsed) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Invalid base64 imageDataUrl.' });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: parsed },
            {
              text:
                `Perform "${task}" analysis in "${mode}" intensity mode. ` +
                'Preserve natural skin tones, avoid clipped highlights or oversaturation, and return balanced non-destructive adjustment parameters.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              diagnosis: { type: Type.STRING },
              parameters: {
                type: Type.OBJECT,
                properties: ADJUSTMENT_PROPERTIES,
              },
            },
            required: ['diagnosis', 'parameters'],
          },
        },
      });

      const json = JSON.parse((response.text ?? '{}').trim());
      return res.json(json);
    } catch (error) {
      const err = formatGeminiError(error);
      return res.status(err.status).json(err);
    }
  });

  // Natural Language AI Editing Instruction -> Real Adjustment Parameters
  app.post('/api/ai/edit-instruction', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        message: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    try {
      const { imageDataUrl, instruction } = req.body as {
        imageDataUrl?: string;
        instruction?: string;
      };
      if (!imageDataUrl || !instruction?.trim()) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Missing imageDataUrl or instruction.' });
      }
      const parsed = parseDataUrl(imageDataUrl);
      if (!parsed) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Invalid base64 imageDataUrl.' });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: parsed },
            {
              text:
                `The user wants to edit this photograph with the instruction: "${instruction.trim()}". ` +
                'Generate precise non-destructive image adjustment parameters and a brief friendly summary of the look applied.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              lookTitle: { type: Type.STRING },
              explanation: { type: Type.STRING },
              parameters: {
                type: Type.OBJECT,
                properties: ADJUSTMENT_PROPERTIES,
              },
            },
            required: ['lookTitle', 'explanation', 'parameters'],
          },
        },
      });

      const json = JSON.parse((response.text ?? '{}').trim());
      return res.json(json);
    } catch (error) {
      const err = formatGeminiError(error);
      return res.status(err.status).json(err);
    }
  });

  // AI Image Description & Editing Suggestions
  app.post('/api/ai/describe', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        message: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    try {
      const { imageDataUrl } = req.body as { imageDataUrl?: string };
      if (!imageDataUrl) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Missing imageDataUrl.' });
      }
      const parsed = parseDataUrl(imageDataUrl);
      if (!parsed) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Invalid base64 imageDataUrl.' });
      }

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: parsed },
            {
              text:
                'Provide a clear editorial description of this image, lighting assessment, color palette notes, and 4 actionable editing suggestions.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              description: { type: Type.STRING },
              lightingAssessment: { type: Type.STRING },
              dominantMood: { type: Type.STRING },
              suggestions: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    instruction: { type: Type.STRING },
                  },
                  required: ['title', 'instruction'],
                },
              },
            },
            required: ['description', 'lightingAssessment', 'dominantMood', 'suggestions'],
          },
        },
      });

      const json = JSON.parse((response.text ?? '{}').trim());
      return res.json(json);
    } catch (error) {
      const err = formatGeminiError(error);
      return res.status(err.status).json(err);
    }
  });

  // AI Editing Assistant Chat
  app.post('/api/ai/assistant', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        message: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    try {
      const { imageDataUrl, message } = req.body as { imageDataUrl?: string; message?: string };
      if (!message?.trim()) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Missing message.' });
      }

      const parts: Array<{ inlineData: { mimeType: string; data: string } } | { text: string }> = [];
      if (imageDataUrl) {
        const parsed = parseDataUrl(imageDataUrl);
        if (parsed) parts.push({ inlineData: parsed });
      }
      parts.push({
        text:
          `You are PHOTO MASTER's concise, beginner-friendly photo editing assistant. ` +
          `User question/request: "${message.trim()}". ` +
          `Give practical advice and optionally provide suggested adjustment parameters if the user asked for an edit.`,
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: { parts },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: { type: Type.STRING },
              shouldApplyParameters: { type: Type.BOOLEAN },
              parameters: {
                type: Type.OBJECT,
                properties: ADJUSTMENT_PROPERTIES,
              },
            },
            required: ['reply', 'shouldApplyParameters'],
          },
        },
      });

      const json = JSON.parse((response.text ?? '{}').trim());
      return res.json(json);
    } catch (error) {
      const err = formatGeminiError(error);
      return res.status(err.status).json(err);
    }
  });

  // AI Low-Light Noise & Edge Detail Analysis -> Recommended Denoise Strength
  app.post('/api/ai/analyze-denoise', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      return res.status(503).json({
        code: 'AI_NOT_CONFIGURED',
        message: 'Gemini API key is not configured in Settings > Secrets.',
      });
    }

    try {
      const { imageDataUrl, exif } = req.body as {
        imageDataUrl?: string;
        exif?: { cameraMakeModel?: string; lens?: string; iso?: string; aperture?: string; shutterSpeed?: string };
      };
      if (!imageDataUrl) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Missing imageDataUrl.' });
      }
      const parsed = parseDataUrl(imageDataUrl);
      if (!parsed) {
        return res.status(400).json({ code: 'BAD_REQUEST', message: 'Invalid base64 imageDataUrl.' });
      }

      const exifSummary = exif
        ? `Camera metadata: Camera=${exif.cameraMakeModel || 'Unknown'}, Lens=${exif.lens || 'Unknown'}, ISO=${exif.iso || 'Unknown'}, Aperture=${exif.aperture || 'Unknown'}, Shutter=${exif.shutterSpeed || 'Unknown'}.`
        : 'No camera EXIF metadata present.';

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            { inlineData: parsed },
            {
              text:
                'Analyze this photograph for digital sensor noise (chrominance color speckle vs luminance grain in shadows and low-light areas) while evaluating fine edge details (hair, foliage, architecture, eyes, text). ' +
                exifSummary +
                ' Return an optimal edge-preserving Denoise slider strength from 0 to 100 (integer) and concise diagnostic notes.',
            },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              recommendedDenoise: {
                type: Type.INTEGER,
                description: 'Recommended Denoise slider strength between 0 and 100',
              },
              noiseSeverity: {
                type: Type.STRING,
                description: 'Short label like Low, Moderate, or High Low-Light Noise',
              },
              lightingCondition: {
                type: Type.STRING,
                description: 'Short lighting classification such as Low-Light Night, Dim Indoor, or Clean Daylight',
              },
              edgeDetailPriority: {
                type: Type.STRING,
                description: 'Brief note on key textures/edges preserved during denoising',
              },
              explanation: {
                type: Type.STRING,
                description: '1-2 sentence explanation of sensor noise vs edge detail balance',
              },
            },
            required: [
              'recommendedDenoise',
              'noiseSeverity',
              'lightingCondition',
              'edgeDetailPriority',
              'explanation',
            ],
          },
        },
      });

      const json = JSON.parse((response.text ?? '{}').trim());
      return res.json(json);
    } catch (error) {
      const err = formatGeminiError(error);
      return res.status(err.status).json(err);
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PHOTO MASTER server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
