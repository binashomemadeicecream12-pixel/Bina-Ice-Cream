import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please check the Settings > Secrets panel.'
    );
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

interface IncomingImage {
  data: string;
  mimeType: string;
}

interface CatalogHint {
  id: string;
  sizeCategory: string;
  displayName: string;
  skuName: string;
  batchCode: string;
  parLevel: number;
}

const EXTRACT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    poMeta: {
      type: Type.OBJECT,
      properties: {
        poNumber: {
          type: Type.STRING,
          description: 'Purchase order number or slip reference if visible, else empty string.',
        },
        poDate: {
          type: Type.STRING,
          description: 'PO date in YYYY-MM-DD format if visible, else empty string.',
        },
        outletName: {
          type: Type.STRING,
          description: 'Outlet, store, cafe, or customer party name if visible, else empty string.',
        },
        notes: {
          type: Type.STRING,
          description: 'Any general delivery or packing instructions on the PO, else empty string.',
        },
        documentType: {
          type: Type.STRING,
          description: 'Detected type such as "Printed PO", "Handwritten Slip", "Stock Sheet", or "Spreadsheet Photo".',
        },
      },
    },
    summary: {
      type: Type.STRING,
      description: 'Brief 1-2 sentence summary of what was extracted from the image(s).',
    },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          matchedId: {
            type: Type.STRING,
            description:
              'Exact catalog id from the provided catalog list that best matches this line item (size + flavor), or empty string if no catalog item matches.',
          },
          rawName: {
            type: Type.STRING,
            description: 'The item / flavor name exactly as written or printed in the photo.',
          },
          sizeCategory: {
            type: Type.STRING,
            description: 'Must be one of: "600 ML", "125 ML", or "Extras". Note: 500ML/500ml tubs map to "600 ML"; 100ML/100ml tubs map to "125 ML"; waffle cones, bags, spoons, gel packs map to "Extras".',
          },
          stockQty: {
            type: Type.NUMBER,
            description: 'Current/closing stock quantity if a separate stock column is visible; otherwise -1.',
          },
          orderQty: {
            type: Type.NUMBER,
            description: 'PO / order / required quantity to dispatch. Must be >= 0. Use -1 only if no order quantity is present and only stock is listed.',
          },
          batchCode: {
            type: Type.STRING,
            description: 'Short batch code prefix (e.g., CH, DCO, CA, LB, PCC, RRT, XCH, DCS, S, XCA, P, XP, XRRT, WF) from the photo or matched catalog.',
          },
          dateCode: {
            type: Type.STRING,
            description: '6-digit manufacturing date code in YYMMDD format (e.g., "261126" for 26/11/2026, "261124" for 24/11/2026). If a full MFG date like 26/11/2026 or batch like DCS261126-3 is visible, extract "261126". Empty string if no date is visible.',
          },
          milkTank: {
            type: Type.STRING,
            description: 'Milk Tank number (e.g., "1", "2", "3") if shown in a MILK TANK column or as the suffix after "-" in a batch number like DCS261126-3. Empty string if not visible.',
          },
          batchNumber: {
            type: Type.STRING,
            description: 'Full batch number read from the photo (e.g., "DCS261126-3", "S261124-3", "DCO261124-2"). Empty string if not written on the photo.',
          },
          confidence: {
            type: Type.STRING,
            description: 'Extraction confidence: "high", "medium", or "low".',
          },
          note: {
            type: Type.STRING,
            description: 'Short note if handwriting was ambiguous, crossed out, or quantity needed interpretation; else empty string.',
          },
        },
        required: ['rawName', 'sizeCategory', 'orderQty', 'confidence'],
      },
    },
  },
  required: ['poMeta', 'items', 'summary'],
};

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '30mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  // Free 2-Way Google Sheets Bridge via user's own Google Apps Script Web App (zero Google Cloud / OAuth required)
  app.post('/api/sheets-bridge', async (req: Request, res: Response) => {
    try {
      const { scriptUrl, method, query, payload } = req.body as {
        scriptUrl?: string;
        method?: 'GET' | 'POST';
        query?: Record<string, string>;
        payload?: Record<string, unknown>;
      };

      if (!scriptUrl || typeof scriptUrl !== 'string') {
        return res.status(400).json({ error: 'Please paste your Google Apps Script Web App URL.' });
      }

      let parsedUrl: URL;
      try {
        parsedUrl = new URL(scriptUrl.trim());
      } catch {
        return res.status(400).json({ error: 'Invalid Apps Script URL format.' });
      }

      // Strict SSRF allowlist: only Google Apps Script Web App /exec endpoints
      const isValidAppsScript =
        parsedUrl.protocol === 'https:' &&
        parsedUrl.hostname === 'script.google.com' &&
        parsedUrl.pathname.startsWith('/macros/s/') &&
        parsedUrl.pathname.endsWith('/exec');

      if (!isValidAppsScript) {
        return res.status(400).json({
          error:
            'Please paste a valid Google Apps Script Web App URL starting with https://script.google.com/macros/s/... and ending with /exec.',
        });
      }

      const reqMethod = method === 'POST' ? 'POST' : 'GET';

      if (reqMethod === 'GET' && query && typeof query === 'object') {
        for (const [k, v] of Object.entries(query)) {
          if (typeof v === 'string') {
            parsedUrl.searchParams.set(k, v);
          }
        }
      }

      const upstream = await fetch(parsedUrl.toString(), {
        method: reqMethod,
        ...(reqMethod === 'POST'
          ? {
              headers: { 'Content-Type': 'text/plain;charset=utf-8' },
              body: JSON.stringify(payload ?? {}),
            }
          : {}),
        redirect: 'follow',
      });

      const rawText = await upstream.text();

      if (rawText.trimStart().startsWith('<')) {
        return res.status(403).json({
          error:
            'Apps Script returned a Google sign-in page instead of data. In Apps Script → Deploy → Manage deployments, set "Who has access" to "Anyone" and deploy a new version.',
        });
      }

      let data: Record<string, unknown>;
      try {
        data = JSON.parse(rawText);
      } catch {
        return res.status(502).json({
          error: 'Unexpected response from Apps Script. Make sure you pasted the exact script from the setup guide.',
        });
      }

      if (!upstream.ok || data.ok === false) {
        return res.status(upstream.ok ? 400 : upstream.status).json({
          error: String(data.error || `Apps Script error (${upstream.status})`),
        });
      }

      return res.json(data);
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Could not reach Google Apps Script.';
      return res.status(502).json({ error: msg });
    }
  });

  app.post('/api/extract-po', async (req: Request, res: Response) => {
    try {
      const { images, catalog, mode } = req.body as {
        images?: IncomingImage[];
        catalog?: CatalogHint[];
        mode?: 'direct_po' | 'stock_par';
      };

      if (!Array.isArray(images) || images.length === 0) {
        return res.status(400).json({
          error: 'Please upload at least one PO photo.',
        });
      }

      if (images.length > 6) {
        return res.status(400).json({
          error: 'Please upload up to 6 photos per scan.',
        });
      }

      const allowedMimes = new Set([
        'image/jpeg',
        'image/png',
        'image/webp',
        'image/heic',
        'image/heif',
      ]);

      const imageParts = images.map((img) => {
        if (!img?.data || typeof img.data !== 'string') {
          throw new Error('Invalid image payload.');
        }
        const mimeType = allowedMimes.has(img.mimeType) ? img.mimeType : 'image/jpeg';
        return {
          inlineData: {
            mimeType,
            data: img.data,
          },
        };
      });

      const catalogLines = (Array.isArray(catalog) ? catalog : [])
        .map(
          (c) =>
            `${c.id} | ${c.sizeCategory} | ${c.displayName} | ${c.skuName} | BatchCode:${c.batchCode} | Par:${c.parLevel}`
        )
        .join('\n');

      const extractionModeNote =
        mode === 'stock_par'
          ? 'The user indicated this photo primarily shows CURRENT STOCK COUNTS. Extract stock counts into stockQty (and if an explicit PO/order column is ALSO printed, extract that into orderQty; otherwise set orderQty to -1 so the app calculates PO Qty from Par Level).'
          : 'The user indicated this photo shows PO / ORDER QUANTITIES. Extract requested/ordered quantities directly into orderQty. If a separate Stock column is also visible alongside Order Qty, extract Stock into stockQty as well (else set stockQty to -1).';

      const prompt = `You are a precision Purchase Order (PO) OCR & catalog matching engine for Bina's Homemade / Fresh-Batch Ice Cream.

Analyze the attached mobile photo(s) of a Purchase Order, dispatch sheet, stock sheet, WhatsApp order screenshot, or handwritten order slip.

CRITICAL MATCHING & BATCH DATE RULES:
1. Size mapping in Bina's sheets:
   - "600 ML", "600ml", "500 ML", "500ml", "Big Tub", "Family Pack" -> sizeCategory: "600 ML"
   - "125 ML", "125ml", "100 ML", "100ml", "Small Tub", "Cup", "Single" -> sizeCategory: "125 ML"
   - Waffle Cones (Pack of 3 / Pack of 6), Gel Pack, Spoon, Temper Seal Sticker, Thank You Note, Bags, Hampers, Gifting -> sizeCategory: "Extras"
2. Distinguish regular flavors vs Sugar Free / Xylitol ("SF", "Sugar Free", "Xylitol", "XCH", "XCA", "XRRT", "XRS", "XP", "XOA") carefully!
3. Read quantities, 6-digit YYMMDD dates, Milk Tank numbers, AND Batch Numbers with extreme precision:
   - Bina's batch number convention is: CODE + YYMMDD + "-" + MILK_TANK (for example: "DCS261126-3" means CODE="DCS", dateCode="261126" = 26/11/2026, milkTank="3"; "DCO261124-2" means CODE="DCO", dateCode="261124" = 24/11/2026, milkTank="2").
   - If a Date column shows 6 digits like "261126", "261124", "261125" (YYMMDD), put it in "dateCode".
   - If an MFG Date is written as DD/MM/YYYY (e.g. "26/11/2026"), convert it to YYMMDD ("261126") in "dateCode".
   - If a Milk Tank column shows "1", "2", or "3" (or batch has "-3" / "-2"), put the digit in "milkTank".
   - Put the full batch string (e.g., "DCS261126-3") in "batchNumber" if visible.
4. ${extractionModeNote}
5. Match every readable row to the closest catalog item ID below. If an item is genuinely not in the catalog, set matchedId to "" and keep rawName accurate.
6. Skip blank rows, crossed-out/cancelled lines, or "#REF!"/"#N/A" spreadsheet error rows. Include rows where orderQty > 0 OR stockQty >= 0 OR a dateCode/batchNumber/milkTank is written.

OFFICIAL BINA CATALOG (id | sizeCategory | displayName | skuName | BatchCode | Par):
${catalogLines}

Return strictly valid JSON matching the schema.`;

      const ai = getGeminiClient();

      const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

      const isTransientError = (err: unknown): boolean => {
        const errObj = err as { status?: number; code?: number; message?: string };
        const msg = String(errObj?.message || '');
        const code = errObj?.status ?? errObj?.code;
        return (
          code === 503 ||
          code === 429 ||
          code === 500 ||
          msg.includes('503') ||
          msg.includes('UNAVAILABLE') ||
          msg.includes('high demand') ||
          msg.includes('overloaded') ||
          msg.includes('RESOURCE_EXHAUSTED')
        );
      };

      const callModelWithRetry = async (
        modelName: string,
        useThinking: boolean,
        maxAttempts: number
      ) => {
        let lastErr: unknown = null;
        for (let attempt = 1; attempt <= maxAttempts; attempt++) {
          try {
            return await ai.models.generateContent({
              model: modelName,
              contents: {
                parts: [...imageParts, { text: prompt }],
              },
              config: {
                responseMimeType: 'application/json',
                responseSchema: EXTRACT_SCHEMA,
                ...(useThinking
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM } }
                  : {}),
              },
            });
          } catch (err) {
            lastErr = err;
            if (!isTransientError(err) || attempt === maxAttempts) {
              throw err;
            }
            const delayMs = 1200 * attempt;
            console.warn(
              `[extract-po] ${modelName} attempt ${attempt} hit transient error, retrying in ${delayMs}ms...`
            );
            await sleep(delayMs);
          }
        }
        throw lastErr;
      };

      let response;
      try {
        response = await callModelWithRetry('gemini-4-hydrogen', true, 2);
      } catch (primaryErr) {
        if (isTransientError(primaryErr)) {
          console.warn(
            '[extract-po] gemini-4-hydrogen unavailable due to high demand; falling back to gemini-3.1-flash-lite'
          );
          response = await callModelWithRetry('gemini-3.1-flash-lite', false, 2);
        } else {
          throw primaryErr;
        }
      }

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'No structured data returned from the photo. Please retry with a clearer photo.',
        });
      }

      const parsed = JSON.parse(rawText);

      // Normalize -1 sentinel values to null for clean client consumption
      const normalizedItems = Array.isArray(parsed.items)
        ? parsed.items.map((item: Record<string, unknown>) => ({
            matchedId: typeof item.matchedId === 'string' && item.matchedId.trim() ? item.matchedId.trim() : null,
            rawName: typeof item.rawName === 'string' ? item.rawName.trim() : 'Unknown Item',
            sizeCategory:
              item.sizeCategory === '600 ML' ||
              item.sizeCategory === '125 ML' ||
              item.sizeCategory === 'Extras'
                ? item.sizeCategory
                : '600 ML',
            stockQty:
              typeof item.stockQty === 'number' && item.stockQty >= 0 ? Math.round(item.stockQty) : null,
            orderQty:
              typeof item.orderQty === 'number' && item.orderQty >= 0 ? Math.round(item.orderQty) : null,
            batchCode: typeof item.batchCode === 'string' && item.batchCode.trim() ? item.batchCode.trim().toUpperCase() : null,
            dateCode: typeof item.dateCode === 'string' && item.dateCode.trim() ? item.dateCode.trim() : null,
            milkTank: typeof item.milkTank === 'string' && item.milkTank.trim() ? item.milkTank.trim() : null,
            batchNumber: typeof item.batchNumber === 'string' && item.batchNumber.trim() ? item.batchNumber.trim() : null,
            confidence:
              item.confidence === 'high' || item.confidence === 'medium' || item.confidence === 'low'
                ? item.confidence
                : 'medium',
            note: typeof item.note === 'string' ? item.note.trim() : '',
          }))
        : [];

      return res.json({
        poMeta: {
          poNumber: parsed.poMeta?.poNumber || null,
          poDate: parsed.poMeta?.poDate || null,
          outletName: parsed.poMeta?.outletName || null,
          notes: parsed.poMeta?.notes || null,
          documentType: parsed.poMeta?.documentType || null,
        },
        items: normalizedItems,
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
      });
    } catch (error: unknown) {
      const errObj = error as { status?: number; code?: number; message?: string };
      let rawMessage = errObj?.message || 'Failed to read PO photo.';
      console.error('PO extraction error:', error);

      // Extract clean message if SDK returned stringified JSON error
      if (rawMessage.startsWith('{')) {
        try {
          const parsedErr = JSON.parse(rawMessage);
          if (parsedErr?.error?.message) {
            rawMessage = parsedErr.error.message;
          }
        } catch {
          // keep original message
        }
      }

      if (rawMessage.includes('API_KEY_INVALID') || errObj?.status === 403) {
        return res.status(403).json({
          error: 'Gemini API key is invalid or unauthorized. Please verify it in Settings > Secrets.',
        });
      }
      if (
        errObj?.status === 503 ||
        errObj?.code === 503 ||
        rawMessage.includes('UNAVAILABLE') ||
        rawMessage.includes('high demand')
      ) {
        return res.status(503).json({
          error:
            'AI server is temporarily busy (high demand). Please wait 5–10 seconds and tap Scan again.',
        });
      }
      if (errObj?.status === 429 || rawMessage.includes('RESOURCE_EXHAUSTED')) {
        return res.status(429).json({
          error: 'Rate limit reached. Please wait a few seconds and try scanning again.',
        });
      }

      return res.status(500).json({ error: rawMessage });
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
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Bina's PO Desk server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
