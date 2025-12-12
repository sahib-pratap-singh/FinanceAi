
import { CATEGORIES } from '../types';

export interface ExtractedTransaction {
  date: string;
  description: string;
  amount: number;
  category: string;
  type: 'income' | 'expense';
}

const getGeminiModule = async () => {
  try {
    // @ts-ignore
    const module = await import("https://esm.sh/@google/genai");
    return module;
  } catch (error) {
    console.error("Failed to load Gemini SDK:", error);
    throw new Error("Could not load AI library.");
  }
};

const getApiKey = () => {
  const apiKey = (window as any).process?.env?.API_KEY;
  if (!apiKey) return null;
  return apiKey;
};

export const parseStatementImage = async (base64Image: string, mimeType: string): Promise<ExtractedTransaction[]> => {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error("API Key missing");

  try {
    const { GoogleGenAI, Type } = await getGeminiModule();
    const ai = new GoogleGenAI({ apiKey });
    const modelId = "gemini-2.5-flash"; // Flash is excellent for multimodal tasks

    const prompt = `
      Analyze this image of a bank statement or transaction list. 
      Extract all transaction rows into a structured JSON array.
      
      Rules:
      1. 'date': Normalize to YYYY-MM-DD format.
      2. 'description': Clean up the merchant name or description.
      3. 'amount': Must be a number. If it is an expense/debit, ensure it is negative (e.g. -50.00). If income/credit, positive.
      4. 'category': Infer the best category from this list: ${CATEGORIES.join(', ')}. If unsure, use 'Other'.
      5. 'type': Set to 'income' if amount is positive, 'expense' if negative.
      
      Return ONLY the JSON array.
    `;

    const response = await ai.models.generateContent({
      model: modelId,
      contents: {
        parts: [
          { inlineData: { mimeType: mimeType, data: base64Image } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              date: { type: Type.STRING },
              description: { type: Type.STRING },
              amount: { type: Type.NUMBER },
              category: { type: Type.STRING },
              type: { type: Type.STRING, enum: ["income", "expense"] }
            }
          }
        }
      }
    });

    const text = response.text;
    if (!text) return [];
    
    return JSON.parse(text);

  } catch (error) {
    console.error("Statement parsing error:", error);
    throw error;
  }
};
